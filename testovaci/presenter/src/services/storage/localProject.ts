import { LectureDeck } from '../../core/types/presentation';
import { StudyDocument } from '../../core/types/document';
import { readStorage, writeStorage, removeStorage } from './storage';

const STORAGE_PREFIX = 'spse_project_slot_';
const SLOTS_INDEX_KEY = 'spse_project_slots_index';
const LEGACY_PROJECT_KEY = 'spse_saved_project';

export interface SavedProjectMeta {
  id: string;
  name: string;
  subject?: string;
  slidesCount: number;
  sectionsCount: number;
  updatedAt: number;
}

export interface SavedProjectData {
  id: string;
  name: string;
  deck: LectureDeck;
  document: StudyDocument;
  updatedAt: number;
}

function getSlotsIndex(): SavedProjectMeta[] {
  const raw = readStorage(SLOTS_INDEX_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveSlotsIndex(index: SavedProjectMeta[]) {
  writeStorage(SLOTS_INDEX_KEY, JSON.stringify(index));
}

/**
 * Migruje starý formát (pokud existuje jediný uložený projekt ze starší verze)
 */
export function migrateLegacyProjectIfNeeded(): void {
  const legacyRaw = readStorage(LEGACY_PROJECT_KEY);
  if (!legacyRaw) return;

  try {
    const legacy = JSON.parse(legacyRaw);
    if (legacy && legacy.deck && legacy.document) {
      const existing = getSlotsIndex();
      if (existing.length === 0) {
        const id = 'legacy-default';
        const name = legacy.deck.title || legacy.document.title || 'Migrovaný projekt';
        saveProjectSlot(id, name, legacy.deck, legacy.document);
      }
    }
  } catch {
    // Ignorujeme vadná legacy data
  }
}

/**
 * Vrátí seznam všech uložených projektů se základními metadaty.
 */
export function listSavedProjects(): SavedProjectMeta[] {
  migrateLegacyProjectIfNeeded();
  return getSlotsIndex().sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Uloží projekt do slotu se zadaným ID a jménem. Pokud ID není zadáno, vytvoří nové.
 */
export function saveProjectSlot(
  id: string,
  name: string,
  deck: LectureDeck,
  document: StudyDocument
): SavedProjectMeta {
  const updatedAt = Date.now();
  const safeName = name.trim() || deck.title?.trim() || 'Bez názvu';

  const meta: SavedProjectMeta = {
    id,
    name: safeName,
    subject: deck.subject,
    slidesCount: deck.slides?.length || 0,
    sectionsCount: document.sections?.length || 0,
    updatedAt,
  };

  const payload: SavedProjectData = {
    id,
    name: safeName,
    deck,
    document,
    updatedAt,
  };

  writeStorage(`${STORAGE_PREFIX}${id}`, JSON.stringify(payload));

  const index = getSlotsIndex().filter((p) => p.id !== id);
  index.unshift(meta);
  saveSlotsIndex(index);

  return meta;
}

/**
 * Načte konkrétní projekt podle ID.
 */
export function loadProjectSlot(id: string): SavedProjectData | null {
  const raw = readStorage(`${STORAGE_PREFIX}${id}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    console.error(`Chyba při načítání projektu ${id}`, e);
    return null;
  }
}

/**
 * Smaže projekt ze slotu podle ID.
 */
export function deleteProjectSlot(id: string): boolean {
  removeStorage(`${STORAGE_PREFIX}${id}`);
  const index = getSlotsIndex().filter((p) => p.id !== id);
  saveSlotsIndex(index);
  return true;
}

/**
 * Zpětná kompatibilita pro stávající importy.
 */
export function saveProject(deck: LectureDeck, document: StudyDocument, customName?: string) {
  const id = 'slot-current';
  const name = customName || deck.title || 'Aktuální projekt';
  return saveProjectSlot(id, name, deck, document);
}

export function loadProject(): { timestamp: number; deck: LectureDeck; document: StudyDocument } | null {
  const slot = loadProjectSlot('slot-current') || (listSavedProjects().length > 0 ? loadProjectSlot(listSavedProjects()[0].id) : null);
  if (!slot) return null;
  return {
    timestamp: slot.updatedAt,
    deck: slot.deck,
    document: slot.document,
  };
}

export function deleteProject() {
  const slots = listSavedProjects();
  for (const s of slots) {
    deleteProjectSlot(s.id);
  }
  try {
    window.localStorage.removeItem(LEGACY_PROJECT_KEY);
  } catch {
    // ignore
  }
}

export function hasSavedProject(): boolean {
  return listSavedProjects().length > 0;
}
