import { LectureDeck } from '../../core/types/presentation';
import { StudyDocument } from '../../core/types/document';
import { readStorage, writeStorage } from './storage';

const HISTORY_KEY = 'spse_undo_history_v1';
const MAX_HISTORY_STEPS = 10;

export interface HistorySnapshot {
  timestamp: number;
  deck: LectureDeck;
  document: StudyDocument;
  description?: string;
}

interface HistoryStore {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
}

function getStore(): HistoryStore {
  const raw = readStorage(HISTORY_KEY);
  if (!raw) return { past: [], future: [] };
  try {
    const parsed = JSON.parse(raw);
    return {
      past: Array.isArray(parsed?.past) ? parsed.past : [],
      future: Array.isArray(parsed?.future) ? parsed.future : [],
    };
  } catch {
    return { past: [], future: [] };
  }
}

function setStore(store: HistoryStore): void {
  writeStorage(HISTORY_KEY, JSON.stringify(store));
}

/**
 * Uloží aktuální stav před provedením změny (např. smazání slidu).
 */
export function pushHistorySnapshot(deck: LectureDeck, document: StudyDocument, description?: string): void {
  try {
    const store = getStore();
    const snapshot: HistorySnapshot = {
      timestamp: Date.now(),
      deck: structuredClone(deck),
      document: structuredClone(document),
      description,
    };

    const newPast = [...store.past, snapshot];
    if (newPast.length > MAX_HISTORY_STEPS) {
      newPast.shift();
    }

    setStore({
      past: newPast,
      future: [], // Nová akce vyčistí redo větev
    });
  } catch (e) {
    console.warn('Nelze uložit stav do historie kroků zpět', e);
  }
}

/**
 * Zjistí, zda je k dispozici krok zpět.
 */
export function canUndoHistory(): boolean {
  return getStore().past.length > 0;
}

/**
 * Zjistí, zda je k dispozici krok vpřed.
 */
export function canRedoHistory(): boolean {
  return getStore().future.length > 0;
}

/**
 * Provede krok zpět: vrátí předchozí stav a aktuální stav přesune do future.
 */
export function undoHistory(
  currentDeck: LectureDeck,
  currentDocument: StudyDocument
): HistorySnapshot | null {
  const store = getStore();
  if (store.past.length === 0) return null;

  const previous = store.past[store.past.length - 1];
  const newPast = store.past.slice(0, -1);

  const currentSnapshot: HistorySnapshot = {
    timestamp: Date.now(),
    deck: structuredClone(currentDeck),
    document: structuredClone(currentDocument),
  };

  const newFuture = [currentSnapshot, ...store.future];
  if (newFuture.length > MAX_HISTORY_STEPS) {
    newFuture.pop();
  }

  setStore({ past: newPast, future: newFuture });
  return previous;
}

/**
 * Provede krok vpřed.
 */
export function redoHistory(
  currentDeck: LectureDeck,
  currentDocument: StudyDocument
): HistorySnapshot | null {
  const store = getStore();
  if (store.future.length === 0) return null;

  const next = store.future[0];
  const newFuture = store.future.slice(1);

  const currentSnapshot: HistorySnapshot = {
    timestamp: Date.now(),
    deck: structuredClone(currentDeck),
    document: structuredClone(currentDocument),
  };

  const newPast = [...store.past, currentSnapshot];
  if (newPast.length > MAX_HISTORY_STEPS) {
    newPast.shift();
  }

  setStore({ past: newPast, future: newFuture });
  return next;
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}
