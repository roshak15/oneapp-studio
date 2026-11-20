import { Suspense, lazy, memo, useState, type ComponentProps } from 'react';
import { fireConfetti } from '../../shared/ui/confetti';
import { SlideEditor } from './SlideEditor';
import { PresentationViewer } from '../presenter/PresentationViewer';
import { Header } from '../../app/Header';
import { useDeck, useStudyDocument, useMaterialActions } from '../../core/state/materialContext';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import {
  applySectionSyncDiff,
  computeSectionSyncDiff,
  type MaterialSyncDiff,
} from './MaterialSyncEngine';
import { SyncDiffModal } from './SyncDiffModal';
import type { DocumentEditor as DocumentEditorType } from './DocumentEditor';
import type { ExportScreen as ExportScreenType } from '../publish/ExportScreen';
import type { ExportModal as ExportModalType } from '../publish/ExportModal';

const DocumentEditor = lazy(() =>
  import('./DocumentEditor').then((module) => ({ default: module.DocumentEditor }))
);
const DocumentViewer = lazy(() =>
  import('../presenter/DocumentViewer').then((module) => ({ default: module.DocumentViewer }))
);
const TestEditor = lazy(() =>
  import('./TestEditor').then((module) => ({ default: module.TestEditor }))
);
const TestViewer = lazy(() =>
  import('../quiz/TestViewer').then((module) => ({ default: module.TestViewer }))
);
const ExportScreen = lazy(() =>
  import('../publish/ExportScreen').then((module) => ({ default: module.ExportScreen }))
);
const ExportModal = lazy(() =>
  import('../publish/ExportModal').then((module) => ({ default: module.ExportModal }))
);

const panelClass = 'xl:col-span-6 h-auto xl:h-[calc(100vh-180px)] xl:min-h-[540px] min-w-0';

function PanelLoader() {
  return (
    <div className="h-full min-h-[300px] flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
      <div className="animate-pulse">Načítání modulu...</div>
    </div>
  );
}

/** Adaptéry drží napojení na stav mimo znovupoužitelné editory a viewery. */
export const MaterialSlideEditor = memo(function MaterialSlideEditor(
  props: Omit<ComponentProps<typeof SlideEditor>, 'deck' | 'onUpdateDeck'>
) {
  const deck = useDeck();
  const { updateDeck } = useMaterialActions();
  const decks = useWorkspaceStore((s) => s.decks);
  const activeDeckId = useWorkspaceStore((s) => s.activeDeckId);
  const selectActiveDeck = useWorkspaceStore((s) => s.selectActiveDeck);
  return (
    <div className={panelClass}>
      <SlideEditor
        {...props}
        deck={deck}
        decks={decks}
        activeDeckId={activeDeckId}
        onSelectDeck={(deckId) => {
          selectActiveDeck(deckId);
          props.onSelectSlide(0);
        }}
        onUpdateDeck={updateDeck}
      />
    </div>
  );
});

export const MaterialPresentationViewer = memo(function MaterialPresentationViewer(
  props: Omit<ComponentProps<typeof PresentationViewer>, 'deck'>
) {
  const deck = useDeck();
  return (
    <div className={panelClass}>
      <PresentationViewer {...props} deck={deck} />
    </div>
  );
});

export const MaterialDocumentEditor = memo(function MaterialDocumentEditor() {
  const deck = useDeck();
  const document = useStudyDocument();
  const { updateDocument } = useMaterialActions();
  const [pendingSyncDiff, setPendingSyncDiff] = useState<MaterialSyncDiff | null>(null);

  const syncFromDeck = () => {
    if (document.sections && document.sections.length > 0) {
      setPendingSyncDiff(computeSectionSyncDiff(deck, document));
      return;
    }
    void import('./documentConverter').then(({ deckToStudyDocument }) => {
      updateDocument(deckToStudyDocument(deck, document));
      fireConfetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    });
  };
  const Editor = DocumentEditor as typeof DocumentEditorType;
  return (
    <div className={panelClass}>
      <Suspense fallback={<PanelLoader />}>
        <Editor document={document} onUpdateDocument={updateDocument} onSyncFromDeck={syncFromDeck} />
      </Suspense>
      {pendingSyncDiff && (
        <SyncDiffModal
          diff={pendingSyncDiff}
          onCancel={() => setPendingSyncDiff(null)}
          onConfirm={(choices) => {
            updateDocument(applySectionSyncDiff(document, pendingSyncDiff, choices));
            setPendingSyncDiff(null);
            fireConfetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
          }}
        />
      )}
    </div>
  );
});

export const MaterialDocumentViewer = memo(function MaterialDocumentViewer() {
  const document = useStudyDocument();
  return (
    <div className={panelClass}>
      <Suspense fallback={<PanelLoader />}>
        <DocumentViewer document={document} />
      </Suspense>
    </div>
  );
});

export const MaterialTestEditor = memo(function MaterialTestEditor() {
  const deck = useDeck();
  const document = useStudyDocument();
  const { updateDocument } = useMaterialActions();
  return (
    <div className={panelClass}>
      <Suspense fallback={<PanelLoader />}>
        <TestEditor deck={deck} document={document} onUpdateDocument={updateDocument} />
      </Suspense>
    </div>
  );
});

export const MaterialTestViewer = memo(function MaterialTestViewer() {
  const document = useStudyDocument();
  return (
    <div className={panelClass}>
      <Suspense fallback={<PanelLoader />}>
        <TestViewer document={document} />
      </Suspense>
    </div>
  );
});

export const MaterialHeader = memo(function MaterialHeader(
  props: Omit<ComponentProps<typeof Header>, 'deck' | 'document'>
) {
  const deck = useDeck();
  const document = useStudyDocument();
  return <Header {...props} deck={deck} document={document} />;
});

export const MaterialExportScreen = memo(function MaterialExportScreen(
  props: Omit<ComponentProps<typeof ExportScreenType>, 'deck' | 'document'>
) {
  const deck = useDeck();
  const document = useStudyDocument();
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-[var(--text-secondary)] animate-pulse">
          Načítání exportního centra...
        </div>
      }
    >
      <ExportScreen {...props} deck={deck} document={document} />
    </Suspense>
  );
});

export const MaterialExportModal = memo(function MaterialExportModal(
  props: Omit<ComponentProps<typeof ExportModalType>, 'deck' | 'document'>
) {
  const deck = useDeck();
  const document = useStudyDocument();
  return <ExportModal {...props} deck={deck} document={document} />;
});
