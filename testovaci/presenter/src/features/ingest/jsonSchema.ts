/**
 * Sjednocená JSON vrstva pro celé Studio.
 *
 * Jediné místo, kde se rozhoduje:
 *  - JAKÝ typ JSONu uživatel vložil (detectJsonKind)
 *  - JAK se převede do interních typů (normalizeDeck / normalizeDocument / normalizeQuestions)
 *
 * Texty promptů pro NotebookLM / Gemini žijí v `prompts.ts`
 * (tady re-exportované, aby stávající importy dál fungovaly).
 *
 * Díky tomu se Prezentace, Výpisky i Návrhář testů chovají naprosto stejně.
 */

import { LectureDeck, Slide, SlideType } from '../../core/types/presentation';
import type { ContentBlock, SlideLayout, SourceCitation } from '../../core/types/content';
import {
  StudyDocument,
  DocumentSection,
  DocumentSource,
  QuizQuestion,
  ReviewQuestion,
} from '../../core/types/document';
import { legacySlideToCanonical } from '../../core/types/legacy';
import { cleanMermaidOptional } from '../../shared/ui/mermaid';
import { createId } from '../../core/utils/ids';
import {
  isObject, isUnknownArray, objectValue, passthroughOptionalText, passthroughText, passthroughTextArray,
} from './jsonGuards';
import {
  readBlocks, readBlocksStyle, readCallout, readChart, readCodeBlock, readEmbedBlock, readHighlightLines, readImages,
  readSections, readTableBlock, readTerminalBlock,
} from './jsonContentGuards';

export type JsonKind = 'deck' | 'document' | 'questions' | 'bundle' | 'unknown';

export const JSON_KIND_LABEL: Record<JsonKind, string> = {
  deck: 'Prezentace (snímky)',
  document: 'Výpisky (dokument)',
  questions: 'Otázky (banka úloh)',
  bundle: 'Kompletní balíček (vše najednou)',
  unknown: 'Nerozpoznaný formát',
};

/* ------------------------------------------------------------------ */
/* Detekce                                                             */
/* ------------------------------------------------------------------ */

export function detectJsonKind(parsed: unknown): JsonKind {
  if (isUnknownArray(parsed)) {
    // Holé pole — nejčastěji otázky z NotebookLM
    const first = parsed[0];
    if (!isObject(first)) return 'unknown';
    if ('question' in first || 'text' in first || 'options' in first || 'answers' in first) {
      return 'questions';
    }
    if ('slides' in first) return 'unknown';
    if ('title' in first && ('key_points' in first || 'bullet_points' in first)) return 'deck';
    return 'questions';
  }

  if (!isObject(parsed)) return 'unknown';
  const o = parsed;

  // Obálky, které modely rády přidávají
  const deckNode = o.presentation || o.deck;
  const docNode = o.document || o.study_document || o.notes;

  const hasSlides = Array.isArray(o.slides) || Array.isArray(objectValue(deckNode).slides) || !!deckNode;
  const hasSections =
    Array.isArray(o.sections) || Array.isArray(objectValue(docNode).sections) || !!docNode;
  const hasQuestions =
    Array.isArray(o.quiz_bank) ||
    Array.isArray(o.questions) ||
    Array.isArray(o.quiz) ||
    Array.isArray(objectValue(o.test).questions) ||
    Array.isArray(o.review_questions);

  // Otázky uvnitř dokumentu nedělají z materiálu balíček — patří k výpiskům.
  const questionsAtRoot =
    Array.isArray(o.quiz_bank) || Array.isArray(o.questions) || Array.isArray(o.quiz) || Array.isArray(objectValue(o.test).questions);

  // Balíček = alespoň dva různé druhy obsahu vedle sebe.
  const kinds = [hasSlides, hasSections, questionsAtRoot].filter(Boolean).length;
  if (kinds >= 2) return 'bundle';

  if (hasSlides) return 'deck';
  if (hasSections) return 'document';
  if (hasQuestions) return 'questions';

  return 'unknown';
}

/* ------------------------------------------------------------------ */
/* Prezentace (snímky)                                                 */
/* ------------------------------------------------------------------ */

const cleanMermaid = cleanMermaidOptional;

export function normalizeDeck(input: unknown, fallback?: LectureDeck): LectureDeck {
  const outer = objectValue(input);
  const rawRoot = outer.presentation || outer.deck || input;
  const root = objectValue(rawRoot);
  const meta = objectValue(root.meta);
  const rawSlides = isUnknownArray(rawRoot)
    ? rawRoot
    : isUnknownArray(root.slides)
      ? root.slides
      : [];

  const slides: Slide[] = rawSlides.map((raw, idx) => {
    const s = objectValue(raw);
    const content = objectValue(s.content);
    const codeBlock = objectValue(s.code_block);
    const code = objectValue(content.code);
    let slideType: SlideType = 'theory';
    if (s.type === 'code_demo' || s.code_block || content.code) slideType = 'code_walkthrough';
    else if (s.type === 'terminal_output' || s.terminal || content.terminal)
      slideType = 'terminal_output';
    else if (s.type === 'topology_diagram' || s.mermaid_diagram || content.mermaid_diagram)
      slideType = 'network_topology';
    else if (s.type === 'table' || s.table || content.table) slideType = 'table';
    else if (s.type === 'embed' || s.embed || content.embed) slideType = 'embed';
    else if (s.type === 'image' || s.images || content.images) slideType = 'image';
    else if (s.type === 'blocks' || s.type === 'multi_block' || s.blocks || content.blocks)
      slideType = 'blocks';

    const baseSlide: Slide = {
      id: passthroughText(s.id || `slide-${s.slide_number || idx + 1}`, `slide-${idx + 1}`),
      title: passthroughText(s.title || `Snímek ${idx + 1}`, `Snímek ${idx + 1}`),
      type: slideType,
      content: {
        bullet_points: passthroughTextArray(s.key_points || s.bullet_points || content.bullet_points || []),
        code:
          s.code_block || content.code
            ? {
                language: passthroughText(codeBlock.language || code.language || 'cpp', 'cpp'),
                highlight_lines: readHighlightLines(codeBlock.highlight_lines || code.highlight_lines || '') ?? '',
                snippet: passthroughText(codeBlock.snippet || code.snippet || ''),
              }
            : undefined,
        mermaid_diagram: cleanMermaid(s.mermaid_diagram || content.mermaid_diagram),
        terminal: readTerminalBlock(s.terminal || content.terminal || undefined),
        table: readTableBlock(s.table || content.table || undefined),
        embed: readEmbedBlock(s.embed || content.embed || undefined),
        images: readImages(s.images || content.images || undefined),
        blocks: readBlocks(s.blocks || content.blocks),
        blocks_style: readBlocksStyle(content.blocks_style || s.blocks_style),
      },
      teacher_notes: passthroughText(s.teacher_notes || s.notes || ''),
      ...(typeof s.show_bullet_markers === 'boolean' ? { show_bullet_markers: s.show_bullet_markers } : {}),
      ...(typeof s.watermark === 'boolean' ? { watermark: s.watermark } : {}),
      ...(typeof s.watermark_opacity === 'number' ? { watermark_opacity: s.watermark_opacity } : {}),
      ...(typeof s.font_heading === 'string' && s.font_heading ? { font_heading: s.font_heading } : {}),
      ...(typeof s.font_body === 'string' && s.font_body ? { font_body: s.font_body } : {}),
      ...(typeof s.text_color === 'string' && s.text_color ? { text_color: s.text_color } : {}),
      ...(typeof s.color_heading === 'string' && s.color_heading ? { color_heading: s.color_heading } : {}),
      ...(typeof s.color_body === 'string' && s.color_body ? { color_body: s.color_body } : {}),
      ...(s.op2_color_scheme === 'blue' || s.op2_color_scheme === 'white' ? { op2_color_scheme: s.op2_color_scheme } : {}),
      ...(typeof s.layout === 'string' ? { layout: s.layout as SlideLayout } : {}),
      ...(Array.isArray(s.primaryBlocks) ? { primaryBlocks: s.primaryBlocks as ContentBlock[] } : {}),
      ...(Array.isArray(s.secondaryBlocks) ? { secondaryBlocks: s.secondaryBlocks as ContentBlock[] } : {}),
      ...(typeof s.sourceSectionId === 'string' && s.sourceSectionId ? { sourceSectionId: s.sourceSectionId } : {}),
    };

    if (s.type === 'multi_block' && !baseSlide.primaryBlocks) {
      baseSlide.primaryBlocks = legacySlideToCanonical(baseSlide, idx).primaryBlocks;
    }

    return baseSlide;
  });

  const rawSubject = root.subject ?? meta.subject ?? fallback?.subject ?? 'Operacni Systemy';
  const subject =
    rawSubject === 'OS'
      ? 'Operacni Systemy'
      : rawSubject === 'PS' || rawSubject === 'NET'
        ? 'Pocitacove Site'
        : String(rawSubject);

  const requestedTemplate = root.template ?? meta.template ?? fallback?.template;
  const markers = root.show_bullet_markers ?? meta.show_bullet_markers ?? fallback?.show_bullet_markers;
  const watermarkSetting = typeof root.watermark === 'boolean' ? root.watermark : (typeof meta.watermark === 'boolean' ? meta.watermark : fallback?.watermark);
  const watermarkOpacity = typeof root.watermark_opacity === 'number' ? root.watermark_opacity : (typeof meta.watermark_opacity === 'number' ? meta.watermark_opacity : fallback?.watermark_opacity);
  const fontHeading = typeof root.font_heading === 'string' && root.font_heading ? root.font_heading : (typeof meta.font_heading === 'string' && meta.font_heading ? meta.font_heading : fallback?.font_heading);
  const fontBody = typeof root.font_body === 'string' && root.font_body ? root.font_body : (typeof meta.font_body === 'string' && meta.font_body ? meta.font_body : fallback?.font_body);
  const textColor = typeof root.text_color === 'string' && root.text_color ? root.text_color : (typeof meta.text_color === 'string' && meta.text_color ? meta.text_color : fallback?.text_color);
  const colorHeading = typeof root.color_heading === 'string' && root.color_heading ? root.color_heading : (typeof meta.color_heading === 'string' && meta.color_heading ? meta.color_heading : fallback?.color_heading);
  const colorBody = typeof root.color_body === 'string' && root.color_body ? root.color_body : (typeof meta.color_body === 'string' && meta.color_body ? meta.color_body : fallback?.color_body);
  const op2Scheme = (root.op2_color_scheme === 'blue' || root.op2_color_scheme === 'white')
    ? root.op2_color_scheme
    : (meta.op2_color_scheme === 'blue' || meta.op2_color_scheme === 'white')
      ? meta.op2_color_scheme
      : fallback?.op2_color_scheme;
  const sourcesInput = root.sources ?? outer.sources;
  const sources = Array.isArray(sourcesInput) && sourcesInput.length === 0
    ? []
    : normalizeSources(sourcesInput);

  return {
    title: passthroughText(root.title || meta.topic || fallback?.title || 'Nová prezentace', fallback?.title || 'Nová prezentace'),
    subject,
    author: passthroughText(root.author || meta.author || fallback?.author || 'NotebookLM RAG', fallback?.author || 'NotebookLM RAG'),
    slides,
    ...(requestedTemplate === 'op2' || requestedTemplate === 'default' ? { template: requestedTemplate } : {}),
    ...(typeof markers === 'boolean' ? { show_bullet_markers: markers } : {}),
    ...(typeof watermarkSetting === 'boolean' ? { watermark: watermarkSetting } : {}),
    ...(typeof watermarkOpacity === 'number' ? { watermark_opacity: watermarkOpacity } : {}),
    ...(fontHeading ? { font_heading: fontHeading } : {}),
    ...(fontBody ? { font_body: fontBody } : {}),
    ...(textColor ? { text_color: textColor } : {}),
    ...(colorHeading ? { color_heading: colorHeading } : {}),
    ...(colorBody ? { color_body: colorBody } : {}),
    ...(op2Scheme ? { op2_color_scheme: op2Scheme } : {}),
    ...(sources ? { sources } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Otázky (banka úloh)                                                 */
/* ------------------------------------------------------------------ */

const TYPE_ALIASES: Record<string, QuizQuestion['type']> = {
  multiple_choice: 'multiple_choice',
  single_choice: 'multiple_choice',
  mc: 'multiple_choice',
  abcd: 'multiple_choice',
  choice: 'multiple_choice',
  multiple_select: 'multiple_select',
  multi_select: 'multiple_select',
  multiple_answer: 'multiple_select',
  checkbox: 'multiple_select',
  true_false: 'true_false',
  truefalse: 'true_false',
  boolean: 'true_false',
  ano_ne: 'true_false',
  short_answer: 'short_answer',
  short: 'short_answer',
  fill_in: 'short_answer',
  open_ended: 'open_ended',
  open: 'open_ended',
  essay: 'open_ended',
  long_answer: 'open_ended',
};

function pickQuestionArray(input: unknown): unknown {
  if (isUnknownArray(input)) return input;
  if (!isObject(input)) return [];
  return (
    input.quiz_bank ||
    input.questions ||
    input.quiz ||
    objectValue(input.test).questions ||
    objectValue(input.test).quiz_bank ||
    input.items ||
    input.review_questions ||
    []
  );
}

/** Převede prakticky jakýkoliv tvar otázky (NotebookLM, Gemini, ChatGPT) na QuizQuestion. */
export function normalizeQuestions(input: unknown): QuizQuestion[] {
  const arr = pickQuestionArray(input);
  if (!isUnknownArray(arr)) return [];

  return arr
    .map((q, idx): QuizQuestion | null => {
      if (!isObject(q)) return null;

      const text = q.text || q.question || q.prompt || q.zadani || q.title || '';
      if (!text) return null;

      const rawOptions =
        q.options || q.answers || q.choices || q.moznosti || undefined;
      let options: string[] | undefined;
      if (rawOptions && !isUnknownArray(rawOptions)) {
        // { A: "...", B: "..." }
        options = Object.values(rawOptions).map(String);
      } else if (isUnknownArray(rawOptions)) {
        options = rawOptions.map((o) => {
          const option = objectValue(o);
          return typeof o === 'string' ? o : String(option.text ?? option.label ?? option.value ?? '');
        });
      }

      // Odvození typu
      let type = TYPE_ALIASES[String(q.type || '').toLowerCase()];
      if (!type) {
        if (typeof q.correct === 'boolean' || typeof q.correct_answer === 'boolean') {
          type = 'true_false';
        } else if (Array.isArray(q.correct_indices) || Array.isArray(q.correct_answers)) {
          type = 'multiple_select';
        } else if (options && options.length >= 2) {
          type = 'multiple_choice';
        } else {
          type = 'open_ended';
        }
      }

      // Odvození správné odpovědi
      let correct_index: number | undefined = undefined;
      let correct_indices: number[] | undefined = undefined;
      let correct_answer: string | undefined = undefined;

      const asIndex = (v: unknown): number | undefined => {
        if (typeof v === 'number' && Number.isFinite(v)) return v;
        if (typeof v === 'string') {
          const letter = v.trim().toUpperCase();
          if (/^[A-H]$/.test(letter)) return letter.charCodeAt(0) - 65;
          const found = options?.findIndex(
            (o) => o.trim().toLowerCase() === v.trim().toLowerCase()
          );
          if (found !== undefined && found >= 0) return found;
          const n = Number(v);
          if (Number.isFinite(n)) return n;
        }
        return undefined;
      };

      if (type === 'true_false') {
        const raw = q.correct ?? q.correct_answer ?? q.answer;
        const isTrue =
          raw === true ||
          String(raw).toLowerCase() === 'true' ||
          String(raw).toLowerCase() === 'pravda' ||
          String(raw).toLowerCase() === 'ano' ||
          q.correct_index === 0;
        correct_index = isTrue ? 0 : 1;
        options = undefined;
      } else if (type === 'multiple_select') {
        const raw = q.correct_indices || q.correct_answers || q.correct || [];
        correct_indices = (isUnknownArray(raw) ? raw : [raw])
          .map(asIndex)
          .filter((n): n is number => typeof n === 'number' && n >= 0);
      } else if (type === 'multiple_choice') {
        correct_index =
          asIndex(q.correct_index ?? q.correct ?? q.correct_answer ?? q.answer) ?? 0;
      } else {
        correct_answer = String(
          q.correct_answer ?? q.answer ?? q.expected ?? q.rubric ?? q.klic ?? ''
        );
      }

      const points = Number(q.points ?? q.body ?? q.score ?? 1);

      return {
        id: passthroughOptionalText(q.id) || createId(`q-${idx}`),
        text: String(text),
        type,
        options: options && options.length ? options : undefined,
        correct_index,
        correct_indices,
        correct_answer: correct_answer || undefined,
        points: Number.isFinite(points) && points > 0 ? points : 1,
        feedback: passthroughOptionalText(q.feedback || q.explanation || q.vysvetleni || undefined),
      };
    })
    .filter((q): q is QuizQuestion => q !== null);
}

/** Kontrolní otázky výpisků (jednodušší formát) */
export function normalizeReviewQuestions(input: unknown): ReviewQuestion[] {
  const arr = isUnknownArray(input) ? input : objectValue(input).review_questions || pickQuestionArray(input);
  if (!isUnknownArray(arr)) return [];
  return arr
    .map((raw, idx): ReviewQuestion | null => {
      const q = objectValue(raw);
      const question = q.question || q.text || q.prompt || '';
      if (!question) return null;
      const diff = String(q.difficulty || 'medium').toLowerCase();
      return {
        id: passthroughOptionalText(q.id) || createId(`rq-${idx}`),
        question: String(question),
        answer: passthroughText(q.answer || q.correct_answer || ''),
        difficulty: diff === 'easy' || diff === 'medium' || diff === 'hard' ? diff : 'medium',
        // Kategorie je historicky volný text; zúžení pouze překlenuje užší doménový výčet.
        category: passthroughText(q.category || 'teorie', 'teorie') as ReviewQuestion['category'],
      };
    })
    .filter((q): q is ReviewQuestion => q !== null);
}

/** Kontrolní otázky → úlohy do testu (otevřené otázky s klíčem) */
export function reviewToQuiz(rq: ReviewQuestion[]): QuizQuestion[] {
  return rq.map((q, idx) => ({
    id: createId(`q-from-review-${idx}`),
    text: q.question,
    type: 'open_ended' as const,
    correct_answer: q.answer || '',
    points: q.difficulty === 'hard' ? 3 : q.difficulty === 'easy' ? 1 : 2,
  }));
}

/** Návrh úloh ze snímků / kapitol — mechanismus „Načíst ze snímků“ */
export function draftQuestionsFromTitles(
  items: { title: string; bullets?: string[] }[]
): QuizQuestion[] {
  return items.map((item, idx) => {
    const bullets = (item.bullets || []).filter((b) => b && b.trim().length > 0);
    const options =
      bullets.length >= 2
        ? bullets.slice(0, 4)
        : [
            'První možná odpověď (uprav)',
            'Druhá možná odpověď (uprav)',
            'Třetí možná odpověď (uprav)',
            'Čtvrtá možná odpověď (uprav)',
          ];
    return {
      id: createId(`q-auto-${idx}`),
      type: 'multiple_choice' as const,
      text: `Co platí o tématu: ${item.title.replace(/^\d+\.\s*/, '')}?`,
      options,
      correct_index: 0,
      points: 1,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Výpisky (dokument)                                                  */
/* ------------------------------------------------------------------ */

/**
 * Zdroje z NotebookLM. Model je může vrátit jako pole textu
 * ("Skripta OS, s. 40") nebo jako objekty — zvládneme obojí.
 */
export function normalizeSources(input: unknown): DocumentSource[] | undefined {
  if (!isUnknownArray(input) || !input.length) return undefined;
  const out: DocumentSource[] = [];
  input.forEach((raw) => {
    if (typeof raw === 'string') {
      const url = raw.match(/(https?:\/\/\S+)/)?.[1];
      const title = raw.replace(/\s*\(?https?:\/\/\S+\)?/, '').trim();
      if (title || url) out.push({ title: title || url || '', url });
      return;
    }
    if (isObject(raw)) {
      const title = raw.title || raw.name || raw.source || raw.label;
      const url = raw.url || raw.link || raw.href;
      if (!title && !url) return;
      out.push({
        title: String(title || url),
        url: url ? String(url) : undefined,
        locator: sourceLocator(raw.locator || raw.page || raw.pages || raw.section || undefined),
        kind: passthroughOptionalText(raw.kind || raw.type || undefined),
      });
    }
  });
  return out.length ? out : undefined;
}

function sourceLocator(value: unknown): DocumentSource['locator'] {
  // Číselná stránka se dosud předávala beze změny, nepřevádíme ji na text.
  return typeof value === 'string' || typeof value === 'number'
    ? value as DocumentSource['locator']
    : undefined;
}

export function normalizeDocument(input: unknown, fallback: StudyDocument): StudyDocument {
  const outer = objectValue(input);
  const root = objectValue(outer.document || outer.study_document || input);
  const meta = objectValue(root.meta);
  const outerMeta = objectValue(outer.meta);
  const rawSections = isUnknownArray(root.sections) ? root.sections : [];

  const sections: DocumentSection[] = rawSections.map((raw, idx) => {
    const s = objectValue(raw);
    return {
      id: passthroughText(s.id || `sec-${idx + 1}`, `sec-${idx + 1}`),
      title: passthroughText(s.title || `${idx + 1}. Kapitola`, `${idx + 1}. Kapitola`),
      // Původní normalizace rozsah level neopravuje; kontroluje jej samostatný validátor.
      level: ((typeof s.level === 'number' || typeof s.level === 'string' ? s.level : 1) || 1) as DocumentSection['level'],
      content: passthroughText(s.content || s.text || ''),
      bullet_points: passthroughTextArray(s.bullet_points || s.key_points || []),
      callout: readCallout(s.callout),
      code: readCodeBlock(s.code || s.code_block),
      terminal: readTerminalBlock(s.terminal),
      mermaid_diagram: cleanMermaid(s.mermaid_diagram),
      chart: readChart(s.chart),
      table: readTableBlock(s.table),
      embed: readEmbedBlock(s.embed),
      subsections: readSections(s.subsections),
      ...(Array.isArray(s.blocks) ? { blocks: s.blocks as ContentBlock[] } : {}),
      ...(typeof s.lessonPartIndex === 'number' ? { lessonPartIndex: s.lessonPartIndex } : {}),
      ...(typeof s.sourceHash === 'string' ? { sourceHash: s.sourceHash } : {}),
    };
  });

  const cmdlabPackId = passthroughOptionalText(
    root.cmdlabPackId ?? root.cmdlab_pack_id ?? outerMeta.cmdlab_pack_id ?? fallback.cmdlabPackId
  );

  return {
    ...fallback,
    id: passthroughText(root.id || fallback.id, fallback.id),
    title: passthroughText(root.title || meta.topic || fallback.title, fallback.title),
    subtitle: passthroughOptionalText(root.subtitle ?? fallback.subtitle),
    subject: passthroughText(root.subject || fallback.subject, fallback.subject),
    author: passthroughText(root.author || fallback.author, fallback.author),
    school: passthroughText(root.school || fallback.school, fallback.school),
    targetClass: passthroughOptionalText(root.targetClass ?? fallback.targetClass),
    date: passthroughText(root.date || fallback.date, fallback.date),
    tags: passthroughTextArray(root.tags, fallback.tags),
    summary: passthroughText(root.summary || fallback.summary, fallback.summary),
    learning_objectives: passthroughTextArray(root.learning_objectives, fallback.learning_objectives),
    sections: sections.length ? sections : fallback.sections,
    review_questions: root.review_questions
      ? normalizeReviewQuestions(root.review_questions)
      : fallback.review_questions,
    quiz_bank: root.quiz_bank ? normalizeQuestions(root.quiz_bank) : fallback.quiz_bank,
    sources: normalizeSources(root.sources ?? outer.sources) ?? fallback.sources,
    ...(Array.isArray(root.citations) ? { citations: root.citations as SourceCitation[] } : fallback.citations ? { citations: fallback.citations } : {}),
    maturitaTopic:
      typeof root.maturitaTopic === 'number'
        ? root.maturitaTopic
        : typeof root.maturita_topic === 'number'
          ? root.maturita_topic
          : typeof outerMeta.maturita_topic === 'number'
            ? outerMeta.maturita_topic
            : fallback.maturitaTopic,
    ...(cmdlabPackId ? { cmdlabPackId } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Export — jeden balíček se vším                                      */
/* ------------------------------------------------------------------ */

export function buildBundle(deck: LectureDeck, doc: StudyDocument) {
  return {
    schema: 'spse-studio/v1',
    meta: { topic: deck.title, subject: deck.subject, author: deck.author },
    slides: deck.slides,
    ...(deck.template ? { template: deck.template } : {}),
    ...(typeof deck.show_bullet_markers === 'boolean' ? { show_bullet_markers: deck.show_bullet_markers } : {}),
    document: { ...doc, quiz_bank: undefined },
    quiz_bank: doc.quiz_bank || [],
    ...(deck.sources !== undefined ? { sources: deck.sources } : doc.sources?.length ? { sources: doc.sources } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Prompty – viz prompts.ts                                            */
/* ------------------------------------------------------------------ */

export {
  buildDeckPrompt,
  buildDocumentPrompt,
  buildQuestionsPrompt,
  buildBundlePrompt,
  buildMarkdownPrompt,
  buildCompactPrompt,
} from '../ai/prompts';
