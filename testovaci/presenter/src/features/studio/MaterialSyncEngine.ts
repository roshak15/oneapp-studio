import type { LectureDeck } from '../../core/types/presentation';
import type { DocumentSection, StudyDocument } from '../../core/types/document';
import { deckToStudyDocument } from './documentConverter';

export interface SectionSyncItem {
  key: string;
  sectionId: string;
  title: string;
  kind: 'added' | 'unchanged' | 'updated' | 'conflict' | 'preserved_orphan';
  incomingSection?: DocumentSection;
  existingSection?: DocumentSection;
  defaultAction: 'apply' | 'keep_existing';
}

export interface MaterialSyncDiff {
  items: SectionSyncItem[];
  addedCount: number;
  updatedCount: number;
  conflictCount: number;
  preservedOrphanCount: number;
  incomingDocument: StudyDocument;
}

/**
 * Deterministic 32-bit FNV-1a hash usable synchronously in both Node and Browser.
 */
export function computeContentHashSync(value: unknown): string {
  const str = JSON.stringify(value) ?? '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function sectionPayloadForHash(sec: DocumentSection) {
  return {
    title: sec.title,
    level: sec.level ?? 2,
    content: sec.content ?? '',
    bullet_points: sec.bullet_points ?? [],
    blocks: sec.blocks ?? [],
    table: sec.table ?? null,
    code: sec.code ?? null,
    terminal: sec.terminal ?? null,
    callout: sec.callout ?? null,
    mermaid_diagram: sec.mermaid_diagram ?? null,
  };
}

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function computeSectionSyncDiff(
  deck: LectureDeck,
  currentDoc: StudyDocument
): MaterialSyncDiff {
  const generatedDoc = deckToStudyDocument(deck, currentDoc);
  const existingSections = Array.isArray(currentDoc.sections) ? currentDoc.sections : [];

  const matchedExistingIndices = new Set<number>();
  const usedSectionIds = new Set<string>();
  const items: SectionSyncItem[] = [];

  const allocateUniqueSectionId = (candidateId: string): string => {
    const isUnmatchedExistingId = (id: string) =>
      existingSections.some((s, idx) => !matchedExistingIndices.has(idx) && s.id === id);

    if (!usedSectionIds.has(candidateId) && !isUnmatchedExistingId(candidateId)) {
      usedSectionIds.add(candidateId);
      return candidateId;
    }
    let suffix = 2;
    while (
      usedSectionIds.has(`${candidateId}-${suffix}`) ||
      isUnmatchedExistingId(`${candidateId}-${suffix}`)
    ) {
      suffix += 1;
    }
    const uniqueId = `${candidateId}-${suffix}`;
    usedSectionIds.add(uniqueId);
    return uniqueId;
  };

  for (let i = 0; i < generatedDoc.sections.length; i += 1) {
    const incomingBase = generatedDoc.sections[i];
    const deckSlide = deck.slides[i];
    const baseSectionId = deckSlide?.sourceSectionId || incomingBase.id;
    const incomingHash = computeContentHashSync(sectionPayloadForHash(incomingBase));

    let existingIdx = existingSections.findIndex(
      (s, idx) => !matchedExistingIndices.has(idx) && s.id === baseSectionId
    );
    if (existingIdx < 0) {
      const targetTitle = normalizeTitleKey(incomingBase.title);
      existingIdx = existingSections.findIndex(
        (s, idx) => !matchedExistingIndices.has(idx) && normalizeTitleKey(s.title) === targetTitle
      );
    }

    if (existingIdx < 0) {
      const uniqueId = allocateUniqueSectionId(baseSectionId);
      const incoming: DocumentSection = {
        ...incomingBase,
        id: uniqueId,
        sourceHash: incomingHash,
      };
      items.push({
        key: `add-${incoming.id}-${i}`,
        sectionId: incoming.id,
        title: incoming.title,
        kind: 'added',
        incomingSection: incoming,
        defaultAction: 'apply',
      });
      continue;
    }

    matchedExistingIndices.add(existingIdx);
    const existing = existingSections[existingIdx];
    const resolvedId = usedSectionIds.has(existing.id)
      ? allocateUniqueSectionId(existing.id)
      : (usedSectionIds.add(existing.id), existing.id);
    const incoming: DocumentSection = {
      ...incomingBase,
      id: resolvedId,
      sourceHash: incomingHash,
    };
    const currentHash = computeContentHashSync(sectionPayloadForHash(existing));
    const isRichAstSection =
      Array.isArray(existing.blocks) && existing.blocks.length > 0 && !existing.sourceHash;

    if (currentHash === incomingHash) {
      items.push({
        key: `same-${resolvedId}-${i}`,
        sectionId: resolvedId,
        title: existing.title,
        kind: 'unchanged',
        incomingSection: incoming,
        existingSection: existing,
        defaultAction: 'keep_existing',
      });
    } else if (!isRichAstSection && (!existing.sourceHash || existing.sourceHash === currentHash)) {
      // Teacher has not manually diverged from last generated hash (or legacy section)
      items.push({
        key: `upd-${resolvedId}-${i}`,
        sectionId: resolvedId,
        title: existing.title,
        kind: 'updated',
        incomingSection: incoming,
        existingSection: existing,
        defaultAction: 'apply',
      });
    } else {
      // Teacher manually edited or AST blocks[] section without sourceHash -> preserve existing by default!
      items.push({
        key: `conf-${resolvedId}-${i}`,
        sectionId: resolvedId,
        title: existing.title,
        kind: 'conflict',
        incomingSection: incoming,
        existingSection: existing,
        defaultAction: 'keep_existing',
      });
    }
  }

  // Preserve manual sections that have no counterpart in the deck
  for (let idx = 0; idx < existingSections.length; idx += 1) {
    if (matchedExistingIndices.has(idx)) continue;
    const orphan = existingSections[idx];
    items.push({
      key: `orphan-${orphan.id}-${idx}`,
      sectionId: orphan.id,
      title: orphan.title,
      kind: 'preserved_orphan',
      existingSection: orphan,
      defaultAction: 'keep_existing',
    });
  }

  return {
    items,
    addedCount: items.filter((it) => it.kind === 'added').length,
    updatedCount: items.filter((it) => it.kind === 'updated').length,
    conflictCount: items.filter((it) => it.kind === 'conflict').length,
    preservedOrphanCount: items.filter((it) => it.kind === 'preserved_orphan').length,
    incomingDocument: generatedDoc,
  };
}

export function applySectionSyncDiff(
  currentDoc: StudyDocument,
  diff: MaterialSyncDiff,
  choices?: Record<string, 'apply' | 'keep_existing'>
): StudyDocument {
  const nextSections: DocumentSection[] = [];

  for (const item of diff.items) {
    const choice = choices?.[item.key] ?? item.defaultAction;
    if (item.kind === 'preserved_orphan') {
      if (item.existingSection) nextSections.push(item.existingSection);
      continue;
    }

    if (choice === 'apply' && item.incomingSection) {
      nextSections.push({
        ...item.incomingSection,
        sourceHash: computeContentHashSync(sectionPayloadForHash(item.incomingSection)),
      });
    } else if (item.existingSection) {
      nextSections.push(item.existingSection);
    }
  }

  return {
    ...currentDoc,
    title: currentDoc.title || diff.incomingDocument.title,
    subtitle: currentDoc.subtitle || diff.incomingDocument.subtitle,
    sections: nextSections,
    // Explicitly preserve quiz_bank, review_questions, quiz_settings, citations
    quiz_bank: currentDoc.quiz_bank,
    review_questions: currentDoc.review_questions,
    quiz_settings: currentDoc.quiz_settings,
    citations: currentDoc.citations,
  };
}
