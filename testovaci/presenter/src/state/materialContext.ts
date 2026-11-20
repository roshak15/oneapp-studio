import { createContext, useContext } from 'react';
import type { LectureDeck } from '../types/presentation';
import type { StudyDocument } from '../types/document';
import type { MaterialState, StateUpdate } from './materialReducer';

export interface MaterialActions {
  updateDeck: (update: StateUpdate<LectureDeck>) => void;
  updateDocument: (update: StateUpdate<StudyDocument>) => void;
  replaceMaterial: (material: MaterialState) => void;
}

// Oddělené odběry: změna výpisků neinvaliduje odběratele prezentace ani akcí.
export const DeckContext = createContext<LectureDeck | null>(null);
export const StudyDocumentContext = createContext<StudyDocument | null>(null);
export const MaterialActionsContext = createContext<MaterialActions | null>(null);

export function useDeck(): LectureDeck {
  const value = useContext(DeckContext);
  if (!value) throw new Error('useDeck vyžaduje MaterialProvider.');
  return value;
}

export function useStudyDocument(): StudyDocument {
  const value = useContext(StudyDocumentContext);
  if (!value) throw new Error('useStudyDocument vyžaduje MaterialProvider.');
  return value;
}

export function useMaterialActions(): MaterialActions {
  const value = useContext(MaterialActionsContext);
  if (!value) throw new Error('useMaterialActions vyžaduje MaterialProvider.');
  return value;
}
