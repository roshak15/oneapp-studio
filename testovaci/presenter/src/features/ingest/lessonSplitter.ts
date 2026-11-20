/**
 * Dělič vícedílných lekcí (`3 × 45 minut`) na samostatné `PresentationDeck[]`
 * při zachování jediného sdíleného `LessonDocument` a `SourceMaterial`.
 */

import type {
  ContentBlock,
  DocumentSection,
  LessonDocument,
  PresentationDeck,
  Slide,
} from '../../core/types/content';
import type { ProjectWorkspace, WorkspaceBundle } from '../../core/types/workspace';
import { createId } from '../../core/utils/ids';
import { createSyncMetadata } from '../../core/types/legacy';
import { detectSubjectTheme } from '../../shared/theme/subjectTheme';
import type { AstImportPackage } from './markdownAstParser';

export interface LessonPartDescriptor {
  partIndex: number;
  title: string;
  practicalTask?: string;
  deliverable?: string;
  keywords: string[];
}

export interface LessonSplitPlan {
  lessonCount: number;
  totalMinutes: number;
  durationPerLesson: number;
  overviewSectionId?: string;
  parts: LessonPartDescriptor[];
}

function fold(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function extractTokens(text: string): string[] {
  const folded = fold(text);
  return folded
    .split(/[^a-z0-9_./-]+/)
    .map((t) => t.replace(/^[./-]+|[./-]+$/g, ''))
    .filter((t) => t.length >= 2);
}

function collectSectionText(sec: DocumentSection): string {
  const parts: string[] = [sec.title];
  for (const blk of sec.blocks) {
    if (blk.kind === 'markdown_prose') parts.push(blk.markdown);
    else if (blk.kind === 'bullets') parts.push(blk.items.join(' '));
    else if (blk.kind === 'code') parts.push(`${blk.filename || ''} ${blk.snippet}`);
    else if (blk.kind === 'terminal') parts.push(`${blk.command} ${blk.output}`);
    else if (blk.kind === 'table') {
      parts.push(blk.headers.join(' '));
      parts.push(blk.rows.map((r) => r.join(' ')).join(' '));
    } else if (blk.kind === 'callout') {
      parts.push(`${blk.title} ${blk.markdown}`);
    }
  }
  for (const child of sec.children) {
    parts.push(collectSectionText(child));
  }
  return parts.join(' ');
}

function findOverviewTableInSection(
  sec: DocumentSection
): Extract<ContentBlock, { kind: 'table' }> | null {
  for (const blk of sec.blocks) {
    if (
      blk.kind === 'table' &&
      blk.headers.length >= 2 &&
      /^(hodina|lekce|cast|blok)\b/i.test(fold(blk.headers[0] || '')) &&
      blk.rows.length >= 2
    ) {
      return blk;
    }
  }
  return null;
}

export function detectLessonSplitPlan(pkg: AstImportPackage): LessonSplitPlan | null {
  let overviewSectionId: string | undefined;
  let overviewTable: Extract<ContentBlock, { kind: 'table' }> | null = null;

  for (const sec of pkg.document.sections) {
    const tbl = findOverviewTableInSection(sec);
    if (tbl) {
      overviewSectionId = sec.id;
      overviewTable = tbl;
      break;
    }
  }

  const scopeCount = pkg.sourceMaterial.detectedScope?.lessonCount;
  const lessonCount =
    scopeCount && scopeCount >= 2
      ? scopeCount
      : overviewTable && overviewTable.rows.length >= 2
        ? overviewTable.rows.length
        : 0;

  if (lessonCount < 2) {
    return null;
  }

  const totalMinutes =
    pkg.sourceMaterial.detectedScope?.totalMinutes || lessonCount * 45;
  const durationPerLesson = Math.max(15, Math.round(totalMinutes / lessonCount));

  const parts: LessonPartDescriptor[] = [];
  if (overviewTable && overviewTable.rows.length >= lessonCount) {
    for (let i = 0; i < lessonCount; i++) {
      const row = overviewTable.rows[i] || [];
      const rawLabel = (row[0] || `Hodina ${i + 1}`).trim();
      const cleanTitle = rawLabel.replace(/^\d+[.)]\s*/, '').trim() || `Hodina ${i + 1}`;
      const practicalTask = (row[1] || '').trim() || undefined;
      const deliverable = (row[2] || '').trim() || undefined;
      const keywords = Array.from(
        new Set(extractTokens(`${cleanTitle} ${practicalTask || ''} ${deliverable || ''}`))
      );
      parts.push({
        partIndex: i + 1,
        title: cleanTitle,
        practicalTask,
        deliverable,
        keywords,
      });
    }
  } else {
    for (let i = 0; i < lessonCount; i++) {
      parts.push({
        partIndex: i + 1,
        title: `Část ${i + 1}`,
        keywords: [],
      });
    }
  }

  return {
    lessonCount,
    totalMinutes,
    durationPerLesson,
    overviewSectionId,
    parts,
  };
}

function collectSectionIds(sec: DocumentSection, out: Set<string>): void {
  out.add(sec.id);
  for (const child of sec.children) {
    collectSectionIds(child, out);
  }
}

function assignLessonPartRecursive(sec: DocumentSection, partIndex: number): DocumentSection {
  return {
    ...sec,
    lessonPartIndex: partIndex,
    children: sec.children.map((c) => assignLessonPartRecursive(c, partIndex)),
  };
}

function scoreSectionForPart(secText: string, part: LessonPartDescriptor): number {
  if (part.keywords.length === 0) return 0;
  const tokens = new Set(extractTokens(secText));
  const foldedText = fold(secText);
  let score = 0;
  for (const kw of part.keywords) {
    if (tokens.has(kw)) {
      score += kw.length >= 4 ? 3 : 2;
    } else if (kw.length >= 4 && foldedText.includes(kw)) {
      score += 1;
    }
  }
  return score;
}

/**
 * Rozdělí `AstImportPackage` do `N` navazujících `PresentationDeck` podle `LessonSplitPlan`
 * (nebo vrátí 1-deckový `WorkspaceBundle`, pokud lekce není dělitelná).
 */
export function splitMarkdownPackageIntoDecks(
  pkg: AstImportPackage,
  planInput?: LessonSplitPlan | null,
  options?: { enableSplit?: boolean; authors?: string[] }
): WorkspaceBundle {
  const plan = planInput === undefined ? detectLessonSplitPlan(pkg) : planInput;
  const shouldSplit =
    (options?.enableSplit ?? true) &&
    plan !== null &&
    plan.lessonCount >= 2 &&
    pkg.document.sections.length >= plan.lessonCount;

  const projectId = pkg.projectId;
  const subjectTheme = detectSubjectTheme(pkg.subject);
  const authors = options?.authors?.length ? options.authors : [pkg.author];

  if (!shouldSplit || !plan) {
    const workspaceBase = {
      id: projectId,
      title: pkg.title,
      subjectTheme,
      authors,
      tags: [pkg.subject],
      curriculumRefs: [],
      sourceIds: [pkg.sourceMaterial.id],
      documentIds: [pkg.document.id],
      deckIds: [pkg.deck.id],
      quizBankId: pkg.quizBank.id,
      cmdLabAssignments: [],
    };
    const workspace: ProjectWorkspace = {
      ...workspaceBase,
      sync: createSyncMetadata(workspaceBase),
    };
    return {
      workspace,
      sourceMaterial: pkg.sourceMaterial,
      document: pkg.document,
      decks: [pkg.deck],
      quizBank: pkg.quizBank,
    };
  }

  const N = plan.lessonCount;
  const allSections = pkg.document.sections;
  const overviewSec = plan.overviewSectionId
    ? allSections.find((s) => s.id === plan.overviewSectionId)
    : undefined;
  const coreSections = overviewSec
    ? allSections.filter((s) => s.id !== overviewSec.id)
    : allSections;

  // Monotonic DP partition of `coreSections` (length M >= N? if M < N fallback to allSections)
  const partitionTargets = coreSections.length >= N ? coreSections : allSections;
  const M = partitionTargets.length;

  // Score matrix: cost[secIdx][partIdx]
  const scores: number[][] = partitionTargets.map((sec) => {
    const text = collectSectionText(sec);
    return plan.parts.map((part) => scoreSectionForPart(text, part));
  });

  // Prefix sums for O(1) bucket score
  const prefix: number[][] = Array.from({ length: N }, () => Array(M + 1).fill(0));
  for (let k = 0; k < N; k++) {
    for (let i = 0; i < M; i++) {
      prefix[k][i + 1] = prefix[k][i] + scores[i][k];
    }
  }

  // dp[k][j] = max score assigning first j sections (0..j-1) into k+1 buckets (0..k)
  const NEG_INF = -1e9;
  const dp: number[][] = Array.from({ length: N }, () => Array(M + 1).fill(NEG_INF));
  const parent: number[][] = Array.from({ length: N }, () => Array(M + 1).fill(0));

  for (let j = 1; j <= M - (N - 1); j++) {
    dp[0][j] = prefix[0][j];
  }

  for (let k = 1; k < N; k++) {
    const minJ = k + 1;
    const maxJ = M - (N - 1 - k);
    for (let j = minJ; j <= maxJ; j++) {
      for (let prev = k; prev < j; prev++) {
        const candidate = dp[k - 1][prev] + (prefix[k][j] - prefix[k][prev]);
        // Slight balance tie-breaker towards even bucket sizes
        const idealEnd = Math.round(((k + 1) * M) / N);
        const tieBias = -Math.abs(j - idealEnd) * 0.01;
        if (candidate + tieBias > dp[k][j]) {
          dp[k][j] = candidate + tieBias;
          parent[k][j] = prev;
        }
      }
    }
  }

  // Reconstruct boundaries [start, end)
  const ranges: Array<[number, number]> = Array(N);
  let end = M;
  for (let k = N - 1; k >= 0; k--) {
    const start = k === 0 ? 0 : parent[k][end];
    ranges[k] = [start, end];
    end = start;
  }

  // Map each section ID (including children) to its partIndex 1..N
  const sectionToPart = new Map<string, number>();
  for (let k = 0; k < N; k++) {
    const [start, stop] = ranges[k];
    for (let i = start; i < stop; i++) {
      const ids = new Set<string>();
      collectSectionIds(partitionTargets[i], ids);
      ids.forEach((id) => sectionToPart.set(id, k + 1));
    }
  }
  if (overviewSec && partitionTargets === coreSections) {
    const ids = new Set<string>();
    collectSectionIds(overviewSec, ids);
    ids.forEach((id) => sectionToPart.set(id, N));
  }

  const updatedSections = pkg.document.sections.map((sec) => {
    const partIndex = sectionToPart.get(sec.id) || N;
    return assignLessonPartRecursive(sec, partIndex);
  });

  const updatedDocPayload = {
    id: pkg.document.id,
    projectId,
    sourceId: pkg.document.sourceId,
    title: pkg.document.title,
    subtitle: pkg.document.subtitle,
    summary: pkg.document.summary,
    learningObjectives: pkg.document.learningObjectives,
    sections: updatedSections,
    reviewQuestions: pkg.document.reviewQuestions ?? pkg.legacyReviewQuestions,
    ...(pkg.document.school ? { school: pkg.document.school } : {}),
    ...(pkg.document.maturitaTopic !== undefined
      ? { maturitaTopic: pkg.document.maturitaTopic }
      : {}),
    citationIds: pkg.document.citationIds,
  };
  const sharedDocument: LessonDocument = {
    ...updatedDocPayload,
    sync: createSyncMetadata(updatedDocPayload),
  };

  // Group slides by their sourceSectionId's assigned partIndex
  const slidesByPart = new Map<number, Slide[]>();
  for (let k = 1; k <= N; k++) slidesByPart.set(k, []);
  for (const slide of pkg.deck.slides) {
    const partIdx = (slide.sourceSectionId && sectionToPart.get(slide.sourceSectionId)) || N;
    slidesByPart.get(partIdx)!.push(slide);
  }

  const decks: PresentationDeck[] = plan.parts.map((part) => {
    const partSlides = (slidesByPart.get(part.partIndex) || []).map((s, idx) => ({
      ...s,
      id: `deck-${part.partIndex}-slide-${idx + 1}`,
      order: idx,
    }));
    const deckTitle = `${pkg.title} (${part.partIndex}/${N}): ${part.title}`;
    const deckPayload = {
      id: createId(`deck-part-${part.partIndex}`),
      projectId,
      sourceId: pkg.sourceMaterial.id,
      title: deckTitle,
      lessonPartIndex: part.partIndex,
      lessonPartTotal: N,
      durationMinutes: plan.durationPerLesson,
      template: pkg.deck.template,
      slides: partSlides,
    };
    return {
      ...deckPayload,
      sync: createSyncMetadata(deckPayload),
    };
  });

  const workspaceBase = {
    id: projectId,
    title: pkg.title,
    subjectTheme,
    authors,
    tags: [pkg.subject],
    curriculumRefs: [],
    sourceIds: [pkg.sourceMaterial.id],
    documentIds: [sharedDocument.id],
    deckIds: decks.map((d) => d.id),
    quizBankId: pkg.quizBank.id,
    cmdLabAssignments: [],
  };

  const workspace: ProjectWorkspace = {
    ...workspaceBase,
    sync: createSyncMetadata(workspaceBase),
  };

  return {
    workspace,
    sourceMaterial: pkg.sourceMaterial,
    document: sharedDocument,
    decks,
    quizBank: pkg.quizBank,
  };
}
