// ============================================================
// TestModel.js – Model testů a otázek (Firestore CRUD)
// ============================================================

import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc,
  deleteDoc, serverTimestamp, query, where, orderBy
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "../config/firebase.js";

const TESTS_COLLECTION = "tests";

/**
 * Načte jeden test podle ID
 * @param {string} testId
 * @returns {Object|null}
 */
export async function getTest(testId) {
  const ref = doc(db, TESTS_COLLECTION, testId);
  const snap = await getDoc(ref);
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Pomocné řazení: nejnovější první (createdAt může chybět nebo být Timestamp/Date)
 */
function _createdMs(t) {
  const c = t?.createdAt;
  if (!c) return 0;
  if (typeof c.toMillis === "function") return c.toMillis();
  if (c instanceof Date) return c.getTime();
  if (typeof c.seconds === "number") return c.seconds * 1000;
  return 0;
}
function _sortNewestFirst(arr) {
  return arr.sort((a, b) => _createdMs(b) - _createdMs(a));
}

/**
 * Načte všechny aktivní testy (pro studenty)
 * Pozor: záměrně BEZ orderBy – kombinace where(isActive) + orderBy(createdAt)
 * vyžaduje složený index, jehož absence studentům shazovala načtení testů.
 * Řazení se provádí na klientu.
 * @returns {Array}
 */
export async function getActiveTests() {
  const q = query(
    collection(db, TESTS_COLLECTION),
    where("isActive", "==", true)
  );
  const snap = await getDocs(q);
  return _sortNewestFirst(snap.docs.map(d => ({ id: d.id, ...d.data() })));
}

/**
 * Načte jeden test včetně tajných odpovědí (pouze admin)
 * Sloučí /tests/{id} s /testAnswers/{id}, aby editace nikdy nepřepsala klíč nulami.
 */
export async function getTestWithAnswers(testId) {
  const test = await getTest(testId);
  if (!test) return null;
  try {
    const ansSnap = await getDoc(doc(db, "testAnswers", testId));
    const answers = ansSnap.exists() ? (ansSnap.data().answers || []) : [];
    test.questions = (test.questions || []).map((q, i) => ({
      ...q,
      a: answers[i]?.a ?? q.a ?? 0,
      exp: answers[i]?.exp ?? q.exp ?? ""
    }));
  } catch (e) {
    console.warn("getTestWithAnswers: klíč odpovědí nelze načíst:", e.message);
  }
  return test;
}

/**
 * Načte VŠECHNY testy (pro admina) včetně správných odpovědí
 * @returns {Array}
 */
export async function getAllTests() {
  const snap = await getDocs(collection(db, TESTS_COLLECTION));
  const tests = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  try {
    const ansSnap = await getDocs(collection(db, "testAnswers"));
    const keys = {};
    ansSnap.forEach(d => { keys[d.id] = d.data().answers || []; });
    tests.forEach(t => {
      const k = keys[t.id];
      if (k) {
        t.questions = (t.questions || []).map((q, i) => ({
          ...q, a: k[i]?.a ?? q.a ?? 0, exp: k[i]?.exp ?? q.exp ?? ""
        }));
      }
    });
  } catch (e) {
    console.warn("getAllTests: klíč odpovědí nelze načíst:", e.message);
  }
  return _sortNewestFirst(tests);
}

/**
 * Vytvoří nový test
 * @param {Object} data
 * @param {string} creatorUid
 * @returns {string} testId
 */
export async function createTest(data, creatorUid) {
  const rawQuestions = data.questions || [];
  
  // Striptutí tajných odpovědí z veřejného dokumentu testu
  const publicQuestions = rawQuestions.map(q => ({
    cat: q.cat || "",
    q: q.q || "",
    opts: q.opts || []
  }));

  const docRef = await addDoc(collection(db, TESTS_COLLECTION), {
    title: data.title,
    description: data.description || "",
    subject: data.subject || "",
    timeLimit: data.timeLimit ?? 0,
    maxAttempts: data.maxAttempts ?? 3,
    shuffleQuestions: data.shuffleQuestions ?? true,
    shuffleOptions: data.shuffleOptions ?? false,
    questions: publicQuestions,
    gradingScale: data.gradingScale ?? { 1: 91, 2: 75, 3: 58, 4: 41 },
    isActive: data.isActive ?? true,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  // Uložení tajného klíče odpovědí do samostatné kolekce /testAnswers/{testId}
  try {
    const answerKey = rawQuestions.map(q => ({ a: q.a ?? 0, exp: q.exp || "" }));
    await setDoc(doc(db, "testAnswers", docRef.id), {
      answers: answerKey,
      updatedAt: serverTimestamp()
    });
  } catch (e) {
    console.warn("setDoc testAnswers note:", e.message);
  }

  return docRef.id;
}

/**
 * Aktualizuje existující test
 * @param {string} testId
 * @param {Object} data
 */
export async function updateTest(testId, data) {
  const ref = doc(db, TESTS_COLLECTION, testId);
  const updateData = { ...data, updatedAt: serverTimestamp() };

  if (data.questions) {
    const rawQuestions = data.questions;
    updateData.questions = rawQuestions.map(q => ({
      cat: q.cat || "",
      q: q.q || "",
      opts: q.opts || []
    }));

    try {
      const answerKey = rawQuestions.map(q => ({ a: q.a ?? 0, exp: q.exp || "" }));
      await setDoc(doc(db, "testAnswers", testId), {
        answers: answerKey,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn("updateDoc testAnswers note:", e.message);
    }
  }

  await updateDoc(ref, updateData);
}

/**
 * Smaže test
 * @param {string} testId
 */
export async function deleteTest(testId) {
  await deleteDoc(doc(db, TESTS_COLLECTION, testId));
}

/**
 * Přidá otázku k existujícímu testu
 * @param {string} testId
 * @param {Object} question { cat, q, opts, a, exp }
 */
export async function addQuestion(testId, question) {
  const test = await getTestWithAnswers(testId);
  if (!test) throw new Error("Test nenalezen");
  const questions = [...(test.questions || []), question];
  await updateTest(testId, { questions });
}

/**
 * Aktualizuje konkrétní otázku v testu
 * @param {string} testId
 * @param {number} index
 * @param {Object} question
 */
export async function updateQuestion(testId, index, question) {
  const test = await getTestWithAnswers(testId);
  if (!test) throw new Error("Test nenalezen");
  const questions = [...(test.questions || [])];
  questions[index] = question;
  await updateTest(testId, { questions });
}

/**
 * Smaže otázku z testu
 * @param {string} testId
 * @param {number} index
 */
export async function deleteQuestion(testId, index) {
  const test = await getTestWithAnswers(testId);
  if (!test) throw new Error("Test nenalezen");
  const questions = test.questions.filter((_, i) => i !== index);
  await updateTest(testId, { questions });
}

/**
 * Pomocná funkce – zamíchá pole (Fisher-Yates)
 * @param {Array} arr
 * @returns {Array}
 */
export function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Připraví otázky k zobrazení (shuffle, čistá kopie)
 * @param {Array} questions
 * @param {boolean} shuffleQ – zamíchat pořadí otázek
 * @param {boolean} shuffleO – zamíchat pořadí odpovědí
 * @returns {Array}
 */
export function prepareQuestions(questions, shuffleQ = true, shuffleO = false) {
  let qs = questions.map((q, origIdx) => ({ ...q, _origIdx: origIdx }));
  if (shuffleQ) qs = shuffleArray(qs);

  if (shuffleO) {
    qs = qs.map(q => {
      // _optOrder[novyIndex] = puvodniIndex – umožní vrátit odpověď do původního pořadí
      const order = shuffleArray((q.opts || []).map((_, i) => i));
      const next = { ...q, opts: order.map(i => q.opts[i]), _optOrder: order };
      if (typeof q.a === "number") next.a = order.indexOf(q.a);
      return next;
    });
  }

  return qs;
}

/**
 * Výpočet výsledné známky (1–5) podle hodnotící stupnice – implementace
 * je sdílená v utils/gradingUtils.js, zde zůstává zachován veřejný export.
 */
export { calculateGrade } from "../utils/gradingUtils.js";
