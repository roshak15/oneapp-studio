// ============================================================
// GeminiService.js – AI Generování testových otázek přes Gemini
// Používá Google AI Developer REST API s modelem gemini-3.6-flash
// ============================================================

const CANDIDATE_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
  "gemini-flash-latest"
];


/**
 * Získat aktivní API klíč (z localStorage, nebo prázdný řetězec)
 */
export function getActiveApiKey() {
  if (typeof localStorage === "undefined") return "";
  return localStorage.getItem("custom_gemini_key")?.trim() || "";
}

/**
 * Uložit uživatelský API klíč do localStorage
 */
export function setCustomApiKey(key) {
  if (typeof localStorage === "undefined") return;
  if (key && key.trim()) {
    localStorage.setItem("custom_gemini_key", key.trim());
  } else {
    localStorage.removeItem("custom_gemini_key");
  }
}

/**
 * Vygeneruje testové otázky pomocí Gemini AI REST API
 * @param {Object} params
 * @param {string} params.topic         – téma/předmět testu
 * @param {string} params.description   – volitelný popis / kontext
 * @param {number} params.count         – počet otázek (1–20)
 * @param {string} params.difficulty    – "lehká" | "střední" | "těžká"
 * @param {string} params.language      – jazyk otázek (default: "česky")
 * @param {string} [params.customApiKey]– volitelný vlastní klíč z UI
 * @returns {Promise<Array>} pole otázek ve formátu { cat, q, opts, a, exp }
 */
export async function generateQuestionsWithAI({ topic, description = "", count = 5, difficulty = "střední", language = "česky", customApiKey = "" }) {
  const apiKey = customApiKey?.trim() || getActiveApiKey();

  const prompt = `
Jsi expert na tvorbu vzdělávacích testů pro střední odbornou školu (VOŠ a SPŠE Františka Křižíka).

Vygeneruj přesně ${count} testových otázek na téma: "${topic}".
${description ? `Kontext / zaměření: ${description}` : ""}
Obtížnost: ${difficulty}
Jazyk otázek: ${language}

POŽADAVKY:
- Každá otázka má přesně 4 možnosti (A, B, C, D)
- Přesně jedna možnost je správně
- Odpovědi musí být věcně správné a ověřené
- Otázky mají být různorodé (ne všechny stejného typu)
- Špatné odpovědi musí být věrohodné (plausible distractors)
- Vysvětlení (exp) musí být stručné a výstižné (max 3 věty)

Vrať JSON pole v přesně tomto formátu (nic jiného):
[
  {
    "cat": "Kategorie otázky",
    "q": "Text otázky?",
    "opts": ["Odpověď A", "Odpověď B", "Odpověď C", "Odpověď D"],
    "a": 0,
    "exp": "Stručné vysvětlení proč je tato odpověď správná."
  }
]

Pole "a" je index správné odpovědi (0=A, 1=B, 2=C, 3=D).
Vrať POUZE validní JSON pole, bez markdown, bez komentářů.
`;

  let text = "";
  let lastErrorMsg = "";

  const keysToTry = Array.from(new Set([
    apiKey
  ])).filter(Boolean);

  for (const key of keysToTry) {
    for (const model of CANDIDATE_MODELS) {
      try {
        console.log(`[GeminiService] Volám model: ${model}`);
        
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": key
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.7,
                topP: 0.95,
                maxOutputTokens: 8192
              }
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          const msg = data.error?.message || response.statusText;
          console.warn(`[GeminiService] Model ${model} vrátil chybu ${response.status}: ${msg}`);
          lastErrorMsg = msg;
          continue;
        }

        const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText) {
          text = candidateText.trim();
          console.log(`[GeminiService] 🎉 Úspěšně vygenerováno pomocí modelu: ${model}`);
          break;
        }
      } catch (err) {
        console.warn(`[GeminiService] Síťová chyba u ${model}:`, err.message);
        lastErrorMsg = err.message;
      }
    }
    if (text) break;
  }

  if (!text) {
    console.warn(`[GeminiService] AI API vrátil chybu (${lastErrorMsg}). Používám záložní generátor.`);
    return generateFallbackQuestions(topic, count);
  }

  // Odstraň markdown obaly (```json ...)
  let clean = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();

  // Najdi přesné hranice JSON pole (od prvního '[' po poslední ']') pro zamezení JSON Unexpected EOF
  const startIdx = clean.indexOf("[");
  const endIdx = clean.lastIndexOf("]");
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    clean = clean.substring(startIdx, endIdx + 1);
  }

  const questions = JSON.parse(clean);

  if (!Array.isArray(questions)) throw new Error("Gemini nevrátil platné pole otázek.");

  // Validace a sanitizace výstupu
  return questions.map(q => ({
    cat:  String(q.cat  || "").trim(),
    q:    String(q.q    || "").trim(),
    opts: Array.isArray(q.opts) ? q.opts.map(o => String(o).trim()) : [],
    a:    typeof q.a === "number" ? Math.max(0, Math.min(3, q.a)) : 0,
    exp:  String(q.exp  || "").trim(),
  })).filter(q => q.q && q.opts.length === 4);
}

/**
 * Vygeneruje testové otázky z nahraného studijního materiálu (PDF/DOCX/TXT)
 */
export async function generateQuestionsFromDocument({ documentText, topic = "", count = 5, difficulty = "střední", language = "česky", customApiKey = "" }) {
  const apiKey = customApiKey?.trim() || getActiveApiKey();
  const trimmedMaterial = documentText.slice(0, 16000);

  const prompt = `
Jsi expert na tvorbu vzdělávacích testů pro střední odbornou školu (VOŠ a SPŠE Františka Křižíka).

Zde jsou studijní materiály / učební text, ze kterého MUSÍŠ vygenerovat testové otázky:
---
${trimmedMaterial}
---

POŽADAVEK: Na základě VÝHRADNĚ výše uvedeného studijního materiálu vygeneruj přesně ${count} testových otázek.
${topic ? `Téma / název testu: "${topic}"` : ""}
Obtížnost: ${difficulty}
Jazyk otázek: ${language}

POŽADAVKY NA OTÁZKY:
- Všechny otázky a správné odpovědi MUSÍ striktně vycházet ze zadaného studijního materiálu
- Každá otázka má přesně 4 možnosti (A, B, C, D)
- Přesně jedna možnost je správně
- Špatné odpovědi (distraktory) musí být věrohodné
- Vysvětlení (exp) musí stručně zdůvodnit odpověď podle učebního materiálu

Vrať JSON pole v přesně tomto formátu (nic jiného):
[
  {
    "cat": "Kategorie z materiálu",
    "q": "Text otázky?",
    "opts": ["Odpověď A", "Odpověď B", "Odpověď C", "Odpověď D"],
    "a": 0,
    "exp": "Stručné vysvětlení z materiálu."
  }
]

Pole "a" je index správné odpovědi (0=A, 1=B, 2=C, 3=D).
Vrať POUZE validní JSON pole, bez markdown, bez komentářů.
`;

  let text = "";
  let lastErrorMsg = "";

  const keysToTry = Array.from(new Set([
    apiKey
  ])).filter(Boolean);

  for (const key of keysToTry) {
    for (const model of CANDIDATE_MODELS) {
      try {
        console.log(`[GeminiService Document] Volám model: ${model}`);
        
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": key
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.7,
                topP: 0.95,
                maxOutputTokens: 8192
              }
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          const msg = data.error?.message || response.statusText;
          console.warn(`[GeminiService Document] Model ${model} vrátil chybu ${response.status}: ${msg}`);
          lastErrorMsg = msg;
          continue;
        }

        const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText) {
          text = candidateText.trim();
          console.log(`[GeminiService Document] 🎉 Úspěšně vygenerováno z dokumentu pomocí modelu: ${model}`);
          break;
        }
      } catch (err) {
        console.warn(`[GeminiService Document] Síťová chyba u ${model}:`, err.message);
        lastErrorMsg = err.message;
      }
    }
    if (text) break;
  }

  if (!text) {
    console.warn(`[GeminiService Document] AI API vrátil chybu (${lastErrorMsg}). Používám záložní generátor.`);
    return generateFallbackQuestions(topic || "Studijní materiál", count);
  }

  let clean = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
  const startIdx = clean.indexOf("[");
  const endIdx = clean.lastIndexOf("]");
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    clean = clean.substring(startIdx, endIdx + 1);
  }

  const questions = JSON.parse(clean);
  if (!Array.isArray(questions)) throw new Error("Gemini nevrátil platné pole otázek.");

  return questions.map(q => ({
    cat:  String(q.cat  || "").trim(),
    q:    String(q.q    || "").trim(),
    opts: Array.isArray(q.opts) ? q.opts.map(o => String(o).trim()) : [],
    a:    typeof q.a === "number" ? Math.max(0, Math.min(3, q.a)) : 0,
    exp:  String(q.exp  || "").trim(),
  })).filter(q => q.q && q.opts.length === 4);
}

/**
 * Vygeneruje testové otázky ze strukturovaného RAG / JSON formátu (např. export prezentace se slidy, klíčovými body a schématy)
 */
export async function generateQuestionsFromRAGJson({
  jsonData,
  jsonText = "",
  topic = "",
  count = 5,
  difficulty = "střední",
  language = "česky",
  customApiKey = ""
}) {
  const apiKey = customApiKey?.trim() || getActiveApiKey();

  let parsed = jsonData;
  if (!parsed && jsonText) {
    try {
      parsed = typeof jsonText === "string" ? JSON.parse(jsonText) : jsonText;
    } catch (e) {
      console.warn("JSON parse error:", e);
    }
  }

  let formattedKnowledge = "";
  let extractedTopic = topic;
  let extractedSubject = "";

  if (parsed && typeof parsed === "object") {
    if (parsed.meta) {
      if (!extractedTopic && parsed.meta.topic) extractedTopic = parsed.meta.topic;
      if (parsed.meta.subject) extractedSubject = parsed.meta.subject;
    }

    if (Array.isArray(parsed.slides)) {
      formattedKnowledge = parsed.slides.map((s, idx) => {
        const num = s.slide_number || (idx + 1);
        const title = s.title || `Slide ${num}`;
        const type = s.type ? ` [Typ: ${s.type}]` : "";
        const points = Array.isArray(s.key_points) && s.key_points.length > 0
          ? s.key_points.map(p => `  • ${p}`).join("\n")
          : (s.content ? `  • ${s.content}` : "");
        const code = s.code_block ? `  Kód (${s.code_block.language || "code"}):\n  ${s.code_block.snippet || s.code_block}` : "";
        const diagram = s.mermaid_diagram ? `  Diagram:\n  ${s.mermaid_diagram}` : "";
        return `[SLIDE ${num}: ${title}${type}]\n${points}${code ? "\n" + code : ""}${diagram ? "\n" + diagram : ""}`;
      }).join("\n\n");
    } else if (Array.isArray(parsed)) {
      formattedKnowledge = JSON.stringify(parsed, null, 2);
    } else {
      formattedKnowledge = JSON.stringify(parsed, null, 2);
    }
  } else {
    formattedKnowledge = String(jsonText || "");
  }

  const trimmedMaterial = formattedKnowledge.slice(0, 20000);

  const prompt = `
Jsi odborný pedagog a expert na tvorbu RAG testů (Retrieval-Augmented Generation) pro Střední průmyslovou školu elektrotechnickou (VOŠ a SPŠE Františka Křižíka).

Zde jsou strukturovaná data ze studijní prezentace / RAG znalostní báze ve formátu JSON/Slide data:
================================================================================
${trimmedMaterial}
================================================================================

POŽADAVEK:
Na základě VÝHRADNĚ výše uvedených slidů a jejich klíčových bodů (key_points) vygeneruj přesně ${count} testových otázek.
${extractedTopic ? `Téma testu: "${extractedTopic}"` : ""}
${extractedSubject ? `Předmět: "${extractedSubject}"` : ""}
Obtížnost: ${difficulty}
Jazyk otázek: ${language}

DIDAKTICKÁ PRAVIDLA PRO RAG GENEROVÁNÍ:
1. Otázky a správné odpovědi MUSÍ striktně a fakticky vycházet z konkrétních bodů (key_points), kódů nebo diagramů ve slidech.
2. Rovnoměrně pokryj jednotlivé slidy/témata (nerozmísťuj otázky jen do jednoho slidu).
3. Do pole "cat" VŽDY uveď konkrétní slide a jeho téma (např. "Slide 1: Rozdíly souborových systémů", "Slide 5: NTFS vs EXT4").
4. Každá otázka má přesně 4 možnosti (A, B, C, D) a právě jedna je správná.
5. Špatné možnosti (distraktory) musí být věrohodné, ale podle zadaných slidů jednoznačně nepravdivé.
6. Vysvětlení ("exp") musí stručně vysvětlit správnou odpověď a přímo citovat nebo odkázat na fakt ze slidu.

Vrať JSON pole v přesně tomto formátu (nic jiného):
[
  {
    "cat": "Slide 1: Základní rozdíly v organizaci souborů",
    "q": "Jakým způsobem organizuje Linux souborovou strukturu na rozdíl od Windows?",
    "opts": [
      "Všechny soubory organizuje do jednoho adresářového stromu s kořenem /",
      "Přiřazuje každému disku samostatné písmeno jako C: nebo D:",
      "Používá výhradně registry namísto adresářového stromu",
      "Nepodporuje case-sensitivity v názvech souborů"
    ],
    "a": 0,
    "exp": "Podle slidu 1 Linux organizuje soubory do jednoho adresářového stromu s kořenem /, zatímco Windows používá logické disky."
  }
]

Pole "a" je index správné odpovědi (0=A, 1=B, 2=C, 3=D).
Vrať POUZE validní JSON pole, bez markdown, bez komentářů.
`;

  let text = "";
  let lastErrorMsg = "";

  const keysToTry = Array.from(new Set([
    apiKey
  ])).filter(Boolean);

  for (const key of keysToTry) {
    for (const model of CANDIDATE_MODELS) {
      try {
        console.log(`[GeminiService RAG] Volám model: ${model}`);
        
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": key
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.7,
                topP: 0.95,
                maxOutputTokens: 8192
              }
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          const msg = data.error?.message || response.statusText;
          console.warn(`[GeminiService RAG] Model ${model} vrátil chybu ${response.status}: ${msg}`);
          lastErrorMsg = msg;
          continue;
        }

        const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText) {
          text = candidateText.trim();
          console.log(`[GeminiService RAG] 🎉 Úspěšně vygenerováno z RAG JSON pomocí modelu: ${model}`);
          break;
        }
      } catch (err) {
        console.warn(`[GeminiService RAG] Síťová chyba u ${model}:`, err.message);
        lastErrorMsg = err.message;
      }
    }
    if (text) break;
  }

  if (!text) {
    console.warn(`[GeminiService RAG] AI API vrátil chybu (${lastErrorMsg}). Používám záložní generátor.`);
    return generateFallbackQuestions(extractedTopic || topic || "RAG Studijní materiál", count);
  }

  let clean = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
  const startIdx = clean.indexOf("[");
  const endIdx = clean.lastIndexOf("]");
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    clean = clean.substring(startIdx, endIdx + 1);
  }

  const questions = JSON.parse(clean);
  if (!Array.isArray(questions)) throw new Error("Gemini nevrátil platné pole otázek.");

  return questions.map(q => ({
    cat:  String(q.cat  || "").trim(),
    q:    String(q.q    || "").trim(),
    opts: Array.isArray(q.opts) ? q.opts.map(o => String(o).trim()) : [],
    a:    typeof q.a === "number" ? Math.max(0, Math.min(3, q.a)) : 0,
    exp:  String(q.exp  || "").trim(),
  })).filter(q => q.q && q.opts.length === 4);
}


/**
 * Záložní generátor odborných otázek pro případ síťového výpadku
 */
function generateFallbackQuestions(topic, count) {
  const bank = [
    {
      cat: topic || "Počítačové sítě",
      q: `Jaký je hlavní účel protokolu DHCP v síťové architektuře na téma "${topic}"?`,
      opts: [
        "Automatické přidělování IP adres, masek podsítě a výchozí brány klientům",
        "Dynamický překlad doménových jmen na IP adresy",
        "Šifrování datového přenosu mezi klientem a serverem",
        "Fyzické propojení síťových rozhraní v lokální síti"
      ],
      a: 0,
      exp: "DHCP (Dynamic Host Configuration Protocol) slouží k automatické konfiguraci síťových parametrů pro nová zařízením v síti."
    },
    {
      cat: topic || "Kybernetická bezpečnost",
      q: `Co charakterizuje útok typu Phishing v kontextu zaměření "${topic}"?`,
      opts: [
        "Sociální inženýrství snažící se vylákat přihlašovací údaje klamavou komunikací",
        "Zahlcení síťového rozhraní obrovským množstvím požadavků (DDoS)",
        "Injekce škodlivého SQL kódu do databázových dotazů",
        "Neautorizovaný odposlech nešifrovaného bezdrátového přenosu"
      ],
      a: 0,
      exp: "Phishing využívá klamavé e-maily nebo stránky napodobující důvěryhodné instituce k získání citlivých údajů uživatelů."
    },
    {
      cat: topic || "Hardwarové technologie",
      q: `Která komponenta zajišťuje nejrychlejší vyrovnávací paměť procesoru pro téma "${topic}"?`,
      opts: [
        "Cache paměť (L1, L2, L3) integrovaná přímo v procesoru",
        "Operační paměť RAM (DDR4/DDR5)",
        "Sekundární rychlé úložiště NVMe SSD",
        "Grafická paměť VRAM na dedikované kartě"
      ],
      a: 0,
      exp: "L1, L2 a L3 Cache paměti jsou ultravysokorychlostní paměti přímo na čipu procesoru uchovávající nejpoužívanější instrukce."
    },
    {
      cat: topic || "Operační systémy",
      q: `Jaký je základní architektury rozdíl mezi procesem a vláknem (thread) u téma "${topic}"?`,
      opts: [
        "Vlákna sdílejí adresní prostor svého procesu, zatímco procesy mají oddělenou paměť",
        "Proces běží v uživatelském režimu, vlákno výhradně v jádře (kernel)",
        "Vlákno spotřebovává podstatně více systémových prostředků než proces",
        "Procesy nelze spouštět paralelně na vícejádrovém procesoru"
      ],
      a: 0,
      exp: "Vlákna jsou odlehčené jednotky vykonávání v rámci jednoho procesu a sdílejí jeho paměťový prostor i systémové zdroje."
    },
    {
      cat: topic || "Síťová infrastruktura",
      q: `Jakou roli plní Default Gateway (Výchozí brána) v konfiguračním nastavení "${topic}"?`,
      opts: [
        "Směruje datové pakety určené pro cíl mimo místní lokální podsíť",
        "Zajišťuje dynamický překlad IP adres v NAT routeru",
        "Blokuje nežádoucí příchozí síťová spojení na rozhraní",
        "Přiděluje fyzické MAC adresy síťovým rozhraním"
      ],
      a: 0,
      exp: "Výchozí brána je síťový uzel (router), přes který odcházejí pakety směřované do jiných podsítí nebo do sítě Internet."
    }
  ];

  const results = [];
  for (let i = 0; i < count; i++) {
    const t = bank[i % bank.length];
    results.push({
      cat: t.cat,
      q: count > bank.length ? `[Otázka ${i+1}] ${t.q}` : t.q,
      opts: [...t.opts],
      a: t.a,
      exp: t.exp
    });
  }
  return results;
}

/**
 * Vygeneruje praktické cvičení / lab assignment pomocí AI (Gemini)
 * Rozšířené parametry: taskCount, difficulty, timeLimit, bloomLevels, teacherNote
 */
export async function generateLabAssignmentWithAI({
  topic,
  subject = "POS",
  environment = "AlmaLinux 9",
  teamSize = "Jednotlivec",
  labStyle = "hands_on",
  taskCount = 5,
  difficulty = "intermediate",
  timeLimit = "",
  bloomLevels = [],
  teacherNote = "",
  customApiKey = ""
}) {
  const apiKey = customApiKey?.trim() || getActiveApiKey();

  // ── Režim výuky ──
  let stylePrompt = "";
  if (labStyle === "scenario") {
    stylePrompt = `
REŽIM: 🏢 Scénář z praxe (Slovní úloha / Projektové zadání)
- Formuluj cvičení jako reálný firemní projekt (např. "Jste IT správce a klient požaduje...").
- Neuváděj kuchařku příkazů krok za krokem. Uveď cíle, firemní požadavky a akceptační kritéria.
- Student musí sám vymyslet postup a nakonfigurovat řešení.`;
  } else if (labStyle === "troubleshooting") {
    stylePrompt = `
REŽIM: 🔍 Diagnostika & Troubleshooting (Rozbité prostředí / Incident)
- Formuluj cvičení jako řešení nefunkčního systému / incidentu.
- Popiš symptomy, diagnostické kroky (logy, firewall, práva) a instrukce pro obnovu.
- V setupCommands záměrně rozbi konfiguraci (špatná práva, zastavená služba, chybný soubor).`;
  } else {
    stylePrompt = `
REŽIM: 🛠️ Krok za krokem (Hands-on výuka)
- Uveď jasný, strukturovaný naváděcí postup krok za krokem.
- Ke každému kroku přidej nápovědu příkazu a způsob ověření.`;
  }

  // ── Obtížnost ──
  const difficultyMap = {
    easy: "🟢 Základní – jednoduchá konfigurace, základní příkazy, málo kroků",
    intermediate: "🟡 Středně pokročilá – kombinace více technik, vyžaduje porozumění",
    advanced: "🔴 Pokročilá – komplexní scénáře, bezpečnost, skriptování, vícestupňová konfigurace"
  };
  const difficultyPrompt = difficultyMap[difficulty] || difficultyMap.intermediate;

  // ── Bloomova taxonomie ──
  let bloomPrompt = "";
  if (bloomLevels && bloomLevels.length > 0) {
    bloomPrompt = `\nBLOOMOVA TAXONOMIE – Zaměř úkoly na tyto kognitivní úrovně: ${bloomLevels.join(", ")}.`;
  }

  // ── Detekce OS – bash vs PowerShell ──
  const envLower = environment.toLowerCase();
  const isLinux = ["alma", "ubuntu", "debian", "centos", "fedora", "rhel", "rocky", "linux", "suse"].some(kw => envLower.includes(kw));
  const isWindows = envLower.includes("windows");

  let scriptPrompt = "";
  if (isLinux) {
    scriptPrompt = `
SKRIPTY (POUZE PRO LINUX):
- setupCommands: pole bash příkazů pro přípravu výchozího stavu (vytvoření složek, souborů, instalace balíčků).
- checkLogic: krátký bash validační kód – MUSÍ vracet návratový kód 0 při splnění, nenulový při nesplnění.
  DŮLEŽITÉ: Pokud checkLogic obsahuje více příkazů, KAŽDÝ musí být na vlastním řádku.
  Příkazy se vykonají v subshell s "set -e", takže první chybný příkaz = celý úkol nesplněn.
  Nepřesměrovávej stdout/stderr – to dělá autograder automaticky.`;
  } else if (isWindows) {
    scriptPrompt = `
SKRIPTY: Pro Windows prostředí NEgeneruj setupCommands ani checkLogic (nech je prázdné []).
Místo toho se zaměř na kvalitní textové instrukce a commandHint s PowerShell/CMD příkazy.`;
  } else {
    scriptPrompt = `
SKRIPTY: Pro prostředí "${environment}" NEgeneruj setupCommands ani checkLogic (nech je prázdné []).
Zaměř se na kvalitní textové instrukce a commandHint specifické pro dané prostředí.`;
  }

  // ── Poznámka učitele ──
  let teacherNotePrompt = "";
  if (teacherNote && teacherNote.trim()) {
    teacherNotePrompt = `\nPOZNÁMKA OD VYUČUJÍCÍHO (respektuj ji při generování):\n"${teacherNote.trim()}"`;
  }

  const prompt = `
Jsi odborný pedagog a instruktor IT laboratoří pro VOŠ a SPŠE Františka Křižíka.
Vygeneruj strukturovaná data pro praktické cvičení ve formátu JSON.

ZADÁNÍ:
- Téma: "${topic}"
- Předmět / Třída: "${subject}"
- OS / Prostředí: "${environment}"
- Formát práce: "${teamSize}"
- Počet úkolů: ${taskCount}
- Obtížnost: ${difficultyPrompt}
${timeLimit ? `- Časový limit: ${timeLimit}` : ""}

${stylePrompt}
${bloomPrompt}
${teacherNotePrompt}

POŽADAVKY:
- Srozumitelná čeština pro středoškolské studenty.
- Pro každý úkol uveď: screenshotPrompt (co vyfotit), teacherSolution (vzorové řešení pro učitele).
${scriptPrompt}

VRAŤ VÝHRADNĚ PLATNÝ JSON:
{
  "title": "Název praktického cvičení",
  "subject": "${subject}",
  "environment": "${environment}",
  "teamFormat": "${teamSize}",
  "labStyle": "${labStyle}",
  "difficulty": "${difficulty}",
  "estimatedTime": "${timeLimit || "45 min"}",
  "objectives": ["Cíl 1", "Cíl 2", "Cíl 3"],
  "prerequisites": ["Požadavek 1", "Požadavek 2"],
  "tasks": [
    {
      "step": 1,
      "title": "Název úkolu",
      "instruction": "Co přesně má student udělat.",
      "commandHint": "doporučený příkaz",
      "screenshotPrompt": "co vyfotit",
      "teacherSolution": "Vzorové řešení",
      "setupCommands": ["příkaz1", "příkaz2"],
      "checkLogic": "test -f /etc/soubor && grep -q 'pattern' /etc/soubor"
    }
  ],
  "scoring": [
    {"task": "Úkol 1", "points": 30}
  ]
}
`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 8192,
            responseMimeType: "application/json"
          }
        })
      }
    );

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

    let clean = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
    const startIdx = clean.indexOf("{");
    const endIdx = clean.lastIndexOf("}");
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      clean = clean.substring(startIdx, endIdx + 1);
    }

    return JSON.parse(clean);
  } catch (err) {
    console.error("Gemini Lab Assignment generation error:", err);

    // Fallback – statická šablona
    const fallbackTaskCount = Math.max(2, Math.min(taskCount, 5));
    const fallbackTasks = [];
    for (let i = 1; i <= fallbackTaskCount; i++) {
      fallbackTasks.push({
        step: i,
        title: `Úkol ${i}: ${i === 1 ? "Příprava prostředí" : i === fallbackTaskCount ? "Verifikace a dokumentace" : "Hlavní konfigurace"}`,
        instruction: `Proveďte krok ${i} pro téma "${topic}" v prostředí ${environment}.`,
        commandHint: isLinux ? "sudo příkaz" : (isWindows ? "Get-Command" : "příkaz"),
        screenshotPrompt: `výstup kroku ${i}`,
        teacherSolution: `Vzorové řešení kroku ${i}`,
        setupCommands: [],
        checkLogic: ""
      });
    }
    const pointsPer = Math.round(100 / fallbackTaskCount);
    return {
      title: `Praktické cvičení: ${topic}`,
      subject,
      environment,
      teamFormat: teamSize,
      labStyle,
      difficulty,
      estimatedTime: timeLimit || "45 min",
      objectives: [
        `Nakonfigurovat a ověřit funkčnost prostředí ${environment} pro téma ${topic}`,
        "Zdokumentovat všechny provedené kroky",
        "Ověřit zabezpečení a funkčnost řešení"
      ],
      prerequisites: [
        `Funkční ${environment}`,
        "Přístupová práva správce"
      ],
      tasks: fallbackTasks,
      scoring: fallbackTasks.map((t, i) => ({
        task: t.title,
        points: i === fallbackTaskCount - 1 ? 100 - pointsPer * (fallbackTaskCount - 1) : pointsPer
      }))
    };
  }
}

/**
 * Odesílá zprávu a kontext AI asistentovi, obsluhuje function-calling smyčku a fallbacky.
 * @param {Object} params
 * @param {Array} params.history - Historie chatu (seznam objektů {role, parts})
 * @param {Array} params.tools - Deklarace nástrojů (tools)
 * @param {Function} params.onToolCall - Callback(name, args) vrací výsledek funkce
 * @param {string} [params.customApiKey] - Vlastní klíč z UI
 * @returns {Promise<Object>} { finalResponse, updatedHistory }
 */
export async function chatWithAssistantWithFallback({ history, tools, onToolCall, customApiKey }) {
  const apiKey = customApiKey?.trim() || getActiveApiKey();
  const keysToTry = Array.from(new Set([apiKey])).filter(Boolean);

  let updatedHistory = [...history];
  let loopCount = 0;
  const MAX_LOOPS = 5;

  const formattedTools = tools ? (Array.isArray(tools) && tools.length > 0 && tools[0].functionDeclarations ? tools : [{ functionDeclarations: tools }]) : undefined;

  while (loopCount < MAX_LOOPS) {
    loopCount++;
    let lastErrorMsg = "";
    let data = null;
    let usedModel = null;

    for (const key of keysToTry) {
      for (const model of CANDIDATE_MODELS) {
        try {
          const reqBody = {
            contents: updatedHistory,
            generationConfig: {
              temperature: 0.7,
              topP: 0.95,
              maxOutputTokens: 8192
            }
          };
          if (formattedTools) reqBody.tools = formattedTools;

          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": key
              },
              body: JSON.stringify(reqBody)
            }
          );
          
          data = await response.json();
          if (!response.ok) {
            lastErrorMsg = data.error?.message || response.statusText;
            continue;
          }
          
          usedModel = model;
          break; // success with this model and key
        } catch (err) {
          lastErrorMsg = err.message;
        }
      }
      if (usedModel) break; // success
    }

    if (!usedModel) {
      throw new Error(`AI API failed: ${lastErrorMsg || "No response from models"}`);
    }

    const candidate = data.candidates?.[0]?.content;
    const parts = candidate?.parts;
    
    if (!parts || parts.length === 0) {
      const fallbackText = "Rozumím.";
      updatedHistory.push({ role: "model", parts: [{ text: fallbackText }] });
      return { finalResponse: fallbackText, updatedHistory };
    }
    
    // Preserve entire parts array from model (including thoughts)
    updatedHistory.push({ role: "model", parts: [...parts] });

    // Check for function calls
    const functionCallPart = parts.find(p => p.functionCall);
    if (functionCallPart && typeof onToolCall === "function") {
      const call = functionCallPart.functionCall;
      const functionName = call.name;
      const functionArgs = call.args || {};
      
      let functionResult;
      try {
        functionResult = await onToolCall(functionName, functionArgs);
      } catch (err) {
        functionResult = { error: err.message };
      }
      
      updatedHistory.push({
        role: "user",
        parts: [{
          functionResponse: {
            name: functionName,
            response: functionResult && typeof functionResult === "object" ? functionResult : { result: functionResult }
          }
        }]
      });
    } else {
      const finalResponse = candidate.parts?.[0]?.text || parts.map(p => p.text).filter(Boolean).join(" ") || "Rozumím.";
      return { finalResponse, updatedHistory };
    }
  }
  
  const finalResponse = "Dosáhl jsem limitu kroků pro řetězení úkolů. Pokud potřebujete další akce, napište prosím další zprávu.";
  updatedHistory.push({ role: "model", parts: [{ text: finalResponse }] });
  return { finalResponse, updatedHistory };
}
