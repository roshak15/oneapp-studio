import { useMemo, useReducer, type ReactNode } from 'react';
import { materialReducer, type MaterialState } from './materialReducer';
import {
  DeckContext,
  StudyDocumentContext,
  MaterialActionsContext,
  type MaterialActions,
} from './materialContext';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { createId } from '../utils/ids';

interface MaterialProviderProps {
  children: ReactNode;
  initialState?: MaterialState;
}

const emptyMaterialFallback: MaterialState = {
  deck: {
    title: 'Nová lekce',
    subject: 'Informační technologie',
    author: 'Učitel',
    slides: [
      {
        id: 'blank-slide-1',
        title: 'Úvodní snímek',
        type: 'theory',
        content: {
          bullet_points: ['Zvolte lekci v Knihovně nebo naimportujte Markdown.'],
        },
      },
    ],
  },
  document: {
    id: 'blank-doc-1',
    title: 'Nová lekce',
    subject: 'Informační technologie',
    author: 'Učitel',
    school: 'VOŠ a SPŠE Františka Křižíka',
    date: '',
    tags: [],
    summary: '',
    learning_objectives: [],
    sections: [
      {
        id: createId('sec'),
        title: 'Úvod',
        level: 2,
        content: '',
      },
    ],
    review_questions: [],
    quiz_bank: [],
  },
};

export function MaterialProvider({ children, initialState }: MaterialProviderProps) {
  const [localState, dispatch] = useReducer(
    materialReducer,
    initialState ?? emptyMaterialFallback
  );

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const storeDeck = useWorkspaceStore((s) => s.legacyDeck);
  const storeDocument = useWorkspaceStore((s) => s.legacyDocument);

  const useWorkspaceBridge =
    initialState === undefined &&
    activeWorkspaceId !== null &&
    storeDeck !== null &&
    storeDocument !== null;

  const activeDeck = useWorkspaceBridge ? storeDeck : localState.deck;
  const activeDocument = useWorkspaceBridge ? storeDocument : localState.document;

  const actions = useMemo<MaterialActions>(() => {
    if (useWorkspaceBridge) {
      return {
        updateDeck: (update) =>
          useWorkspaceStore.getState().updateDeck(update, { coalesceKey: 'deck-edit' }),
        updateDocument: (update) =>
          useWorkspaceStore.getState().updateDocument(update, { coalesceKey: 'doc-edit' }),
        replaceMaterial: (material) => useWorkspaceStore.getState().replaceMaterial(material),
      };
    }
    return {
      updateDeck: (update) => dispatch({ type: 'deck/update', update }),
      updateDocument: (update) => dispatch({ type: 'document/update', update }),
      replaceMaterial: (material) => dispatch({ type: 'material/replace', material }),
    };
  }, [useWorkspaceBridge]);

  return (
    <MaterialActionsContext.Provider value={actions}>
      <DeckContext.Provider value={activeDeck}>
        <StudyDocumentContext.Provider value={activeDocument}>
          {children}
        </StudyDocumentContext.Provider>
      </DeckContext.Provider>
    </MaterialActionsContext.Provider>
  );
}
