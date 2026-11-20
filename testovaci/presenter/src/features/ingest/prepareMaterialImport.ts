import { deckToStudyDocument } from '../studio/documentConverter';
import {
  detectJsonKind, normalizeDeck, normalizeDocument, normalizeQuestions, JSON_KIND_LABEL,
} from './jsonSchema';
import type { MaterialState } from '../../core/state/materialReducer';
import type { WorkspaceBundle } from '../../core/types/workspace';
import { legacyBundleToCanonical } from '../../core/types/legacy';
import { createUuid } from '../../core/utils/ids';
import type { AstImportPackage } from './markdownAstParser';
import { detectLessonSplitPlan, splitMarkdownPackageIntoDecks } from './lessonSplitter';

export type MaterialImportResult =
  | { ok: false; error: string }
  | { ok: true; info: string; material: MaterialState; resetSlideIndex: boolean };

const DEFAULT_MATERIAL_STATE: MaterialState = {
  deck: { title: 'Prezentace SPŠE', subject: 'Informační technologie', author: 'Učitel', slides: [] },
  document: {
    id: 'doc-fallback',
    title: 'Výpisky SPŠE',
    subject: 'Informační technologie',
    author: 'Učitel',
    school: 'SPŠE Františka Křižíka',
    date: '2026-11-14',
    tags: [],
    summary: '',
    learning_objectives: [],
    sections: [],
    review_questions: [],
  },
};

/** Připraví celý import před jediným dispatch; UI ani reducer nerozebírají JSON. */
export function prepareMaterialImport(
  parsed: unknown,
  current: MaterialState = DEFAULT_MATERIAL_STATE
): MaterialImportResult {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'JSON musí být objekt nebo pole.' };
  }
  const kind = detectJsonKind(parsed);
  if (kind === 'unknown') {
    return {
      ok: false,
      error: 'Nerozpoznaný formát. Očekávám JSON se snímky ("slides"), výpisky ("sections"), otázkami ("quiz_bank") — nebo vše najednou.',
    };
  }

  const done: string[] = [];
  let deck = current.deck;
  let resetSlideIndex = false;
  if (kind === 'deck' || kind === 'bundle') {
    const imported = normalizeDeck(parsed, current.deck);
    if (imported.slides.length > 0) {
      deck = imported;
      resetSlideIndex = true;
      done.push(`${deck.slides.length} snímků`);
    }
  }

  let document = current.document;
  if (kind === 'document' || kind === 'bundle') {
    const base = resetSlideIndex ? deckToStudyDocument(deck) : current.document;
    document = normalizeDocument(parsed, base);
    done.push(`${document.sections.length} kapitol výpisků`);
  } else if (kind === 'deck') {
    try {
      document = deckToStudyDocument(deck);
    } catch {
      // Zachováno: selhání odvození výpisků nemaže stávající dokument.
    }
  }

  const questions = normalizeQuestions(parsed);
  if (questions.length > 0) {
    document = { ...document, quiz_bank: questions };
    done.push(`${questions.length} testových úloh`);
  }

  return {
    ok: true,
    info: `${JSON_KIND_LABEL[kind]} — načteno ${done.join(', ')}.`,
    material: { deck, document },
    resetSlideIndex,
  };
}

export type CanonicalImportResult =
  | { ok: false; error: string }
  | { ok: true; info: string; bundle: WorkspaceBundle };

export function prepareCanonicalImport(
  input: unknown,
  opts?: { enableSplit?: boolean; teacherName?: string }
): CanonicalImportResult {
  if (
    input &&
    typeof input === 'object' &&
    'sourceMaterial' in input &&
    'document' in input &&
    'deck' in input &&
    'quizBank' in input
  ) {
    const pkg = input as AstImportPackage;
    const plan = detectLessonSplitPlan(pkg);
    const authors = opts?.teacherName ? [opts.teacherName] : [pkg.author];
    const bundle = splitMarkdownPackageIntoDecks(pkg, plan, {
      enableSplit: opts?.enableSplit ?? true,
      authors,
    });
    return {
      ok: true,
      info: `Načteno ${bundle.decks.length} prezentací, ${bundle.document.sections.length} kapitol, ${bundle.quizBank?.questions.length || 0} otázek.`,
      bundle,
    };
  }

  const res = prepareMaterialImport(input);
  if (!res.ok) return res;
  const bundle = legacyBundleToCanonical({
    id: createUuid(),
    title: res.material.document.title || res.material.deck.title,
    deck: res.material.deck,
    document: res.material.document,
    ownerUid: 'guest',
    syncStatus: 'local',
    baseRevision: 0,
    localRevision: 1,
  });
  return { ok: true, info: res.info, bundle };
}
