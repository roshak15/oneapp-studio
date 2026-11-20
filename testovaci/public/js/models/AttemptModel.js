// ============================================================
// AttemptModel.js – Model pokusů (výsledky testů v Firestore)
// Ukládáme POUZE uid (ne jméno!), testId, výsledky
// ============================================================

import {
  collection, doc, addDoc, updateDoc, getDocs, getDoc,
  query, where, orderBy, serverTimestamp, limit
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "../config/firebase.js";

const ATTEMPTS_COLLECTION = "attempts";

/**
 * Vytvoří nový pokus v Firestore při spuštění testu
 * @param {string} uid
 * @param {string} testId
 * @param {number} attemptNumber – kolikátý pokus to je
 * @returns {string} attemptId
 */
export async function startAttempt(uid, testId, attemptNumber) {
  const docRef = await addDoc(collection(db, ATTEMPTS_COLLECTION), {
    uid,           // Pouze UID, nikdy jméno!
    testId,
    attemptNumber,
    startedAt: serverTimestamp(),
    finishedAt: null,
    duration: null,
    score: null,
    maxScore: null,
    grade: null,
    percent: null,
    cheated: false,
    cheatReason: null,
    answers: [],
    status: "in_progress",
    deviceInfo: {
      platform: navigator.platform || "unknown",
      userAgent: navigator.userAgent.substring(0, 200)
    }
  });
  return docRef.id;
}

/**
 * Uloží výsledek dokončeného pokusu
 * @param {string} attemptId
 * @param {Object} result
 */
export async function saveAttempt(attemptId, result) {
  const ref = doc(db, ATTEMPTS_COLLECTION, attemptId);
  await updateDoc(ref, {
    finishedAt: serverTimestamp(),
    duration: result.duration,       // sekundy
    score: result.score,
    maxScore: result.maxScore,
    grade: result.grade,
    percent: result.percent,
    cheated: result.cheated,
    cheatReason: result.cheatReason || null,
    answers: result.answers,         // pole indexů odpovědí
    status: "finished"
  });
}

/**
 * Načte pokus podle ID
 * @param {string} attemptId
 * @returns {Object|null}
 */
export async function getAttempt(attemptId) {
  const snap = await getDoc(doc(db, ATTEMPTS_COLLECTION, attemptId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Načte všechny pokusy konkrétního uživatele pro daný test
 * @param {string} uid
 * @param {string} testId
 * @returns {Array}
 */
export async function getAttemptsByUserAndTest(uid, testId) {
  const q = query(
    collection(db, ATTEMPTS_COLLECTION),
    where("uid", "==", uid),
    where("testId", "==", testId),
    orderBy("startedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Načte historii pokusů uživatele (všechny testy)
 * @param {string} uid
 * @returns {Array}
 */
export async function getAttemptsByUser(uid) {
  const q = query(
    collection(db, ATTEMPTS_COLLECTION),
    where("uid", "==", uid),
    where("status", "==", "finished"),
    orderBy("startedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Načte všechny pokusy pro konkrétní test (pro admina)
 * @param {string} testId
 * @param {number} maxResults
 * @returns {Array}
 */
export async function getAttemptsByTest(testId, maxResults = 500) {
  const q = query(
    collection(db, ATTEMPTS_COLLECTION),
    where("testId", "==", testId),
    where("status", "==", "finished"),
    orderBy("startedAt", "desc"),
    limit(maxResults)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Načte všechny pokusy (pro admin přehled)
 * @returns {Array}
 */
export async function getAllAttempts(maxResults = 1000) {
  try {
    const q = query(
      collection(db, ATTEMPTS_COLLECTION),
      orderBy("startedAt", "desc"),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn("getAllAttempts fallback without orderBy:", err.message);
    const q = query(
      collection(db, ATTEMPTS_COLLECTION),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return docs.sort((a, b) => {
      const ta = a.startedAt?.seconds ?? 0;
      const tb = b.startedAt?.seconds ?? 0;
      return tb - ta;
    });
  }
}


/**
 * Čisté pomocné funkce (formatDuration, shortUid, generateNickname) jsou v utils/formatUtils.js;
 * zde zůstávají re-exportovány kvůli zpětné kompatibilitě importů.
 */
export { formatDuration, shortUid, generateNickname } from "../utils/formatUtils.js";
