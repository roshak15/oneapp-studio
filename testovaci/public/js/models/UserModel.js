// ============================================================
// UserModel.js – Model uživatele (pseudoanonymní profil)
// Ukládáme POUZE uid, nikdy jméno ani email!
// ============================================================

import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, serverTimestamp, increment
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db, ADMIN_EMAIL } from "../config/firebase.js";

/**
 * Zajistí existenci uživatelského profilu v Firestore.
 * Pokud uživatel neexistuje, vytvoří minimální záznam (jen uid + role).
 * @param {string} uid
 * @param {string} email – použito pouze pro přiřazení admin role, nikdy neuloženo
 */
export async function ensureUser(uid, email) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    const role = email === ADMIN_EMAIL ? "admin" : "student";
    await setDoc(ref, {
      role,
      attemptCount: {},
      createdAt: serverTimestamp()
    });
  } else {
    // Zkontroluj jestli admin email nemá stále student roli (bezpečnostní aktualizace)
    const data = snap.data();
    if (email === ADMIN_EMAIL && data.role !== "admin") {
      await updateDoc(ref, { role: "admin" });
    }
  }
}

/**
 * Načte uživatelský profil z Firestore
 * @param {string} uid
 * @returns {Object|null}
 */
export async function getUser(uid) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  return snap.exists() ? { uid, ...snap.data() } : null;
}

/**
 * Zkontroluje zda má uživatel admin roli
 * @param {string} uid
 * @returns {boolean}
 */
export async function isAdmin(uid) {
  const user = await getUser(uid);
  return user?.role === "admin";
}

/**
 * Vrátí počet zbývajících pokusů pro daný test
 * @param {string} uid
 * @param {string} testId
 * @param {number} maxAttempts
 * @returns {number}
 */
export async function getRemainingAttempts(uid, testId, maxAttempts) {
  try {
    let usedInDb = 0;
    const user = await getUser(uid);
    if (user) {
      usedInDb = user.attemptCount?.[testId] ?? 0;
    }

    // Dodatečná kontrola přímo z kolekce 'attempts' (reálné nesmazané pokusy)
    let usedInAttemptsColl = 0;
    try {
      const q = query(
        collection(db, "attempts"),
        where("uid", "==", uid),
        where("testId", "==", testId)
      );
      const snap = await getDocs(q);
      usedInAttemptsColl = snap.docs.length;
    } catch (e) {}

    // Synchronizace localStorage s databází (pokud admin v DB pokusy resetoval, vyčisti starý localStorage klíč)
    const localKey = `attempts_${uid}_${testId}`;
    if (usedInDb === 0 && usedInAttemptsColl === 0) {
      try { localStorage.removeItem(localKey); } catch (e) {}
    }

    let usedInLocal = 0;
    try {
      const stored = localStorage.getItem(localKey);
      if (stored !== null) {
        usedInLocal = parseInt(stored) || 0;
      }
    } catch (e) {}

    const used = Math.max(usedInDb, usedInAttemptsColl, usedInLocal);
    return Math.max(0, maxAttempts - used);
  } catch (e) {
    console.warn("getRemainingAttempts warn:", e);
    return maxAttempts;
  }
}

/**
 * Inkrementuje čítač pokusů pro daný test (v DB i v localStorage)
 * @param {string} uid
 * @param {string} testId
 */
export async function incrementAttemptCount(uid, testId) {
  try {
    const key = `attempts_${uid}_${testId}`;
    const stored = parseInt(localStorage.getItem(key) || "0") || 0;
    localStorage.setItem(key, (stored + 1).toString());
  } catch (e) {}

  const ref = doc(db, "users", uid);
  try {
    await updateDoc(ref, {
      [`attemptCount.${testId}`]: increment(1)
    });
  } catch (e) {
    console.warn("incrementAttemptCount warn:", e);
  }
}

/**
 * Resetuje čítač pokusů pro konkrétního studenta a test (vymaže i localStorage)
 * @param {string} uid
 * @param {string} testId
 */
export async function resetAttemptCount(uid, testId) {
  // 1. Vymazat všechny variace klíčů v localStorage
  try {
    localStorage.removeItem(`attempts_${uid}_${testId}`);
    Object.keys(localStorage).forEach(key => {
      if (key.includes(uid) && key.includes(testId)) {
        localStorage.removeItem(key);
      }
    });
  } catch (e) {}

  // 2. Vynulovat počítadlo v uživatelském profilu /users/
  const ref = doc(db, "users", uid);
  try {
    await updateDoc(ref, {
      [`attemptCount.${testId}`]: 0
    });
  } catch (e) {
    console.warn("resetAttemptCount Firestore update note:", e.message);
  }

  // 3. Odstranit pokusy v kolekce 'attempts'
  try {
    const q = query(
      collection(db, "attempts"),
      where("uid", "==", uid),
      where("testId", "==", testId)
    );
    const snap = await getDocs(q);
    const deletePromises = snap.docs.map(d => deleteDoc(doc(db, "attempts", d.id)));
    await Promise.all(deletePromises);
  } catch (e) {
    console.warn("resetAttemptCount attempts collection delete note:", e.message);
  }
}

/**
 * Resetuje čítač pokusů VŠEM uživatelům (vymaže i vše v localStorage a v kolekci attempts)
 */
export async function resetAllUsersAttempts() {
  try {
    // Vycistit lokalni klice pokusu
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith("attempts_")) {
        localStorage.removeItem(key);
      }
    });
  } catch (e) {}

  try {
    const snap = await getDocs(collection(db, "users"));
    const promises = snap.docs.map(d => setDoc(doc(db, "users", d.id), { attemptCount: {} }, { merge: true }));
    await Promise.all(promises);
  } catch (e) {
    console.warn("resetAllUsersAttempts Firestore permission note:", e.message);
  }

  try {
    const snap = await getDocs(collection(db, "attempts"));
    const promises = snap.docs.map(d => deleteDoc(doc(db, "attempts", d.id)));
    await Promise.all(promises);
  } catch (e) {
    console.warn("resetAllUsersAttempts attempts collection delete note:", e.message);
  }
}
