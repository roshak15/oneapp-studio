import type { LectureDeck } from '../types/presentation';
import type { StudyDocument } from '../types/document';

export interface MaterialState {
  deck: LectureDeck;
  document: StudyDocument;
}

/** Stejný kontrakt jako useState, včetně aktualizace podle posledního stavu. */
export type StateUpdate<T> = T | ((previous: T) => T);

export type MaterialAction =
  | { type: 'deck/update'; update: StateUpdate<LectureDeck> }
  | { type: 'document/update'; update: StateUpdate<StudyDocument> }
  | { type: 'material/replace'; material: MaterialState };

function resolveUpdate<T>(update: StateUpdate<T>, previous: T): T {
  return typeof update === 'function'
    ? (update as (previous: T) => T)(previous)
    : update;
}

/** Čistý reducer: bez normalizace, generování ID, časovačů nebo DOM efektů. */
export function materialReducer(state: MaterialState, action: MaterialAction): MaterialState {
  switch (action.type) {
    case 'deck/update': {
      const deck = resolveUpdate(action.update, state.deck);
      return deck === state.deck ? state : { ...state, deck };
    }
    case 'document/update': {
      const document = resolveUpdate(action.update, state.document);
      return document === state.document ? state : { ...state, document };
    }
    case 'material/replace':
      return state.deck === action.material.deck && state.document === action.material.document
        ? state
        : action.material;
  }
}
