// ============================================================
// index.js – Firebase Cloud Functions pro SkolaKrizikTesty
// Server-Side Vyhodnocování testů & AI Generování
// ============================================================

const functions = require("firebase-functions");
const admin = require("firebase-admin");
const { Timestamp, FieldValue } = require("firebase-admin/firestore");
const { createSubmitQuizAttemptFunction } = require("./quizHandlers");
const { createPublishToGitHubPagesFunction } = require("./publishToGitHubPages");

admin.initializeApp();
const db = admin.firestore();

async function isAuthorizedTeacher(auth) {
  if (!auth || !auth.token || !auth.token.email) return false;
  const email = String(auth.token.email).trim().toLowerCase();
  if (!email.endsWith("@skolakrizik.cz") || auth.token.email_verified === false) {
    return false;
  }
  const teacherSnap = await db.collection("teachers").doc(email).get();
  if (teacherSnap.exists && teacherSnap.data()?.active === true) {
    return true;
  }
  const legacyAdminSnap = await db.collection("admins").doc(auth.uid).get();
  return legacyAdminSnap.exists;
}

const CANDIDATE_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
  "gemini-flash-latest"
];

// ============================================================

/**
 * 1. Serverové Vyhodnocení Testu (submitAttempt) - ATOMICKÁ TRANSAKCE
 * Bezpečnostní kontroly:
 * - Ověření školní domény @skolakrizik.cz
 * - KONTROLA AKTIVNÍHO TESTU (isActive == true)
 * - ATOMICKÁ TRANSAKCE (db.runTransaction): Nulové riziko race-condition při odeslání z více karet
 * - Serverové vyhodnocení z kolekce /testAnswers/{testId}
 */
exports.submitAttempt = functions.https.onCall(async (data, context) => {
  if (!context.auth || !context.auth.token.email) {
    throw new functions.https.HttpsError("unauthenticated", "Musíte být přihlášeni.");
  }

  const email = context.auth.token.email.toLowerCase();
  if (!email.endsWith("@skolakrizik.cz")) {
    throw new functions.https.HttpsError("permission-denied", "Přístup povolen pouze pro @skolakrizik.cz.");
  }

  const uid = context.auth.uid;
  const { testId, userAnswers = [], duration = 0, cheated = false, cheatReason = null } = data;

  if (!testId) {
    throw new functions.https.HttpsError("invalid-argument", "Chybí ID testu.");
  }

  // Načtení dokumentu testu a tajných odpovědí
  const testDoc = await db.collection("tests").doc(testId).get();
  if (!testDoc.exists) {
    throw new functions.https.HttpsError("not-found", "Test nenalezen.");
  }
  const testData = testDoc.data();
  if (testData.isActive === false) {
    throw new functions.https.HttpsError("permission-denied", "Tento test je uzavřen a nelze jej odevzdat.");
  }

  const answerDoc = await db.collection("testAnswers").doc(testId).get();
  const answerKey = answerDoc.exists
    ? (answerDoc.data().answers || [])
    : (testData.questions || []).map(q => ({ a: q.a, exp: q.exp }));

  // Validace délky: čas nesmí výrazně překročit limit (tolerance 60 s)
  const limitSec = testData.timeLimit > 0 ? testData.timeLimit * 60 + 60 : 86400;
  const safeDuration = Math.max(0, Math.min(parseInt(duration) || 0, limitSec));
  const timedOut = testData.timeLimit > 0 && (parseInt(duration) || 0) > limitSec;

  const maxScore = answerKey.length;
  let score = 0;
  answerKey.forEach((item, idx) => {
    if (userAnswers[idx] === item.a) score++;
  });

  const pct = maxScore > 0 ? (score * 100) / maxScore : 0;
  const percent = Math.round(pct);
  let grade = 5;
  if (!cheated && maxScore > 0 && score > 0) {
    const scale = testData.gradingScale || { 1: 91, 2: 75, 3: 58, 4: 41 };
    if (pct >= (scale[1] ?? 91)) grade = 1;
    else if (pct >= (scale[2] ?? 75)) grade = 2;
    else if (pct >= (scale[3] ?? 58)) grade = 3;
    else if (pct >= (scale[4] ?? 41)) grade = 4;
    else grade = 5;
  }

  // ATOMICKÁ TRANSAKCE PRO ZAMEZENÍ RACE-CONDITION (Simultánní odeslání z více karet)
  let attemptId = "";
  const maxAttempts = testData.maxAttempts ?? 3;

  await db.runTransaction(async (transaction) => {
    const attemptsQuery = db.collection("attempts")
      .where("uid", "==", uid)
      .where("testId", "==", testId);
    
    const existingSnap = await transaction.get(attemptsQuery);
    if (existingSnap.docs.length >= maxAttempts) {
      throw new functions.https.HttpsError(
        "resource-exhausted",
        `Byl vyčerpán maximální počet pokusů pro tento test (${existingSnap.docs.length}/${maxAttempts}).`
      );
    }

    const newAttemptRef = db.collection("attempts").doc();
    attemptId = newAttemptRef.id;

    transaction.set(newAttemptRef, {
      uid,
      testId,
      attemptNumber: existingSnap.docs.length + 1,
      score,
      maxScore,
      percent,
      grade,
      cheated: !!cheated,
      cheatReason: cheatReason || null,
      duration: safeDuration,
      timedOut,
      answers: userAnswers,
      userAnswers,
      startedAt: Timestamp.fromMillis(Date.now() - safeDuration * 1000),
      finishedAt: FieldValue.serverTimestamp(),
      status: "finished"
    });

    const userRef = db.collection("users").doc(uid);
    transaction.set(userRef, {
      attemptCount: {
        [testId]: FieldValue.increment(1)
      }
    }, { merge: true });
  });

  return {
    attemptId,
    score,
    maxScore,
    percent,
    grade,
    cheated: !!cheated,
    cheatReason,
    // Klíč pro přehled správných odpovědí po odevzdání (v původním pořadí otázek)
    review: answerKey.map(k => ({ a: k.a, exp: k.exp || "" }))
  };
});

/**
 * 2. Serverové AI Generování Otázek (generateAIQuestions)
 * Bezpečnostní kontroly:
 * - Ověření učitelské role (Admin)
 * - RATE LIMITING: 5-sekundový interval + Denní limit (max 50 generování/den na admina)
 */
exports.generateAIQuestions = functions.https.onCall(async (data, context) => {
  if (!context.auth || !context.auth.token.email) {
    throw new functions.https.HttpsError("unauthenticated", "Musíte být přihlášeni.");
  }

  const isTeacher = await isAuthorizedTeacher(context.auth);

  if (!isTeacher) {
    throw new functions.https.HttpsError("permission-denied", "AI Generátor může spouštět pouze učitel.");
  }

  // RATE LIMITING & DENNÍ LIMIT (Max 50 generování/den)
  const adminRef = db.collection("admins").doc(context.auth.uid);
  const adminSnap = await adminRef.get();
  const todayStr = new Date().toISOString().substring(0, 10);

  if (adminSnap.exists) {
    const adminData = adminSnap.data();
    const lastTime = adminData.lastAiGenTime?.toMillis?.() || 0;
    if (Date.now() - lastTime < 5000) {
      throw new functions.https.HttpsError("resource-exhausted", "Prosím vyčkejte 5 sekund mezi generováními.");
    }

    const dailyCount = adminData.dailyGenCountDate === todayStr ? (adminData.dailyGenCount || 0) : 0;
    if (dailyCount >= 50) {
      throw new functions.https.HttpsError("resource-exhausted", "Byl dosažen denní limit AI generování (50/50 za den).");
    }

    await adminRef.set({
      lastAiGenTime: FieldValue.serverTimestamp(),
      dailyGenCountDate: todayStr,
      dailyGenCount: dailyCount + 1
    }, { merge: true });
  } else {
    await adminRef.set({
      lastAiGenTime: FieldValue.serverTimestamp(),
      dailyGenCountDate: todayStr,
      dailyGenCount: 1
    }, { merge: true });
  }

  const { topic = "", documentText = "", count = 5, difficulty = "střední", language = "česky", customApiKey = "" } = data;
  const apiKey = customApiKey?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new functions.https.HttpsError("failed-precondition", "API key not configured");
  }

  const contentText = documentText ? documentText.slice(0, 16000) : topic;
  const prompt = `
Jsi expert na tvorbu vzdělávacích testů pro střední odbornou školu (VOŠ a SPŠE Františka Křižíka).
${documentText ? `Zde je studijní materiál: --- ${contentText} ---` : `Téma testu: "${topic}"`}

Vygeneruj přesně ${count} testových otázek. Obtížnost: ${difficulty}, Jazyk: ${language}.

Vrať JSON pole v tomto formátu (nic jiného):
[
  {
    "cat": "Kategorie",
    "q": "Text otázky?",
    "opts": ["Možnost A", "Možnost B", "Možnost C", "Možnost D"],
    "a": 0,
    "exp": "Stručné vysvětlení."
  }
]
`;

  let text = "";
  let lastErrorMsg = "";

  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 8192 }
          })
        }
      );

      const resData = await response.json();
      if (!response.ok) {
        lastErrorMsg = resData.error?.message || response.statusText;
        continue;
      }

      const candidateText = resData.candidates?.[0]?.content?.parts?.[0]?.text;
      if (candidateText) {
        text = candidateText;
        break;
      }
    } catch (err) {
      lastErrorMsg = err.message;
    }
  }

  if (!text) {
    throw new functions.https.HttpsError("internal", "AI Generování selhalo: " + (lastErrorMsg || "Žádný model nevrátil odpověď."));
  }

  try {
    let clean = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
    const startIdx = clean.indexOf("[");
    const endIdx = clean.lastIndexOf("]");
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      clean = clean.substring(startIdx, endIdx + 1);
    }

    const questions = JSON.parse(clean);
    return questions;
  } catch (err) {
    throw new functions.https.HttpsError("internal", "Parsování JSON otázek selhalo: " + err.message);
  }
});

/**
 * 3. Chatbot pro správu testů
 */

const chatbotTools = [
  {
    name: "list_tests",
    description: "Vrátí seznam existujících testů (ID, titulek, předmět, stav)."
  },
  {
    name: "get_test",
    description: "Vrátí detail testu, včetně seznamu otázek a jejich ID.",
    parameters: {
      type: "OBJECT",
      properties: { testId: { type: "STRING" } },
      required: ["testId"]
    }
  },
  {
    name: "create_test",
    description: "Vytvoří nový test a vrátí jeho ID.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING" },
        subject: { type: "STRING" },
        timeLimit: { type: "INTEGER" },
        maxAttempts: { type: "INTEGER" }
      },
      required: ["title", "subject"]
    }
  },
  {
    name: "update_test",
    description: "Upraví hlavičku existujícího testu (např. title, subject, timeLimit, isActive).",
    parameters: {
      type: "OBJECT",
      properties: {
        testId: { type: "STRING" },
        title: { type: "STRING" },
        subject: { type: "STRING" },
        isActive: { type: "BOOLEAN" }
      },
      required: ["testId"]
    }
  },
  {
    name: "delete_test",
    description: "Smaže test (označí ho jako odstraněný nebo přímo smaže z DB).",
    parameters: {
      type: "OBJECT",
      properties: { testId: { type: "STRING" } },
      required: ["testId"]
    }
  },
  {
    name: "add_question",
    description: "Přidá do testu jednu otázku se 4 možnostmi a nastaví správnou odpověď. Možnosti musí být pole přesně 4 řetězců.",
    parameters: {
      type: "OBJECT",
      properties: {
        testId: { type: "STRING" },
        cat: { type: "STRING", description: "Kategorie otázky" },
        q: { type: "STRING", description: "Znění otázky" },
        opts: { type: "ARRAY", items: { type: "STRING" }, description: "Přesně 4 možnosti" },
        a: { type: "INTEGER", description: "Index správné odpovědi (0-3)" },
        exp: { type: "STRING", description: "Vysvětlení" }
      },
      required: ["testId", "cat", "q", "opts", "a", "exp"]
    }
  }
];

function sanitizeString(str, maxLen = 1000) {
  if (typeof str !== "string") return "";
  return str.replace(/<[^>]*>/g, "").trim().slice(0, maxLen);
}

exports.chatWithAssistant = functions.https.onCall(async (data, context) => {
  if (!context.auth || !context.auth.token.email) {
    throw new functions.https.HttpsError("unauthenticated", "Musíte být přihlášeni.");
  }
  const isTeacher = await isAuthorizedTeacher(context.auth);
  if (!isTeacher) {
    throw new functions.https.HttpsError("permission-denied", "Chatbota může používat pouze učitel.");
  }

  const { sessionId, message, context_text, customApiKey } = data || {};
  if (!sessionId || typeof sessionId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(sessionId)) {
    throw new functions.https.HttpsError("invalid-argument", "Neplatné sessionId.");
  }
  if (!message || typeof message !== "string") {
    throw new functions.https.HttpsError("invalid-argument", "Neplatná zpráva.");
  }
  if (context_text !== undefined && context_text !== null && typeof context_text !== "string") {
    throw new functions.https.HttpsError("invalid-argument", "context_text musí být řetězec.");
  }

  const apiKey = customApiKey?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new functions.https.HttpsError("failed-precondition", "Není nastaven Gemini API klíč. Zadejte jej prosím v záložce AI Generátor v administraci.");
  }

  const chatRef = db.collection("admins").doc(context.auth.uid).collection("chats").doc(sessionId);
  
  let history = [];
  const chatSnap = await chatRef.get();
  if (chatSnap.exists) {
    history = chatSnap.data().messages || [];
  } else if (context_text) {
    history.push({
      role: "user",
      parts: [{ text: "Systémový kontext (dokument): " + context_text.slice(0, 100000) }]
    });
    history.push({
      role: "model",
      parts: [{ text: "Rozumím. Mám k dispozici vložený dokument jako kontext." }]
    });
  }

  history.push({ role: "user", parts: [{ text: message }] });

  let loops = 0;
  let finalResponse = "";

  while (loops < 5) {
    loops++;
    let resData = null;
    let lastErrorMsg = "";

    for (const model of CANDIDATE_MODELS) {
      try {
        const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            contents: history,
            tools: [{ functionDeclarations: chatbotTools }],
            generationConfig: {
              temperature: 0.7,
              topP: 0.95,
              maxOutputTokens: 8192
            }
          })
        });
        resData = await resp.json();
        if (!resp.ok) {
          lastErrorMsg = resData.error?.message || resp.statusText;
          resData = null;
          continue;
        }
        break;
      } catch (err) {
        lastErrorMsg = err.message;
      }
    }

    if (!resData) {
      throw new functions.https.HttpsError("internal", "Chyba při komunikaci s Gemini API: " + (lastErrorMsg || "Žádný model nevrátil odpověď."));
    }

    const candidate = resData.candidates?.[0]?.content;
    if (!candidate) {
      finalResponse = "Rozumím.";
      history.push({ role: "model", parts: [{ text: finalResponse }] });
      break;
    }

    const functionCallPart = candidate.parts?.find(p => p.functionCall);
    if (!functionCallPart) {
      finalResponse = candidate.parts?.[0]?.text || "Rozumím.";
      history.push({ role: "model", parts: [{ text: finalResponse }] });
      break;
    }

    const { name } = functionCallPart.functionCall;
    const args = functionCallPart.functionCall.args || {};
    history.push({ role: "model", parts: [{ functionCall: { name, args } }] });
    
    let result = null;

    try {
      if (name === "list_tests") {
        const testsSnap = await db.collection("tests").get();
        result = testsSnap.docs.map(d => ({ id: d.id, title: d.data().title, subject: d.data().subject }));
      } else if (name === "get_test") {
        if (!args.testId || typeof args.testId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(args.testId)) {
          throw new Error("Invalid testId");
        }
        const tSnap = await db.collection("tests").doc(args.testId).get();
        if (!tSnap.exists) throw new Error("Test not found");
        result = tSnap.data();
      } else if (name === "create_test") {
        const title = sanitizeString(args.title, 200);
        const subject = sanitizeString(args.subject, 100);
        if (!title || !subject) throw new Error("Missing or invalid required parameters title or subject");
        const newRef = db.collection("tests").doc();
        await newRef.set({
          title,
          subject,
          timeLimit: typeof args.timeLimit === "number" ? Math.min(Math.max(args.timeLimit, 1), 300) : 60,
          maxAttempts: typeof args.maxAttempts === "number" ? Math.min(Math.max(args.maxAttempts, 1), 20) : 3,
          isActive: false,
          questions: [],
          createdAt: FieldValue.serverTimestamp()
        });
        result = { testId: newRef.id, status: "created" };
      } else if (name === "update_test") {
        if (!args.testId || typeof args.testId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(args.testId)) {
          throw new Error("Invalid testId");
        }
        const up = {};
        if (typeof args.title === "string") up.title = sanitizeString(args.title, 200);
        if (typeof args.subject === "string") up.subject = sanitizeString(args.subject, 100);
        if (typeof args.isActive === "boolean") up.isActive = args.isActive;
        await db.collection("tests").doc(args.testId).update(up);
        result = { status: "updated" };
      } else if (name === "delete_test") {
        if (!args.testId || typeof args.testId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(args.testId)) {
          throw new Error("Invalid testId");
        }
        await db.collection("tests").doc(args.testId).delete();
        await db.collection("testAnswers").doc(args.testId).delete();
        result = { status: "deleted" };
      } else if (name === "add_question") {
        if (!args.testId || typeof args.testId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(args.testId)) {
          throw new Error("Invalid testId");
        }
        if (!Array.isArray(args.opts) || args.opts.length !== 4) {
          throw new Error("opts must be array of 4 items");
        }
        const cleanOpts = args.opts.map(opt => sanitizeString(opt, 500));
        if (cleanOpts.some(opt => !opt)) {
          throw new Error("All options must be non-empty strings");
        }
        if (typeof args.a !== "number" || args.a < 0 || args.a > 3) {
          throw new Error("a must be 0, 1, 2, or 3");
        }
        const cleanCat = sanitizeString(args.cat, 100) || "Obecné";
        const cleanQ = sanitizeString(args.q, 1000);
        const cleanExp = sanitizeString(args.exp, 1000);
        if (!cleanQ) throw new Error("Question text cannot be empty");

        const qId = db.collection("tests").doc().id; 
        const testRef = db.collection("tests").doc(args.testId);
        const ansRef = db.collection("testAnswers").doc(args.testId);
        
        await db.runTransaction(async (t) => {
          const snap = await t.get(testRef);
          if (!snap.exists) throw new Error("Test not found");
          
          const qList = snap.data().questions || [];
          qList.push({ id: qId, cat: cleanCat, q: cleanQ, opts: cleanOpts });
          t.update(testRef, { questions: qList });
          
          const aSnap = await t.get(ansRef);
          let aList = [];
          if (aSnap.exists) aList = aSnap.data().answers || [];
          aList.push({ id: qId, a: Math.floor(args.a), exp: cleanExp });
          t.set(ansRef, { answers: aList }, { merge: true });
        });
        result = { status: "added", questionId: qId };
      } else {
        result = { error: "Unknown tool" };
      }
    } catch (err) {
      result = { error: err.message };
    }

    history.push({
      role: "function",
      parts: [{ functionResponse: { name, response: { result } } }]
    });
  }

  if (!finalResponse) {
    finalResponse = "Dosáhl jsem limitu kroků pro jednu zprávu. Zkuste prosím požadavek upřesnit nebo rozdělit.";
  }

  // Firestore nepřijímá hodnoty `undefined` ani Timestamp objekty uvnitř odpovědí nástrojů,
  // proto historii před uložením serializujeme do čistého JSON. Selhání uložení nesmí shodit odpověď.
  try {
    const cleanHistory = JSON.parse(JSON.stringify(history));
    await chatRef.set({ messages: cleanHistory, lastUpdated: FieldValue.serverTimestamp() }, { merge: true });
  } catch (err) {
    console.error("Uložení historie chatu selhalo:", err);
  }
  return { reply: finalResponse };
});

exports.deleteChatSession = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Musíte být přihlášeni.");
  const { sessionId } = data || {};
  if (!sessionId || typeof sessionId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(sessionId)) {
    throw new functions.https.HttpsError("invalid-argument", "Neplatné sessionId.");
  }
  await db.collection("admins").doc(context.auth.uid).collection("chats").doc(sessionId).delete();
  return { status: "deleted" };
});

exports.submitQuizAttempt = createSubmitQuizAttemptFunction({ db, FieldValue });

exports.publishToGitHubPages = createPublishToGitHubPagesFunction({
  adminAuth: admin.auth(),
  db,
});

