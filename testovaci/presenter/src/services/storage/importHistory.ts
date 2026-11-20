/**
 * Historie importů — posledních 8 vstupů (JSON i Markdown) uložených v prohlížeči.
 *
 * Slouží k vrácení zpět: když nový import přepíše obsah, dá se předchozí
 * verze vybrat ze seznamu a načíst znovu. Ukládá se surový text, takže
 * obnova jde přes stejnou cestu jako první načtení (ingestRaw).
 */

import { createId } from '../../core/utils/ids';
import { STORAGE_KEYS } from './storage';

const KEY = STORAGE_KEYS.importHistory;
const MAX_ENTRIES = 8;
/** Delší vstupy nezdržují, ale localStorage má limit — 400 kB na záznam stačí. */
const MAX_CHARS = 400_000;

export interface ImportHistoryEntry {
  id: string;
  /** Kdy se import povedl (ISO). */
  at: string;
  /** Odkud přišel: „úvodní obrazovka“, „studio promptů“, „panel JSON“… */
  source: string;
  /** „json“ nebo „markdown“ */
  kind: 'json' | 'markdown';
  /** Popisný titulek pro seznam — název materiálu, pokud se dal zjistit. */
  label: string;
  /** Krátké shrnutí obsahu, např. „12 snímků, 5 kapitol“. */
  detail?: string;
  /** Surový text, který se dá znovu načíst. */
  raw: string;
  /** Velikost v znacích — do seznamu. */
  size: number;
}

function safeRead(): ImportHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.raw === 'string') : [];
  } catch {
    return [];
  }
}

function safeWrite(entries: ImportHistoryEntry[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Plná kvóta — zkusíme uložit jen nejnovější záznam.
    try {
      window.localStorage.setItem(KEY, JSON.stringify(entries.slice(0, 1)));
    } catch {
      /* historie je jen komfort, bez ní se nic nerozbije */
    }
  }
}

export function listImportHistory(): ImportHistoryEntry[] {
  return safeRead();
}

export function clearImportHistory() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function removeImportHistoryEntry(id: string): ImportHistoryEntry[] {
  const next = safeRead().filter((e) => e.id !== id);
  safeWrite(next);
  return next;
}

export function recordImport(input: {
  raw: string;
  kind: 'json' | 'markdown';
  source: string;
  detail?: string;
  label?: string;
}): ImportHistoryEntry[] {
  const raw = input.raw || '';
  if (!raw.trim() || raw.length > MAX_CHARS) return safeRead();

  const entry: ImportHistoryEntry = {
    id: createId('imp'),
    at: new Date().toISOString(),
    source: input.source,
    kind: input.kind,
    label: input.label || guessLabel(raw, input.kind),
    detail: input.detail,
    raw,
    size: raw.length,
  };

  const prev = safeRead().filter((e) => e.raw !== raw);
  const next = [entry, ...prev].slice(0, MAX_ENTRIES);
  safeWrite(next);
  return next;
}

/** Vytáhne z obsahu název — z JSON klíče title, z Markdownu prvního nadpisu. */
function guessLabel(raw: string, kind: 'json' | 'markdown'): string {
  if (kind === 'markdown') {
    const m = raw.match(/^#{1,3}\s+(.+)$/m);
    if (m) return m[1].trim().slice(0, 80);
    return 'Markdown bez nadpisu';
  }
  try {
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    const title =
      parsed?.title ||
      parsed?.deck?.title ||
      parsed?.document?.title ||
      parsed?.meta?.title ||
      parsed?.presentation?.title;
    if (typeof title === 'string' && title.trim()) return title.trim().slice(0, 80);
  } catch {
    /* nevadí */
  }
  const m = raw.match(/"title"\s*:\s*"([^"]{3,80})"/);
  return m ? m[1] : 'Materiál bez názvu';
}

/** Čas ve formátu „1. 9. 6:42“ pro seznam. */
export function formatHistoryTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('cs-CZ', {
      day: 'numeric',
      month: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatHistorySize(chars: number): string {
  if (chars < 1024) return `${chars} znaků`;
  return `${(chars / 1024).toFixed(1)} kB`;
}
