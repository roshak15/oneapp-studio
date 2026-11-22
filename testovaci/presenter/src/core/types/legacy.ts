import type {
  DocumentSection as LegacyDocumentSection,
  DocumentSource,
  QuizQuestion as LegacyQuizQuestion,
  StudyDocument,
} from './document';
import type { LectureDeck, Slide as LegacySlide } from './presentation';
import type {
  ContentBlock,
  DocumentSection as CanonicalDocumentSection,
  LessonDocument,
  PresentationDeck,
  QuizBank,
  QuizQuestion as CanonicalQuizQuestion,
  Slide as CanonicalSlide,
  SlideLayout,
  SourceCitation,
  SourceMaterial,
} from './content';
import type { CurriculumRef } from './curriculum';
import type { ProjectWorkspace, SyncMetadata, WorkspaceBundle } from './workspace';
import { createId, createUuid } from '../utils/ids';
import { computeContentHashSync } from '../utils/hash';
import { detectSubjectTheme } from '../../shared/theme/subjectTheme';

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function detectSubjectThemeFromSubject(subject?: string): 'os' | 'net' | 'cyber' {
  return detectSubjectTheme(subject);
}

export function createSyncMetadata(
  payloadForHash: unknown,
  overrides?: Partial<SyncMetadata>
): SyncMetadata {
  const now = new Date().toISOString();
  const localDraftId = overrides?.localDraftId || createUuid();
  return {
    localDraftId,
    deviceId: overrides?.deviceId || 'local-device',
    ownerUid: overrides?.ownerUid || 'guest',
    visibility: overrides?.visibility || 'private',
    contentHash: overrides?.contentHash || computeContentHashSync(payloadForHash),
    baseRevision: overrides?.baseRevision ?? 0,
    localRevision: overrides?.localRevision ?? 1,
    updatedAt: overrides?.updatedAt || now,
    syncStatus: overrides?.syncStatus || 'local',
    ...(overrides?.lastSyncedHash ? { lastSyncedHash: overrides.lastSyncedHash } : {}),
    ...(overrides?.lastSyncedAt ? { lastSyncedAt: overrides.lastSyncedAt } : {}),
    ...(overrides?.conflictRemoteSnapshot
      ? { conflictRemoteSnapshot: overrides.conflictRemoteSnapshot }
      : {}),
    ...(overrides?.deletedAt !== undefined ? { deletedAt: overrides.deletedAt } : {}),
  };
}

export function legacyQuizQuestionToCanonical(
  q: LegacyQuizQuestion,
  order: number
): CanonicalQuizQuestion {
  return {
    id: q.id || createUuid(),
    order,
    type: q.type,
    prompt: q.text,
    ...(q.code_snippet ? { codeSnippet: cloneValue(q.code_snippet) } : {}),
    options: q.options ? [...q.options] : undefined,
    points: q.points || 1,
    difficulty: 'medium',
    answerKey: {
      ...(q.correct_index !== undefined ? { correctIndex: q.correct_index } : {}),
      ...(q.correct_indices ? { correctIndices: [...q.correct_indices] } : {}),
      ...(q.correct_answer !== undefined ? { expectedText: q.correct_answer } : {}),
      ...(q.accepted_variants?.length ? { acceptedVariants: [...q.accepted_variants] } : {}),
    },
    ...(q.feedback ? { explanation: q.feedback } : {}),
  };
}

export function canonicalQuizQuestionToLegacy(q: CanonicalQuizQuestion): LegacyQuizQuestion {
  return {
    id: q.id,
    text: q.prompt,
    type: q.type,
    ...(q.codeSnippet ? { code_snippet: cloneValue(q.codeSnippet) } : {}),
    ...(q.options ? { options: [...q.options] } : {}),
    ...(q.answerKey.correctIndex !== undefined ? { correct_index: q.answerKey.correctIndex } : {}),
    ...(q.answerKey.correctIndices ? { correct_indices: [...q.answerKey.correctIndices] } : {}),
    ...(q.answerKey.expectedText !== undefined ? { correct_answer: q.answerKey.expectedText } : {}),
    ...(q.answerKey.acceptedVariants?.length
      ? { accepted_variants: [...q.answerKey.acceptedVariants] }
      : {}),
    points: q.points,
    ...(q.explanation ? { feedback: q.explanation } : {}),
  };
}

export function legacySectionToCanonical(sec: LegacyDocumentSection): CanonicalDocumentSection {
  const blocks: ContentBlock[] =
    sec.blocks && sec.blocks.length > 0
      ? cloneValue(sec.blocks)
      : [];

  if (blocks.length === 0) {
    if (sec.content?.trim()) {
      blocks.push({ id: createId('blk'), kind: 'markdown_prose', markdown: sec.content });
    }
    if (sec.bullet_points?.length) {
      blocks.push({ id: createId('blk'), kind: 'bullets', items: [...sec.bullet_points] });
    }
    if (sec.callout) {
      blocks.push({
        id: createId('blk'),
        kind: 'callout',
        variant: sec.callout.type,
        title: sec.callout.title,
        markdown: sec.callout.content,
      });
    }
    if (sec.code) {
      blocks.push({
        id: createId('blk'),
        kind: 'code',
        language: sec.code.language || 'text',
        snippet: sec.code.snippet || '',
      });
    }
    if (sec.terminal) {
      blocks.push({
        id: createId('blk'),
        kind: 'terminal',
        command: sec.terminal.command || '',
        output: sec.terminal.output || '',
      });
    }
    if (sec.mermaid_diagram) {
      blocks.push({ id: createId('blk'), kind: 'mermaid', code: sec.mermaid_diagram });
    }
    if (sec.chart) {
      blocks.push({ id: createId('blk'), kind: 'chart', chart: cloneValue(sec.chart) });
    }
    if (sec.table) {
      blocks.push({
        id: createId('blk'),
        kind: 'table',
        headers: [...sec.table.headers],
        rows: sec.table.rows.map((r) => [...r]),
      });
    }
    if (sec.embed) {
      blocks.push({
        id: createId('blk'),
        kind: 'embed',
        url: sec.embed.url,
        title: sec.embed.title,
        heightPx: sec.embed.height ? Number.parseInt(sec.embed.height, 10) || undefined : undefined,
      });
    }
  }

  return {
    id: sec.id || createId('sec'),
    title: sec.title,
    level: sec.level || 2,
    ...(sec.lessonPartIndex !== undefined ? { lessonPartIndex: sec.lessonPartIndex } : {}),
    blocks,
    children: (sec.subsections || []).map(legacySectionToCanonical),
  };
}

export function canonicalSectionToLegacy(sec: CanonicalDocumentSection): LegacyDocumentSection {
  const legacy: LegacyDocumentSection = {
    id: sec.id,
    title: sec.title,
    level: sec.level,
    content: '',
    ...(sec.lessonPartIndex !== undefined ? { lessonPartIndex: sec.lessonPartIndex } : {}),
    ...(sec.blocks.length > 0 ? { blocks: cloneValue(sec.blocks) } : {}),
  };

  for (const blk of sec.blocks) {
    if (blk.kind === 'markdown_prose') {
      legacy.content = legacy.content ? `${legacy.content}\n\n${blk.markdown}` : blk.markdown;
    } else if (blk.kind === 'bullets') {
      legacy.bullet_points = [...(legacy.bullet_points || []), ...blk.items];
    } else if (blk.kind === 'callout' && !legacy.callout) {
      legacy.callout = { type: blk.variant, title: blk.title, content: blk.markdown };
    } else if (blk.kind === 'code' && !legacy.code) {
      legacy.code = {
        language: blk.language,
        snippet: blk.snippet,
        highlight_lines: blk.highlightLines?.join(','),
      };
    } else if (blk.kind === 'terminal' && !legacy.terminal) {
      legacy.terminal = { command: blk.command, output: blk.output };
    } else if (blk.kind === 'mermaid' && !legacy.mermaid_diagram) {
      legacy.mermaid_diagram = blk.code;
    } else if (blk.kind === 'chart' && !legacy.chart) {
      legacy.chart = cloneValue(blk.chart);
    } else if (blk.kind === 'table' && !legacy.table) {
      legacy.table = { headers: [...blk.headers], rows: blk.rows.map((r) => [...r]) };
    } else if (blk.kind === 'embed' && !legacy.embed) {
      legacy.embed = {
        url: blk.url,
        title: blk.title,
        height: blk.heightPx ? String(blk.heightPx) : undefined,
      };
    }
  }

  if (sec.children.length > 0) {
    legacy.subsections = sec.children.map(canonicalSectionToLegacy);
  }

  return legacy;
}

function legacySlideLayout(slide: LegacySlide): SlideLayout {
  if (slide.layout) return slide.layout;
  if (slide.type === 'code_walkthrough') return 'code_focus';
  if (slide.type === 'table') return 'table_focus';
  if (slide.type === 'blocks') return 'grid_cards';
  return 'single_column';
}

export function legacySlideToCanonical(slide: LegacySlide, order: number): CanonicalSlide {
  const hasCanonicalBlocks =
    (slide.primaryBlocks && slide.primaryBlocks.length > 0) ||
    (slide.secondaryBlocks && slide.secondaryBlocks.length > 0);

  if (hasCanonicalBlocks) {
    return {
      id: slide.id || createId('slide'),
      order,
      title: slide.title,
      layout: legacySlideLayout(slide),
      primaryBlocks: cloneValue(slide.primaryBlocks || []),
      ...(slide.secondaryBlocks?.length
        ? { secondaryBlocks: cloneValue(slide.secondaryBlocks) }
        : {}),
      ...(slide.teacher_notes ? { teacherNotes: slide.teacher_notes } : {}),
      ...(slide.sourceSectionId ? { sourceSectionId: slide.sourceSectionId } : {}),
    };
  }

  const primaryBlocks: ContentBlock[] = [];
  const c = slide.content || {};
  if (c.bullet_points?.length) {
    primaryBlocks.push({ id: createId('blk'), kind: 'bullets', items: [...c.bullet_points] });
  }
  if (c.code) {
    primaryBlocks.push({
      id: createId('blk'),
      kind: 'code',
      language: c.code.language || 'text',
      snippet: c.code.snippet || '',
    });
  }
  if (c.terminal) {
    primaryBlocks.push({
      id: createId('blk'),
      kind: 'terminal',
      command: c.terminal.command || '',
      output: c.terminal.output || '',
    });
  }
  if (c.table) {
    primaryBlocks.push({
      id: createId('blk'),
      kind: 'table',
      headers: [...c.table.headers],
      rows: c.table.rows.map((r) => [...r]),
    });
  }
  if (c.mermaid_diagram) {
    primaryBlocks.push({ id: createId('blk'), kind: 'mermaid', code: c.mermaid_diagram });
  }
  if (c.images?.length) {
    for (const img of c.images) {
      primaryBlocks.push({
        id: createId('blk'),
        kind: 'image',
        url: img.url,
        alt: img.caption || slide.title,
        caption: img.caption,
      });
    }
  }
  if (c.embed) {
    primaryBlocks.push({
      id: createId('blk'),
      kind: 'embed',
      url: c.embed.url,
      title: c.embed.title,
      heightPx: c.embed.height ? Number.parseInt(c.embed.height, 10) || undefined : undefined,
    });
  }
  if (c.blocks?.length) {
    primaryBlocks.push({
      id: createId('blk'),
      kind: 'bullets',
      items: c.blocks.map((b) => (b.title ? `${b.title}: ${b.text}` : b.text)),
    });
  }

  return {
    id: slide.id || createId('slide'),
    order,
    title: slide.title,
    layout: legacySlideLayout(slide),
    primaryBlocks,
    ...(slide.teacher_notes ? { teacherNotes: slide.teacher_notes } : {}),
    ...(slide.sourceSectionId ? { sourceSectionId: slide.sourceSectionId } : {}),
  };
}

export function canonicalSlideToLegacy(slide: CanonicalSlide): LegacySlide {
  const content: LegacySlide['content'] = {};
  let type: LegacySlide['type'] = 'theory';
  const mediaKinds = new Set<string>();

  const allBlocks = [...slide.primaryBlocks, ...(slide.secondaryBlocks || [])];
  for (const blk of allBlocks) {
    if (blk.kind === 'bullets') {
      content.bullet_points = [...(content.bullet_points || []), ...blk.items];
    } else if (blk.kind === 'markdown_prose') {
      content.bullet_points = [...(content.bullet_points || []), blk.markdown];
    } else if (blk.kind === 'callout') {
      content.bullet_points = [
        ...(content.bullet_points || []),
        blk.title ? `${blk.title}: ${blk.markdown}` : blk.markdown,
      ];
    } else if (blk.kind === 'code') {
      mediaKinds.add('code');
      if (!content.code) {
        content.code = { language: blk.language, snippet: blk.snippet };
        type = 'code_walkthrough';
      }
    } else if (blk.kind === 'terminal') {
      mediaKinds.add('terminal');
      if (!content.terminal) {
        content.terminal = { command: blk.command, output: blk.output };
        type = 'terminal_output';
      }
    } else if (blk.kind === 'table') {
      mediaKinds.add('table');
      if (!content.table) {
        content.table = { headers: [...blk.headers], rows: blk.rows.map((r) => [...r]) };
        type = 'table';
      }
    } else if (blk.kind === 'mermaid') {
      mediaKinds.add('mermaid');
      if (!content.mermaid_diagram) {
        content.mermaid_diagram = blk.code;
        type = 'network_topology';
      }
    } else if (blk.kind === 'embed') {
      mediaKinds.add('embed');
      if (!content.embed) {
        content.embed = {
          url: blk.url,
          title: blk.title,
          height: blk.heightPx ? String(blk.heightPx) : undefined,
        };
        type = 'embed';
      }
    } else if (blk.kind === 'image') {
      mediaKinds.add('image');
      content.images = [...(content.images || []), { url: blk.url, caption: blk.caption }];
      type = 'image';
    }
  }

  if (
    (slide.secondaryBlocks && slide.secondaryBlocks.length > 0) ||
    slide.layout === 'split_2col' ||
    mediaKinds.size >= 2
  ) {
    if (type === 'theory') {
      type = 'blocks';
    }
  }

  return {
    id: slide.id,
    title: slide.title,
    type,
    content,
    layout: slide.layout,
    primaryBlocks: cloneValue(slide.primaryBlocks),
    ...(slide.secondaryBlocks?.length
      ? { secondaryBlocks: cloneValue(slide.secondaryBlocks) }
      : {}),
    ...(slide.sourceSectionId ? { sourceSectionId: slide.sourceSectionId } : {}),
    ...(slide.teacherNotes ? { teacher_notes: slide.teacherNotes } : {}),
  };
}

function mapSourceKind(kind?: string): SourceCitation['kind'] {
  if (
    kind === 'docs' ||
    kind === 'manpage' ||
    kind === 'book' ||
    kind === 'web' ||
    kind === 'rfc' ||
    kind === 'video'
  ) {
    return kind;
  }
  return 'other';
}

export function legacySourcesToCitations(sources?: DocumentSource[]): SourceCitation[] {
  return (sources || []).map((s, idx) => ({
    id: `cit-${idx + 1}`,
    label: s.title,
    url: s.url,
    locator: s.locator,
    kind: mapSourceKind(s.kind),
  }));
}

export interface LegacyBundleInput {
  id?: string;
  title?: string;
  deck: LectureDeck;
  document: StudyDocument;
  existingWorkspace?: ProjectWorkspace;
  existingDecks?: PresentationDeck[];
  activeDeckId?: string | null;
  existingDocument?: LessonDocument | null;
  existingQuizBank?: QuizBank | null;
  sourceMaterial?: SourceMaterial | null;
  curriculumRefs?: CurriculumRef[];
  ownerUid?: string;
  deviceId?: string;
  updatedAt?: string;
  syncStatus?: SyncMetadata['syncStatus'];
  baseRevision?: number;
  localRevision?: number;
}

export function legacyBundleToCanonical(input: LegacyBundleInput): WorkspaceBundle {
  const existing = input.existingWorkspace;
  const projectId = input.id || existing?.id || createUuid();
  const deckClone = cloneValue(input.deck);
  const docClone = cloneValue(input.document);

  const title =
    (input.title || docClone.title || deckClone.title || 'Nová lekce').trim() || 'Nová lekce';
  const subjectTheme = detectSubjectThemeFromSubject(
    docClone.subject || deckClone.subject || existing?.subjectTheme
  );
  const authors = Array.from(
    new Set(
      [docClone.author, deckClone.author, ...(existing?.authors || [])]
        .map((a) => (a || '').trim())
        .filter(Boolean)
    )
  );

  const docId = input.existingDocument?.id || existing?.documentIds[0] || docClone.id || createUuid();
  const defaultDeckId = existing?.deckIds[0] || createUuid();
  const quizBankId = input.existingQuizBank?.id || existing?.quizBankId || createUuid();

  const citations =
    docClone.citations && docClone.citations.length > 0
      ? cloneValue(docClone.citations)
      : input.sourceMaterial?.citations && input.sourceMaterial.citations.length > 0
        ? cloneValue(input.sourceMaterial.citations)
        : legacySourcesToCitations(docClone.sources || deckClone.sources);

  const baseSyncOverrides: Partial<SyncMetadata> = {
    localDraftId: existing?.sync.localDraftId || projectId,
    deviceId: input.deviceId || existing?.sync.deviceId || 'local-device',
    ownerUid: input.ownerUid || existing?.sync.ownerUid || 'guest',
    visibility: existing?.sync.visibility || 'private',
    baseRevision: input.baseRevision ?? existing?.sync.baseRevision ?? 0,
    localRevision: input.localRevision ?? (existing ? existing.sync.localRevision + 1 : 1),
    updatedAt: input.updatedAt || new Date().toISOString(),
    syncStatus: input.syncStatus || existing?.sync.syncStatus || 'local',
    ...(existing?.sync.lastSyncedHash ? { lastSyncedHash: existing.sync.lastSyncedHash } : {}),
    ...(existing?.sync.lastSyncedAt ? { lastSyncedAt: existing.sync.lastSyncedAt } : {}),
    ...(existing?.sync.conflictRemoteSnapshot
      ? { conflictRemoteSnapshot: cloneValue(existing.sync.conflictRemoteSnapshot) }
      : {}),
    deletedAt: existing?.sync.deletedAt ?? null,
  };

  const canonicalDocPayload = {
    id: docId,
    projectId,
    ...(input.existingDocument?.sourceId
      ? { sourceId: input.existingDocument.sourceId }
      : input.sourceMaterial?.id
        ? { sourceId: input.sourceMaterial.id }
        : {}),
    title: docClone.title || title,
    subtitle: docClone.subtitle,
    summary: docClone.summary || '',
    learningObjectives: [...(docClone.learning_objectives || [])],
    sections: (docClone.sections || []).map(legacySectionToCanonical),
    reviewQuestions: cloneValue(docClone.review_questions || []),
    ...(docClone.school ? { school: docClone.school } : {}),
    ...(docClone.maturitaTopic !== undefined ? { maturitaTopic: docClone.maturitaTopic } : {}),
    citationIds: citations.map((c) => c.id),
  };

  let decks: PresentationDeck[];
  if (input.existingDecks && input.existingDecks.length > 0) {
    const targetIdx = input.activeDeckId
      ? Math.max(0, input.existingDecks.findIndex((d) => d.id === input.activeDeckId))
      : 0;
    decks = input.existingDecks.map((existingDeck, idx) => {
      if (idx !== targetIdx) {
        return cloneValue(existingDeck);
      }
      const updatedDeckPayload = {
        id: existingDeck.id,
        projectId,
        ...(existingDeck.sourceId ? { sourceId: existingDeck.sourceId } : {}),
        title: deckClone.title || existingDeck.title || title,
        lessonPartIndex: deckClone.lessonPartIndex ?? existingDeck.lessonPartIndex ?? idx + 1,
        lessonPartTotal: deckClone.lessonPartTotal ?? existingDeck.lessonPartTotal ?? input.existingDecks!.length,
        durationMinutes: deckClone.durationMinutes ?? existingDeck.durationMinutes ?? 45,
        template: deckClone.template || existingDeck.template || 'default',
        slides: (deckClone.slides || []).map((s, sIdx) => legacySlideToCanonical(s, sIdx)),
      };
      return {
        ...updatedDeckPayload,
        sync: createSyncMetadata(updatedDeckPayload, baseSyncOverrides),
      };
    });
  } else {
    const canonicalDeckPayload = {
      id: defaultDeckId,
      projectId,
      title: deckClone.title || title,
      lessonPartIndex: deckClone.lessonPartIndex ?? 1,
      lessonPartTotal: deckClone.lessonPartTotal ?? 1,
      durationMinutes: deckClone.durationMinutes ?? 45,
      template: deckClone.template || 'default',
      slides: (deckClone.slides || []).map((s, idx) => legacySlideToCanonical(s, idx)),
    };
    decks = [
      {
        ...canonicalDeckPayload,
        sync: createSyncMetadata(canonicalDeckPayload, baseSyncOverrides),
      },
    ];
  }

  const existingQuestionsById = new Map(
    (input.existingQuizBank?.questions || []).map((q) => [q.id, q])
  );
  const quizQuestions = (docClone.quiz_bank || []).map((q, idx) => {
    const converted = legacyQuizQuestionToCanonical(q, idx);
    const prev = existingQuestionsById.get(converted.id);
    if (!prev) return converted;
    return {
      ...prev,
      ...converted,
      answerKey: {
        ...prev.answerKey,
        ...converted.answerKey,
      },
    };
  });

  const mergedQuizSettings = docClone.quiz_settings
    ? cloneValue(docClone.quiz_settings)
    : input.existingQuizBank?.settings
      ? cloneValue(input.existingQuizBank.settings)
      : {
          shuffleQuestions: false,
          shuffleOptions: false,
          antiCheatMode: 'warn_threshold' as const,
          maxBlurWarnings: 3,
          passingScorePercent: 60,
        };

  const canonicalQuizPayload = {
    id: quizBankId,
    projectId,
    title: `Test: ${title}`,
    settings: mergedQuizSettings,
    questions: quizQuestions,
  };

  const document: LessonDocument = {
    ...canonicalDocPayload,
    sync: createSyncMetadata(canonicalDocPayload, baseSyncOverrides),
  };

  const quizBank: QuizBank = {
    ...canonicalQuizPayload,
    sync: createSyncMetadata(canonicalQuizPayload, baseSyncOverrides),
  };

  const preservedSourceMaterial = input.sourceMaterial
    ? {
        ...cloneValue(input.sourceMaterial),
        citations,
      }
    : undefined;

  const cmdLabAssignments = docClone.cmdlabPackId
    ? [
        {
          id: `cmdlab-${docClone.cmdlabPackId}`,
          packId: docClone.cmdlabPackId,
          title: docClone.cmdlabPackId,
          curriculumRefs: input.curriculumRefs || existing?.curriculumRefs,
        },
      ]
    : existing?.cmdLabAssignments || [];

  const sourceIds = preservedSourceMaterial
    ? Array.from(new Set([...(existing?.sourceIds || []), preservedSourceMaterial.id]))
    : existing?.sourceIds || [];

  const workspaceBase = {
    id: projectId,
    title,
    subjectTheme,
    authors,
    tags: [...(docClone.tags || existing?.tags || [])],
    curriculumRefs: input.curriculumRefs || existing?.curriculumRefs || [],
    sourceIds,
    documentIds: [docId],
    deckIds: decks.map((d) => d.id),
    quizBankId,
    cmdLabAssignments,
    ...(existing?.publishedTargets ? { publishedTargets: existing.publishedTargets } : {}),
  };

  const workspace: ProjectWorkspace = {
    ...workspaceBase,
    sync: createSyncMetadata(
      { workspaceBase, legacyDeck: deckClone, legacyDocument: docClone },
      baseSyncOverrides
    ),
    ...(decks.length <= 1
      ? {
          legacySnapshot: {
            deck: deckClone,
            document: docClone,
          },
        }
      : {}),
  };

  return {
    workspace,
    ...(preservedSourceMaterial ? { sourceMaterial: preservedSourceMaterial } : {}),
    document,
    decks,
    quizBank,
  };
}

export function canonicalDeckToLegacy(
  targetDeck: PresentationDeck,
  workspace: ProjectWorkspace,
  sourceMaterial?: SourceMaterial
): LectureDeck {
  return {
    title: targetDeck.title || workspace.title,
    subject:
      workspace.subjectTheme === 'net'
        ? 'Počítačové sítě'
        : workspace.subjectTheme === 'cyber'
          ? 'Kybernetická bezpečnost'
          : 'Operační systémy',
    author: workspace.authors[0] || '',
    template: targetDeck.template || 'default',
    lessonPartIndex: targetDeck.lessonPartIndex,
    lessonPartTotal: targetDeck.lessonPartTotal,
    durationMinutes: targetDeck.durationMinutes,
    slides: (targetDeck.slides || []).map(canonicalSlideToLegacy),
    ...(sourceMaterial?.citations.length
      ? {
          sources: sourceMaterial.citations.map((c) => ({
            title: c.label,
            url: c.url,
            locator: c.locator,
            kind: c.kind,
          })),
        }
      : {}),
  };
}

export function canonicalToLegacyBundle(
  bundle: WorkspaceBundle,
  targetDeckId?: string
): {
  deck: LectureDeck;
  document: StudyDocument;
} {
  const selectedDeck =
    (targetDeckId ? bundle.decks.find((d) => d.id === targetDeckId) : undefined) ||
    bundle.decks[0];

  if (
    bundle.workspace.legacySnapshot &&
    bundle.decks.length <= 1 &&
    (!targetDeckId || targetDeckId === bundle.decks[0]?.id)
  ) {
    const snapDeck = cloneValue(bundle.workspace.legacySnapshot.deck);
    const snapDoc = cloneValue(bundle.workspace.legacySnapshot.document);
    if (
      (!snapDoc.review_questions || snapDoc.review_questions.length === 0) &&
      bundle.document.reviewQuestions?.length
    ) {
      snapDoc.review_questions = cloneValue(bundle.document.reviewQuestions);
    }
    if (!snapDoc.quiz_settings && bundle.quizBank?.settings) {
      snapDoc.quiz_settings = cloneValue(bundle.quizBank.settings);
    }
    if (!snapDoc.citations && bundle.sourceMaterial?.citations?.length) {
      snapDoc.citations = cloneValue(bundle.sourceMaterial.citations);
    }
    return {
      deck: snapDeck,
      document: snapDoc,
    };
  }

  const deck: LectureDeck = selectedDeck
    ? canonicalDeckToLegacy(selectedDeck, bundle.workspace, bundle.sourceMaterial)
    : {
        title: bundle.workspace.title,
        subject:
          bundle.workspace.subjectTheme === 'net'
            ? 'Počítačové sítě'
            : bundle.workspace.subjectTheme === 'cyber'
              ? 'Kybernetická bezpečnost'
              : 'Operační systémy',
        author: bundle.workspace.authors[0] || '',
        template: 'default',
        slides: [],
      };

  const citations = bundle.sourceMaterial?.citations
    ? cloneValue(bundle.sourceMaterial.citations)
    : undefined;
  const legacySources = citations?.map((c) => ({
    title: c.label,
    url: c.url,
    locator: c.locator,
    kind: c.kind,
  }));

  const snapDoc = bundle.workspace.legacySnapshot?.document;
  const reviewQuestions =
    bundle.document.reviewQuestions !== undefined
      ? cloneValue(bundle.document.reviewQuestions)
      : snapDoc?.review_questions
        ? cloneValue(snapDoc.review_questions)
        : [];
  const school =
    bundle.document.school || snapDoc?.school || 'VOŠ a SPŠE Františka Křižíka';
  const maturitaTopic =
    bundle.document.maturitaTopic !== undefined
      ? bundle.document.maturitaTopic
      : snapDoc?.maturitaTopic;

  const document: StudyDocument = {
    id: bundle.document.id,
    title: bundle.document.title || bundle.workspace.title,
    ...(bundle.document.subtitle ? { subtitle: bundle.document.subtitle } : {}),
    subject: deck.subject,
    author: bundle.workspace.authors[0] || '',
    school,
    date: bundle.workspace.sync.updatedAt.slice(0, 10),
    tags: [...bundle.workspace.tags],
    summary: bundle.document.summary,
    learning_objectives: [...bundle.document.learningObjectives],
    sections: bundle.document.sections.map(canonicalSectionToLegacy),
    review_questions: reviewQuestions,
    quiz_bank: (bundle.quizBank?.questions || []).map(canonicalQuizQuestionToLegacy),
    ...(bundle.quizBank?.settings ? { quiz_settings: cloneValue(bundle.quizBank.settings) } : {}),
    ...(legacySources?.length ? { sources: legacySources } : snapDoc?.sources ? { sources: cloneValue(snapDoc.sources) } : {}),
    ...(citations?.length ? { citations } : {}),
    ...(maturitaTopic !== undefined ? { maturitaTopic } : {}),
    ...(bundle.workspace.cmdLabAssignments[0]?.packId
      ? { cmdlabPackId: bundle.workspace.cmdLabAssignments[0].packId }
      : snapDoc?.cmdlabPackId
        ? { cmdlabPackId: snapDoc.cmdlabPackId }
        : {}),
  };

  return { deck, document };
}
