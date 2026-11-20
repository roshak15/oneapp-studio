/**
 * Bezpečný přístup k localStorage.
 *
 * V soukromém režimu Safari nebo při plném úložišti `localStorage` vyhazuje
 * výjimky – bez obalu by spadla celá aplikace už při načtení tématu.
 */

export const STORAGE_KEYS = {
  colorScheme: 'theme',
  subjectTheme: 'subject-theme',
  gemini: 'krizikprez.gemini.v1',
  importHistory: 'krizikprez.importHistory.v1',
} as const;

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* úložiště není dostupné – tichá degradace */
  }
}

export function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function readStorageJson<T>(key: string): T | null {
  const raw = readStorage(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeStorageJson(key: string, value: unknown): void {
  writeStorage(key, JSON.stringify(value));
}
