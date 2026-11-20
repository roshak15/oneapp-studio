// ============================================================
// AuthController.js – Google přihlášení a správa session
// ============================================================

import {
  signInWithPopup, signInWithRedirect, getRedirectResult,
  signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { auth, googleProvider, ADMIN_EMAIL } from "../config/firebase.js";
import { ensureUser } from "../models/UserModel.js";

let _currentUser = null;
let _isAdmin = false;
let _authListeners = [];

/**
 * Inicializuje auth listener – volej jednou při startu aplikace
 * @param {Function} onAuth – callback(user, isAdmin) po auth změně
 */
export function initAuth(onAuth) {
  // Zpracuj redirect výsledek (pro mobily kde popup nefunguje nebo po redirect flow)
  getRedirectResult(auth).then(async (result) => {
    if (result?.user) {
      await _handleUserSignedIn(result.user);
      onAuth(_currentUser, _isAdmin);
    }
  }).catch((err) => {
    console.error("Redirect login error:", err);
    if (err.code !== "auth/credential-already-in-use" && err.code !== "auth/popup-closed-by-user") {
      alert(err.message || "Přihlášení selhalo.");
    }
  });

  // Sleduj stav přihlášení
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        await _handleUserSignedIn(user);
      } catch (err) {
        alert(err.message);
        _currentUser = null;
        _isAdmin = false;
        onAuth(null, false);
        return;
      }
    } else {
      _currentUser = null;
      _isAdmin = false;
    }
    onAuth(_currentUser, _isAdmin);
  });
}

/**
 * Přihlásí uživatele přes Google
 * Automaticky zvolí popup (desktop) nebo redirect (mobil)
 */
export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    if (result?.user) {
      await _handleUserSignedIn(result.user);
    }
    return result?.user;
  } catch (err) {
    if (err.code === "auth/popup-blocked" || err.code === "auth/popup-closed-by-user") {
      await signInWithRedirect(auth, googleProvider);
    } else if (err.code !== "auth/cancelled-popup-request") {
      throw err;
    }
  }
}

/**
 * Odhlásí uživatele
 */
export async function logOut() {
  try {
    await signOut(auth);
  } finally {
    _currentUser = null;
    _isAdmin = false;
  }
}

/**
 * Vrátí aktuálně přihlášeného uživatele
 */
export function getCurrentUser() {
  return _currentUser;
}

/**
 * Vrátí zda je aktuální uživatel admin
 */
export function getIsAdmin() {
  return _isAdmin;
}

// ───────────────────────────────────────────────────────────
// Privátní funkce
// ───────────────────────────────────────────────────────────

async function _handleUserSignedIn(user) {
  const email = (user.email || "").toLowerCase();
  if (!email || !email.endsWith("@skolakrizik.cz")) {
    await signOut(auth);
    _currentUser = null;
    _isAdmin = false;
    throw new Error("Přihlášení je povolené pouze pro školní e-maily @skolakrizik.cz");
  }

  _currentUser = user;
  _isAdmin = user.email === ADMIN_EMAIL && user.emailVerified === true;

  // Nekritická synchronizace profilu v Firestore – spuštěna asynchronně, aby neblokovala UI
  ensureUser(user.uid, user.email).catch((err) => {
    console.warn("ensureUser warning (non-blocking):", err);
  });
}

function _isMobile() {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}
