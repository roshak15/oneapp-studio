// ============================================================
// formatUtils.js – Čisté pomocné funkce (formátování, pseudonymizace)
// Bez závislostí na Firebase, proto snadno testovatelné.
// ============================================================

/**
 * Formátuje dobu trvání v sekundách na MM:SS
 * @param {number} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return "–";
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/**
 * Vrátí zkrácené UID pro zobrazení (pseudoanonymita)
 * @param {string} uid
 * @returns {string} např. "abc12...xyz9"
 */
export function shortUid(uid) {
  if (!uid || uid.length < 10) return uid;
  const nick = generateNickname(uid);
  return `${uid.substring(0, 5)}…${uid.substring(uid.length - 4)} (${nick})`;
}

/**
 * Deterministic pseudo-anonymous nickname generator based on UID
 * (Generuje stabilní náhodnou přezdívku jako "Veselý Klokan" pro daného studenta)
 */
export function generateNickname(uid) {
  if (!uid) return "Anonymní Žák";

  const adjectives = [
    "Veselý", "Bystrý", "Rychlý", "Chytrý", "Kouzelný", "Odvážný", "Moudrý", "Šťastný",
    "Divoký", "Klidný", "Hravý", "Zvídavý", "Létající", "Zlatý", "Modrý", "Zelený"
  ];
  const nouns = [
    "Klíště", "Klokan", "Delfín", "Orel", "Tygr", "Ježek", "Tučňák", "Sobík",
    "Sysel", "Krab", "Brouk", "Rys", "Medvěd", "Sokol", "Vlk", "Lišák"
  ];

  // Hash UID string to integer
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash << 5) - hash + uid.charCodeAt(i);
    hash |= 0;
  }
  hash = Math.abs(hash);

  const adj = adjectives[hash % adjectives.length];
  const noun = nouns[Math.floor(hash / adjectives.length) % nouns.length];

  return `${adj} ${noun}`;
}
