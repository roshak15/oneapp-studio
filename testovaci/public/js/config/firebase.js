// ============================================================
// firebase.js – Firebase inicializace & konfigurace
// Projekt: skolakriziktesty
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// Firebase config – projekt: SkolaKrizikTesty
export const firebaseConfig = {
  apiKey: "AIzaSyAuJ8WSy7-h6hqTqqjB7UVkCEOOzFIkl1k",
  authDomain: "skolakriziktesty.firebaseapp.com",
  projectId: "skolakriziktesty",
  storageBucket: "skolakriziktesty.firebasestorage.app",
  messagingSenderId: "162404729227",
  appId: "1:162404729227:web:c14cf6bf493259c827af8e"
};

// Inicializace Firebase
const app = initializeApp(firebaseConfig);

// Firebase Auth – Google provider
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Google provider: s předvybranou a preferovanou školní doménou @skolakrizik.cz
googleProvider.setCustomParameters({
  prompt: "select_account",
  hd: "skolakrizik.cz"
});

// Firestore database
export const db = getFirestore(app);

// Admin email – pouze tento email dostane admin roli automaticky
export const ADMIN_EMAIL = "filip.hanel@skolakrizik.cz";
