import { lazy, memo, type ComponentProps } from 'react';
import { fireConfetti } from '../utils/confetti';
import { SlideEditor } from './SlideEditor';
import { PresentationViewer } from './PresentationViewer';
import { DocumentEditor } from './DocumentEditor';
import { DocumentViewer } from './DocumentViewer';
import { TestEditor } from './TestEditor';
import { TestViewer } from './TestViewer';
import { ExportScreen } from './ExportScreen';
import { Header } from './Header';
import { useDeck, useStudyDocument, useMaterialActions } from '../state/materialContext';
import { deckToStudyDocument } from '../utils/documentConverter';

const ExportModal = lazy(() =>
  import('./ExportModal').then((module) => ({ default: module.ExportModal }))
);

const panelClass = 'xl:col-span-6 h-[calc(100vh-180px)] min-h-[600px]';

/** Adaptéry drží napojení na stav mimo znovupoužitelné editory a viewery. */
export const MaterialSlideEditor = memo(function MaterialSlideEditor(
  props: Omit<ComponentProps<typeof SlideEditor>, 'deck' | 'onUpdateDeck'>
) {
  const deck = useDeck();
  const { updateDeck } = useMaterialActions();
  return <div className="xl:col-span-6 h-auto md:h-[calc(100vh-180px)] min-h-[600px]"><SlideEditor {...props} deck={deck} onUpdateDeck={updateDeck} /></div>;
});

export const MaterialPresentationViewer = memo(function MaterialPresentationViewer(
  props: Omit<ComponentProps<typeof PresentationViewer>, 'deck'>
) {
  const deck = useDeck();
  return <div className={panelClass}><PresentationViewer {...props} deck={deck} /></div>;
});

export const MaterialDocumentEditor = memo(function MaterialDocumentEditor() {
  const deck = useDeck();
  const document = useStudyDocument();
  const { updateDocument } = useMaterialActions();
  const syncFromDeck = () => {
    if (document.sections && document.sections.length > 0) {
      const ok = window.confirm(
        'Opravdu chcete přepsat stávající kapitoly výpisků obsahem ze snímků? Vaše banka úloh a testové otázky zůstanou zachovány.'
      );
      if (!ok) return;
    }
    updateDocument(deckToStudyDocument(deck, document));
    fireConfetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
  };
  return <div className={panelClass}><DocumentEditor document={document} onUpdateDocument={updateDocument} onSyncFromDeck={syncFromDeck} /></div>;
});

export const MaterialDocumentViewer = memo(function MaterialDocumentViewer() {
  const document = useStudyDocument();
  return <div className={panelClass}><DocumentViewer document={document} /></div>;
});

export const MaterialTestEditor = memo(function MaterialTestEditor() {
  const deck = useDeck();
  const document = useStudyDocument();
  const { updateDocument } = useMaterialActions();
  return <div className={panelClass}><TestEditor deck={deck} document={document} onUpdateDocument={updateDocument} /></div>;
});

export const MaterialTestViewer = memo(function MaterialTestViewer() {
  const document = useStudyDocument();
  return <div className={panelClass}><TestViewer document={document} /></div>;
});

export const MaterialHeader = memo(function MaterialHeader(
  props: Omit<ComponentProps<typeof Header>, 'deck' | 'document'>
) {
  const deck = useDeck();
  const document = useStudyDocument();
  return <Header {...props} deck={deck} document={document} />;
});

export const MaterialExportScreen = memo(function MaterialExportScreen(
  props: Omit<ComponentProps<typeof ExportScreen>, 'deck' | 'document'>
) {
  const deck = useDeck();
  const document = useStudyDocument();
  return <ExportScreen {...props} deck={deck} document={document} />;
});

export const MaterialExportModal = memo(function MaterialExportModal(
  props: Omit<ComponentProps<typeof ExportModal>, 'deck' | 'document'>
) {
  const deck = useDeck();
  const document = useStudyDocument();
  return <ExportModal {...props} deck={deck} document={document} />;
});
