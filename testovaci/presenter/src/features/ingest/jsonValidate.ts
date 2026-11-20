/**
 * Validátor schématu — kontroluje tvar JSONu ještě před aplikací.
 *
 * Cíl: uživatel hned vidí, jestli je vstup v pořádku, co v něm chybí
 * a co si Studio doplní samo. Nic neopravuje, jen popisuje.
 */

import { detectJsonKind, JSON_KIND_LABEL, JsonKind } from './jsonSchema';
import { SlideType } from '../../core/types/presentation';
import { isRecord as isObj, isUnknownArray, objectValue } from './jsonGuards';

export type IssueLevel = 'error' | 'warn';

export interface ValidationIssue {
  level: IssueLevel;
  /** Kde problém je, např. „slides[3]“ */
  path: string;
  msg: string;
}

export interface ValidationReport {
  kind: JsonKind;
  /** Nemá žádnou chybu (varování být mohou). */
  ok: boolean;
  /** Panel takový druh JSONu přijímá. */
  accepted: boolean;
  errors: number;
  warnings: number;
  issues: ValidationIssue[];
  /** Kolik čeho se v JSONu našlo — pro odznak. */
  counts: { slides?: number; sections?: number; questions?: number; review?: number; sources?: number };
  /** Jednořádkové české shrnutí. */
  summary: string;
}

const SLIDE_TYPES: SlideType[] = [
  'theory',
  'code_walkthrough',
  'terminal_output',
  'network_topology',
  'table',
  'embed',
  'image',
];

const QUESTION_TYPES = [
  'multiple_choice',
  'multiple_select',
  'true_false',
  'short_answer',
  'open_ended',
];

const MAX_ISSUES = 14;

const nonEmptyStr = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

/** Hlavní vstupní bod — zvaliduje rozparsovaný JSON proti očekávanému schématu. */
export function validateJson(parsed: unknown, acceptedKinds: JsonKind[] = []): ValidationReport {
  const kind = detectJsonKind(parsed);
  const issues: ValidationIssue[] = [];
  const counts: ValidationReport['counts'] = {};

  const add = (level: IssueLevel, path: string, msg: string) => {
    if (issues.length < MAX_ISSUES) issues.push({ level, path, msg });
  };

  if (kind === 'unknown') {
    add('error', 'root', 'Tvar JSONu se nepodařilo rozpoznat — chybí slides, sections i questions.');
  }

  if (kind === 'deck' || kind === 'bundle') {
    validateDeck(pickDeck(parsed), add, counts, kind === 'bundle' ? 'deck' : '');
  }
  if (kind === 'document' || kind === 'bundle') {
    validateDocument(pickDoc(parsed), add, counts, kind === 'bundle' ? 'document' : '');
  }
  if (kind === 'questions' || kind === 'bundle') {
    const bank = pickQuestions(parsed);
    if (bank) validateQuestions(bank, add, counts, kind === 'bundle' ? 'quiz_bank' : 'questions');
    else if (kind === 'questions') add('error', 'questions', 'Pole s otázkami je prázdné.');
  }

  const src = isObj(parsed) ? parsed.sources ?? objectValue(parsed.document).sources : undefined;
  if (isUnknownArray(src)) {
    counts.sources = src.length;
    src.forEach((s, i) => {
      if (!nonEmptyStr(objectValue(s).title)) add('warn', `sources[${i}]`, 'Zdroj bez názvu (title).');
    });
  }

  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.length - errors;
  const accepted = acceptedKinds.length === 0 || acceptedKinds.includes(kind);

  return {
    kind,
    ok: errors === 0 && kind !== 'unknown',
    accepted,
    errors,
    warnings,
    issues,
    counts,
    summary: buildSummary(kind, counts, errors, warnings, accepted),
  };
}

function buildSummary(
  kind: JsonKind,
  counts: ValidationReport['counts'],
  errors: number,
  warnings: number,
  accepted: boolean
): string {
  const parts: string[] = [];
  if (counts.slides !== undefined) parts.push(plural(counts.slides, 'snímek', 'snímky', 'snímků'));
  if (counts.sections !== undefined)
    parts.push(plural(counts.sections, 'kapitola', 'kapitoly', 'kapitol'));
  if (counts.questions !== undefined) parts.push(plural(counts.questions, 'úloha', 'úlohy', 'úloh'));
  if (counts.review !== undefined)
    parts.push(
      plural(counts.review, 'kontrolní otázka', 'kontrolní otázky', 'kontrolních otázek')
    );
  if (counts.sources !== undefined) parts.push(plural(counts.sources, 'zdroj', 'zdroje', 'zdrojů'));

  const found = parts.length ? ` · ${parts.join(', ')}` : '';
  const label = JSON_KIND_LABEL[kind];

  if (errors > 0) {
    return `${label}${found} — ${errors} ${errors === 1 ? 'chyba' : errors < 5 ? 'chyby' : 'chyb'} schématu.`;
  }
  if (!accepted) {
    return `${label}${found} — tento panel takový JSON nepřijímá.`;
  }
  if (warnings > 0) {
    return `${label}${found} — schéma v pořádku, ${warnings} ${
      warnings === 1 ? 'doplněk' : 'doplňků'
    } si Studio dopočítá.`;
  }
  return `${label}${found} — schéma je platné.`;
}

/** České skloňování počtu: 1 snímek · 2 snímky · 5 snímků */
function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return `${n} ${one}`;
  if (n >= 2 && n <= 4) return `${n} ${few}`;
  return `${n} ${many}`;
}

/* ------------------------------------------------------------------ */

function pickDeck(parsed: unknown): Record<string, unknown> | null {
  if (!isObj(parsed)) return null;
  if (Array.isArray(parsed.slides)) {
    // U balíčku bývá název v meta nebo ve výpiscích — nehlas to jako chybějící.
    return {
      ...parsed,
      title: parsed.title || objectValue(parsed.meta).topic || objectValue(parsed.document).title,
      subject: parsed.subject || objectValue(parsed.meta).subject || objectValue(parsed.document).subject,
    };
  }
  if (isObj(parsed.deck)) return parsed.deck;
  if (isObj(parsed.presentation)) return parsed.presentation;
  return null;
}

function pickDoc(parsed: unknown): Record<string, unknown> | null {
  if (!isObj(parsed)) return null;
  if (Array.isArray(parsed.sections)) return parsed;
  if (isObj(parsed.document)) return parsed.document;
  if (isObj(parsed.vypisky)) return parsed.vypisky;
  return null;
}

function pickQuestions(parsed: unknown): unknown[] | null {
  if (isUnknownArray(parsed)) return parsed;
  if (!isObj(parsed)) return null;
  const arr =
    parsed.quiz_bank ||
    parsed.questions ||
    parsed.quiz ||
    parsed.items ||
    objectValue(parsed.test).questions ||
    objectValue(parsed.test).quiz_bank;
  return isUnknownArray(arr) && arr.length ? arr : null;
}

type Add = (level: IssueLevel, path: string, msg: string) => void;
const at = (prefix: string, rest: string) => (prefix ? `${prefix}.${rest}` : rest);

function validateDeck(deck: unknown, add: Add, counts: ValidationReport['counts'], prefix: string) {
  if (!isObj(deck)) {
    add('error', at(prefix, 'slides'), 'Chybí objekt prezentace s polem slides.');
    return;
  }
  if (!nonEmptyStr(deck.title)) add('warn', at(prefix, 'title'), 'Prezentace bez názvu — doplní se z tématu.');
  if (!nonEmptyStr(deck.subject)) add('warn', at(prefix, 'subject'), 'Chybí předmět (subject).');

  const slides = deck.slides;
  if (!isUnknownArray(slides) || slides.length === 0) {
    add('error', at(prefix, 'slides'), 'Pole slides musí obsahovat aspoň jeden snímek.');
    return;
  }
  counts.slides = slides.length;

  slides.forEach((s, i) => {
    const p = at(prefix, `slides[${i}]`);
    if (!isObj(s)) {
      add('error', p, 'Snímek není objekt.');
      return;
    }
    if (!nonEmptyStr(s.title)) add('error', p, 'Snímek bez názvu (title).');

    const type = String(s.type || '');
    if (!type) {
      add('warn', p, 'Chybí type — použije se „theory“.');
    } else if (!SLIDE_TYPES.some((knownType) => knownType === type)) {
      add(
        'warn',
        p,
        `Neznámý type „${type}“ — povolené: ${SLIDE_TYPES.join(', ')}. Použije se „theory“.`
      );
    }

    const c = isObj(s.content) ? s.content : null;
    if (!c) {
      add('error', p, 'Chybí objekt content.');
      return;
    }
    const hasBullets = Array.isArray(c.bullet_points) && c.bullet_points.length > 0;

    switch (type) {
      case 'code_walkthrough':
        if (!nonEmptyStr(objectValue(c.code).snippet))
          add('error', p, 'Typ code_walkthrough vyžaduje content.code.snippet.');
        else if (!nonEmptyStr(objectValue(c.code).language))
          add('warn', p, 'U kódu chybí language — obarvení bude obecné.');
        break;
      case 'terminal_output':
        if (!nonEmptyStr(objectValue(c.terminal).command) || !nonEmptyStr(objectValue(c.terminal).output))
          add('error', p, 'Typ terminal_output vyžaduje content.terminal.command i output.');
        break;
      case 'network_topology':
        if (!nonEmptyStr(c.mermaid_diagram))
          add('error', p, 'Typ network_topology vyžaduje content.mermaid_diagram.');
        break;
      case 'table': {
        const { headers, rows } = objectValue(c.table);
        if (!isUnknownArray(headers) || !isUnknownArray(rows))
          add('error', p, 'Typ table vyžaduje content.table.headers a content.table.rows.');
        else if (rows.some((r) => !isUnknownArray(r) || r.length !== headers.length))
          add('warn', p, 'Některý řádek tabulky má jiný počet buněk než hlaviček.');
        break;
      }
      case 'embed':
        if (!nonEmptyStr(objectValue(c.embed).url)) add('error', p, 'Typ embed vyžaduje content.embed.url.');
        break;
      case 'image':
        if (!isUnknownArray(c.images) || !c.images.some((im) => nonEmptyStr(objectValue(im).url)))
          add('error', p, 'Typ image vyžaduje content.images s platnou url.');
        break;
      default:
        if (!hasBullets) add('warn', p, 'Snímek nemá žádné bullet_points.');
    }

    if (Array.isArray(c.bullet_points) && c.bullet_points.length > 7)
      add('warn', p, `${c.bullet_points.length} odrážek — na snímek se vejde nejlépe 6.`);
  });
}

function validateDocument(doc: unknown, add: Add, counts: ValidationReport['counts'], prefix: string) {
  if (!isObj(doc)) {
    add('error', at(prefix, 'sections'), 'Chybí objekt výpisků s polem sections.');
    return;
  }
  if (!nonEmptyStr(doc.title)) add('warn', at(prefix, 'title'), 'Výpisky bez názvu — doplní se z tématu.');
  if (!nonEmptyStr(doc.summary)) add('warn', at(prefix, 'summary'), 'Chybí shrnutí (summary).');
  if (!Array.isArray(doc.learning_objectives) || doc.learning_objectives.length === 0)
    add('warn', at(prefix, 'learning_objectives'), 'Chybí výukové cíle (learning_objectives).');

  const sections = doc.sections;
  if (!isUnknownArray(sections) || sections.length === 0) {
    add('error', at(prefix, 'sections'), 'Pole sections musí obsahovat aspoň jednu kapitolu.');
    return;
  }
  counts.sections = sections.length;

  const walk = (arr: unknown[], path: string) => {
    arr.forEach((s, i) => {
      const p = `${path}[${i}]`;
      if (!isObj(s)) {
        add('error', p, 'Kapitola není objekt.');
        return;
      }
      if (!nonEmptyStr(s.title)) add('error', p, 'Kapitola bez názvu (title).');
      if (!nonEmptyStr(s.content) && !(Array.isArray(s.bullet_points) && s.bullet_points.length))
        add('warn', p, 'Kapitola nemá text ani odrážky.');
      if (s.level !== undefined && ![1, 2, 3].includes(Number(s.level)))
        add('warn', p, `level „${s.level}“ mimo rozsah 1–3 — použije se 2.`);
      if (s.callout && !nonEmptyStr(objectValue(s.callout).content))
        add('warn', p, 'Rámeček callout bez obsahu.');
      if (isUnknownArray(s.subsections) && s.subsections.length) walk(s.subsections, `${p}.subsections`);
    });
  };
  walk(sections, at(prefix, 'sections'));

  if (isUnknownArray(doc.review_questions)) {
    counts.review = doc.review_questions.length;
    doc.review_questions.forEach((q, i) => {
      if (!nonEmptyStr(objectValue(q).question) && !nonEmptyStr(objectValue(q).text))
        add('error', at(prefix, `review_questions[${i}]`), 'Kontrolní otázka bez textu.');
    });
  } else {
    add('warn', at(prefix, 'review_questions'), 'Chybí kontrolní otázky.');
  }
}

function validateQuestions(arr: unknown[], add: Add, counts: ValidationReport['counts'], prefix: string) {
  counts.questions = arr.length;

  arr.forEach((q, i) => {
    const p = `${prefix}[${i}]`;
    if (!isObj(q)) {
      add('error', p, 'Úloha není objekt.');
      return;
    }
    if (!nonEmptyStr(q.text) && !nonEmptyStr(q.question))
      add('error', p, 'Úloha bez zadání (text).');

    const rawType = String(q.type || '');
    const type = QUESTION_TYPES.includes(rawType) ? rawType : '';
    if (!rawType) {
      add('warn', p, 'Chybí type — odvodí se z odpovědí.');
    } else if (!type) {
      add(
        'error',
        p,
        `type „${rawType}“ není platný — povolené: ${QUESTION_TYPES.join(', ')}. Napiš jen jednu hodnotu, ne výčet.`
      );
    }

    const options = isUnknownArray(q.options) ? q.options : undefined;

    if (type === 'multiple_choice') {
      if (!options || options.length < 2) add('error', p, 'multiple_choice vyžaduje aspoň 2 options.');
      if (typeof q.correct_index !== 'number')
        add('error', p, 'multiple_choice vyžaduje číselný correct_index.');
      else if (options && (q.correct_index < 0 || q.correct_index >= options.length))
        add('error', p, `correct_index ${q.correct_index} je mimo rozsah 0–${options.length - 1}.`);
    } else if (type === 'multiple_select') {
      if (!options || options.length < 2) add('error', p, 'multiple_select vyžaduje aspoň 2 options.');
      if (!isUnknownArray(q.correct_indices) || q.correct_indices.length === 0)
        add('error', p, 'multiple_select vyžaduje pole correct_indices.');
      else if (options && q.correct_indices.some((n) => typeof n !== 'number' || n < 0 || n >= options.length))
        add('error', p, 'Některý index v correct_indices je mimo rozsah options.');
    } else if (type === 'true_false') {
      if (options) add('warn', p, 'true_false nemá mít options — Studio je zahodí.');
      if (typeof q.correct_answer !== 'string' && typeof q.correct_index !== 'number' && typeof q.correct !== 'boolean')
        add('error', p, 'true_false vyžaduje correct_answer „pravda“/„nepravda“.');
    } else if (type === 'short_answer' || type === 'open_ended') {
      if (!nonEmptyStr(q.correct_answer))
        add('warn', p, 'Otevřená úloha bez klíče správné odpovědi (correct_answer).');
    }

    if (q.points !== undefined && (typeof q.points !== 'number' || q.points <= 0))
      add('warn', p, 'points musí být kladné číslo — použije se 1.');
  });
}
