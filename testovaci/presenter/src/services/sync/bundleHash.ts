import type { WorkspaceBundle } from '../../core/types/workspace';
import { computeContentHashSync } from '../../core/utils/hash';

function stripSyncField<T extends object>(
  obj: T | undefined
): Omit<T, 'sync' | 'projectId'> | undefined {
  if (!obj) return undefined;
  const copy = { ...(obj as Record<string, unknown>) };
  delete copy.sync;
  delete copy.projectId;
  return copy as Omit<T, 'sync' | 'projectId'>;
}

/**
 * Deterministický SHA-256 hash kanonického obsahu celého WorkspaceBundle.
 * Ignoruje `sync` obálku a `legacySnapshot`, takže je identický napříč zařízeními.
 */
export function computeBundleContentHash(bundle: WorkspaceBundle): string {
  const normalizedDecks = [...(bundle.decks || [])]
    .sort((a, b) => a.lessonPartIndex - b.lessonPartIndex || a.id.localeCompare(b.id))
    .map((deck) => stripSyncField(deck));

  const projection = {
    title: bundle.workspace.title,
    subjectTheme: bundle.workspace.subjectTheme,
    authors: [...(bundle.workspace.authors || [])],
    tags: [...(bundle.workspace.tags || [])],
    curriculumRefs: [...(bundle.workspace.curriculumRefs || [])],
    cmdLabAssignments: [...(bundle.workspace.cmdLabAssignments || [])],
    publishedTargets: bundle.workspace.publishedTargets ?? null,
    sourceMaterial: stripSyncField(bundle.sourceMaterial) ?? null,
    document: stripSyncField(bundle.document),
    decks: normalizedDecks,
    quizBank: stripSyncField(bundle.quizBank) ?? null,
  };

  return computeContentHashSync(projection);
}
