/**
 * Detekce běhového prostředí prohlížeče (embedded WebView, dostupnost IDB/localStorage, online stav).
 * Bezpečné pro Node/Vitest testy bez `window`.
 */

const EMBEDDED_UA_PATTERN =
  /\b(Electron|WebView|wv|VSCode|Antigravity|Cursor|FBAN|FBAV|Instagram|Line|MicroMessenger)\b/i;

export function isEmbeddedBrowser(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    if (window.self !== window.top) {
      return true;
    }
  } catch {
    // Cross-origin frame access throws -> definitely embedded
    return true;
  }

  try {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    if (EMBEDDED_UA_PATTERN.test(ua)) {
      return true;
    }
  } catch {
    /* ignore */
  }

  return false;
}

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
  } catch {
    return false;
  }
}

export function isLocalStorageAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const probeKey = '__oneapp_ls_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}
