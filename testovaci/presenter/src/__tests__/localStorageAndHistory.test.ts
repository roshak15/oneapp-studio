import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  listSavedProjects,
  saveProjectSlot,
  loadProjectSlot,
  deleteProjectSlot,
  hasSavedProject,
  saveProject,
  loadProject,
  deleteProject,
} from '../services/storage/localProject';
import {
  pushHistorySnapshot,
  undoHistory,
  redoHistory,
  canUndoHistory,
  canRedoHistory,
  clearHistory,
} from '../services/storage/historyStorage';
import { LectureDeck } from '../core/types/presentation';
import { StudyDocument } from '../core/types/document';
import { SAMPLE_DECKS } from '../services/storage/sampleDecks';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';

const dummyDeck: LectureDeck = structuredClone(SAMPLE_DECKS.os_processes);
const dummyDoc: StudyDocument = structuredClone(SAMPLE_DOCUMENTS.os_processes);

// Polyfill in-memory localStorage for Node test runner
const memoryStore = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, val: string) => { memoryStore.set(key, val); },
  removeItem: (key: string) => { memoryStore.delete(key); },
  clear: () => { memoryStore.clear(); },
  get length() { return memoryStore.size; },
  key: (i: number) => Array.from(memoryStore.keys())[i] ?? null,
};

vi.stubGlobal('localStorage', localStorageMock);
(globalThis as unknown as { window: unknown }).window = {
  localStorage: localStorageMock,
};

describe('localProject - podpora slotů a zpětné kompatibility', () => {
  beforeEach(() => {
    localStorageMock.clear();
  });

  it('vrací prázdný seznam projektů když nic není uloženo', () => {
    expect(listSavedProjects()).toEqual([]);
    expect(hasSavedProject()).toBe(false);
  });

  it('uloží projekt do slotu a načte ho', () => {
    const meta = saveProjectSlot('slot-1', 'Moje síťová přednáška', dummyDeck, dummyDoc);
    expect(meta.name).toBe('Moje síťová přednáška');
    expect(meta.slidesCount).toBe(dummyDeck.slides.length);

    const list = listSavedProjects();
    expect(list.length).toBe(1);
    expect(list[0].id).toBe(meta.id);

    const loaded = loadProjectSlot(meta.id);
    expect(loaded).not.toBeNull();
    expect(loaded?.deck.slides[0].title).toBe(dummyDeck.slides[0].title);
    expect(loaded?.document.title).toBe(dummyDoc.title);
  });

  it('smaže projekt ze slotu', () => {
    const meta = saveProjectSlot('slot-to-delete', 'Projekt ke smazání', dummyDeck, dummyDoc);
    expect(listSavedProjects().length).toBe(1);

    const deleted = deleteProjectSlot(meta.id);
    expect(deleted).toBe(true);
    expect(listSavedProjects().length).toBe(0);
    expect(loadProjectSlot(meta.id)).toBeNull();
  });

  it('migruje starý formát spse_saved_project do nového úložiště', () => {
    localStorageMock.setItem(
      'spse_saved_project',
      JSON.stringify({
        deck: dummyDeck,
        document: dummyDoc,
        timestamp: Date.now(),
      })
    );

    const list = listSavedProjects();
    expect(list.length).toBe(1);
    expect(list[0].name).toBe(dummyDeck.title);

    const loaded = loadProject();
    expect(loaded).not.toBeNull();
    expect(loaded?.deck.slides[0].title).toBe(dummyDeck.slides[0].title);
  });

  it('fungují staré pomocné metody saveProject, loadProject, deleteProject', () => {
    saveProject(dummyDeck, dummyDoc);
    expect(hasSavedProject()).toBe(true);

    const loaded = loadProject();
    expect(loaded?.document.title).toBe(dummyDoc.title);

    deleteProject();
    expect(hasSavedProject()).toBe(false);
  });
});

describe('historyStorage - Undo / Redo kroky', () => {
  beforeEach(() => {
    clearHistory();
  });

  it('správně inicializuje prázdnou historii', () => {
    expect(canUndoHistory()).toBe(false);
    expect(canRedoHistory()).toBe(false);
  });

  it('zaznamená snapshot a umožní krok zpět a krok vpřed', () => {
    const deckV1 = { ...dummyDeck, slides: [{ ...dummyDeck.slides[0], title: 'Verze 1' }] };
    const deckV2 = { ...dummyDeck, slides: [{ ...dummyDeck.slides[0], title: 'Verze 2' }] };

    pushHistorySnapshot(deckV1, dummyDoc, 'Před editací');
    expect(canUndoHistory()).toBe(true);
    expect(canRedoHistory()).toBe(false);

    const undone = undoHistory(deckV2, dummyDoc);
    expect(undone).not.toBeNull();
    expect(undone?.deck.slides[0].title).toBe('Verze 1');
    expect(canUndoHistory()).toBe(false);
    expect(canRedoHistory()).toBe(true);

    const redone = redoHistory(undone!.deck, dummyDoc);
    expect(redone).not.toBeNull();
    expect(redone?.deck.slides[0].title).toBe('Verze 2');
    expect(canUndoHistory()).toBe(true);
    expect(canRedoHistory()).toBe(false);
  });

  it('omezí historii na maximální počet kroků', () => {
    for (let i = 0; i < 15; i++) {
      pushHistorySnapshot(
        { ...dummyDeck, slides: [{ ...dummyDeck.slides[0], title: `Krok ${i}` }] },
        dummyDoc
      );
    }

    let count = 0;
    let curr = dummyDeck;
    while (canUndoHistory()) {
      const snap = undoHistory(curr, dummyDoc);
      if (!snap) break;
      curr = snap.deck;
      count++;
    }
    expect(count).toBe(10);
  });
});
