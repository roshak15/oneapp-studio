import { useMemo, useReducer, type ReactNode } from 'react';
import { SAMPLE_DECKS } from '../../services/storage/sampleDecks';
import { SAMPLE_DOCUMENTS } from '../../services/storage/sampleDocuments';
import { materialReducer, type MaterialState } from './materialReducer';
import {
  DeckContext, StudyDocumentContext, MaterialActionsContext, type MaterialActions,
} from './materialContext';

interface MaterialProviderProps {
  children: ReactNode;
  initialState?: MaterialState;
}

const initialMaterial: MaterialState = {
  deck: SAMPLE_DECKS.os_processes,
  document: SAMPLE_DOCUMENTS.os_processes,
};

export function MaterialProvider({ children, initialState = initialMaterial }: MaterialProviderProps) {
  const [state, dispatch] = useReducer(materialReducer, initialState);
  const actions = useMemo<MaterialActions>(() => ({
    updateDeck: (update) => dispatch({ type: 'deck/update', update }),
    updateDocument: (update) => dispatch({ type: 'document/update', update }),
    replaceMaterial: (material) => dispatch({ type: 'material/replace', material }),
  }), []);

  return (
    <MaterialActionsContext.Provider value={actions}>
      <DeckContext.Provider value={state.deck}>
        <StudyDocumentContext.Provider value={state.document}>
          {children}
        </StudyDocumentContext.Provider>
      </DeckContext.Provider>
    </MaterialActionsContext.Provider>
  );
}
