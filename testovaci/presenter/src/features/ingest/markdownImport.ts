/**
 * Import .md → JSON balíček.
 *
 * Cíl: učitel vloží / nahraje Markdown (typický výstup NotebookLM, Obsidianu
 * nebo prostě ručně psané výpisky) a Studio si z něj samo „rozprášilo“ data
 * do snímků, výpisků a banky úloh.
 *
 * Podporujeme:
 *  - # nadpis            → název materiálu
 *  - ## / ### nadpisy    → kapitoly a podkapitoly (a zároveň snímky)
 *  - odstavce            → výkladový text
 *  - - / * / 1.          → odrážky
 *  - ```jazyk … ```      → blok kódu (bash/sh/console → terminál, mermaid → schéma)
 *  - | tabulky |         → tabulka (GFM)
 *  - ![popis](url)       → obrázek
 *  - > citace            → callout (info / tip / warning / exam podle klíčového slova)
 *  - sekce s „otázky / test / úlohy“ → banka úloh včetně variant a klíče
 */

import { Slide, TableBlock } from '../../core/types/presentation';
import { DocumentSection, QuizQuestion, ReviewQuestion } from '../../core/types/document';
import { createId } from '../../core/utils/ids';

/* ------------------------------------------------------------------ */
/* Tokenizace                                                          */
/* ------------------------------------------------------------------ */

type Token =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'ordered'; items: string[] }
  | { kind: 'code'; language: string; text: string }
  | { kind: 'table'; table: TableBlock }
  | { kind: 'quote'; text: string }
  | { kind: 'image'; url: string; caption?: string };

const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isTableDivider = (line: string) => /^\s*\|[\s:|-]+\|\s*$/.test(line);

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => inline(c.trim()));
}

/** Odstraní citační značky typu [1], [2, 3] nebo [1–3] z Perplexity výstupů. */
export function cleanPerplexityCitations(text: string): string {
  return text
    .replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\()(?=[.,;:!?]|$)/g, '')
    .replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\()/g, '')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Odstraní inline Markdown značky, aby se v PPTX/PDF neobjevovaly hvězdičky. */
function inline(text: string): string {
  return cleanPerplexityCitations(text)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .trim();
}

function tokenize(md: string): Token[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const tokens: Token[] = [];
  let i = 0;

  const flushParagraph = (buf: string[]) => {
    const text = inline(buf.join(' ').trim());
    if (text) tokens.push({ kind: 'paragraph', text });
  };

  let paraBuf: string[] = [];

  while (i < lines.length) {
    const line = lines[i];

    // Blok kódu
    const fence = line.match(/^\s*```+\s*([a-zA-Z0-9+#-]*)\s*$/);
    if (fence) {
      flushParagraph(paraBuf);
      paraBuf = [];
      const language = (fence[1] || 'text').toLowerCase();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```+\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i++;
      }
      i++; // zavírací fence
      tokens.push({ kind: 'code', language, text: body.join('\n') });
      continue;
    }

    // Nadpis
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph(paraBuf);
      paraBuf = [];
      tokens.push({ kind: 'heading', level: heading[1].length, text: inline(heading[2]) });
      i++;
      continue;
    }

    // Vodorovná linka — ignorujeme
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      flushParagraph(paraBuf);
      paraBuf = [];
      i++;
      continue;
    }

    // Tabulka
    if (isTableRow(line) && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      flushParagraph(paraBuf);
      paraBuf = [];
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      tokens.push({ kind: 'table', table: { headers, rows } });
      continue;
    }

    // Samostatný obrázek
    const img = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
    if (img) {
      flushParagraph(paraBuf);
      paraBuf = [];
      tokens.push({ kind: 'image', url: img[2], caption: img[1] || undefined });
      i++;
      continue;
    }

    // Odrážky
    if (/^\s*[-*+]\s+/.test(line)) {
      flushParagraph(paraBuf);
      paraBuf = [];
      const items: string[] = [];
      while (i < lines.length && (/^\s*[-*+]\s+/.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
        if (/^\s*[-*+]\s+/.test(lines[i])) {
          items.push(inline(lines[i].replace(/^\s*[-*+]\s+/, '')));
        } else if (items.length) {
          items[items.length - 1] += ' ' + inline(lines[i].trim());
        }
        i++;
      }
      tokens.push({ kind: 'bullets', items: items.filter(Boolean) });
      continue;
    }

    // Číslovaný seznam
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flushParagraph(paraBuf);
      paraBuf = [];
      const items: string[] = [];
      while (i < lines.length && (/^\s*\d+[.)]\s+/.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
        if (/^\s*\d+[.)]\s+/.test(lines[i])) {
          items.push(inline(lines[i].replace(/^\s*\d+[.)]\s+/, '')));
        } else if (items.length) {
          items[items.length - 1] += ' ' + inline(lines[i].trim());
        }
        i++;
      }
      tokens.push({ kind: 'ordered', items: items.filter(Boolean) });
      continue;
    }

    // Citace / callout
    if (/^\s*>\s?/.test(line)) {
      flushParagraph(paraBuf);
      paraBuf = [];
      const body: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        body.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      tokens.push({ kind: 'quote', text: body.join('\n').trim() });
      continue;
    }

    // Prázdný řádek = konec odstavce
    if (!line.trim()) {
      flushParagraph(paraBuf);
      paraBuf = [];
      i++;
      continue;
    }

    // Řádková metadata hlavičky (Předmět: / Autor:) nesmí splynout do jednoho odstavce
    if (/^\s*(?:\*{1,2})?(?:p[řr]edm[ěe]t|autor)(?:\*{1,2})?\s*:\s*(?:\*{1,2})?/i.test(line)) {
      flushParagraph(paraBuf);
      paraBuf = [];
      const text = inline(line.trim());
      if (text) tokens.push({ kind: 'paragraph', text });
      i++;
      continue;
    }

    paraBuf.push(line.trim());
    i++;
  }

  flushParagraph(paraBuf);
  return tokens;
}

/* ------------------------------------------------------------------ */
/* Pomocné rozpoznávání                                                */
/* ------------------------------------------------------------------ */

const TERMINAL_LANGS = ['bash', 'sh', 'shell', 'zsh', 'console', 'terminal', 'cmd', 'powershell'];

/**
 * Nadpisy porovnáváme bez diakritiky — učitel i model klidně napíše
 * „Otazky“, „Ulohy“ nebo „Zkouska“ a materiál se musí rozpoznat stejně.
 */
function foldDiacritics(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Nadpisy poznáváme podle začátku, ne podle výskytu kdekoli — jinak by se
 * kapitola „Testování sítě“ omylem stala bankou úloh.
 */
const QUESTION_HEADINGS: RegExp[] = [
  /^(kontrolni|testove|opakovaci|prakticke)?\s*(otazky|otazka)\b/,
  /^(kontrolni|testove|opakovaci|prakticke)?\s*(ulohy|uloha)\b/,
  /^banka\s+uloh\b/,
  /^test\b/,
  /^testy\b/,
  /^quiz\b/,
  /^opakovani\b/,
  /^procvicovani\b/,
  /^cviceni\b/,
  /^zkous\w*\b/,
  /^prover\w*\b/,
  /^k\s+zamysleni\b/,
];

const SOURCES_HEADINGS: RegExp[] = [
  /^zdroj\w*\b/,
  /^pouzit\w*\s+(zdroj|literatur)\w*\b/,
  /^literatur\w*\b/,
  /^reference\b/,
  /^sources?\b/,
  /^bibliograf\w*\b/,
  /^doporucen\w*\s+(zdroj|literatur)\w*\b/,
];

const isQuestionHeading = (text: string) => {
  const folded = foldDiacritics(text).trim();
  const withoutNum = folded.replace(/^(\d+|[ivx]+)[.)\s:-]+/i, '').trim();
  return QUESTION_HEADINGS.some((re) => re.test(folded) || re.test(withoutNum));
};

const isSourcesHeading = (text: string) => {
  const folded = foldDiacritics(text).trim();
  return SOURCES_HEADINGS.some((re) => re.test(folded));
};

function calloutTypeFromText(text: string): { type: 'info' | 'warning' | 'tip' | 'exam' | 'success'; title: string; content: string } {
  const flat = text.replace(/^\[!(\w+)\]\s*/i, '');
  const marker = text.match(/^\[!(\w+)\]/i)?.[1]?.toLowerCase() || '';
  const lower = (marker + ' ' + flat).toLowerCase();

  let type: 'info' | 'warning' | 'tip' | 'exam' | 'success' = 'info';
  let title = 'Poznámka';

  if (/matur|zkoušk|exam|u zkoušky/.test(lower)) {
    type = 'exam';
    title = 'K maturitě';
  } else if (/pozor|varov|warning|caution|nebezpeč|chyb/.test(lower)) {
    type = 'warning';
    title = 'Pozor';
  } else if (/tip|rada|doporuč|hint/.test(lower)) {
    type = 'tip';
    title = 'Tip';
  } else if (/hotovo|success|správn|shrnut/.test(lower)) {
    type = 'success';
    title = 'Shrnutí';
  }

  // „**Tip:** obsah“ → title = Tip, content = obsah
  const labelled = flat.match(/^\s*(?:\*\*)?([^:*\n]{2,28})(?:\*\*)?\s*:\s*([\s\S]+)$/);
  if (labelled) {
    return { type, title: inline(labelled[1]), content: inline(labelled[2]) };
  }
  return { type, title, content: inline(flat) };
}

/** Vytáhne otázky z tokenů sekce „Otázky / Test“. */
function parseQuestions(tokens: Token[], startIndex: number): { questions: QuizQuestion[]; consumed: number } {
  const questions: QuizQuestion[] = [];
  let idx = startIndex;
  const answerKey = new Map<number, string>();

  const pushQuestion = (rawText: string, options: string[], marked: number[], explicit?: string) => {
    const text = inline(rawText).replace(/^\d+[.)]\s*/, '').trim();
    if (!text) return;

    const num = questions.length + 1;
    const cleanOptions = options.map((o) =>
      inline(o)
        .replace(/^\s*[-*+•]\s*/, '')
        .replace(/^\s*\[[ xX]\]\s*/, '')
        .replace(/^\s*[a-eA-E][).]\s*/, '')
        .trim()
    );

    const q: QuizQuestion = { id: `q-${num}`, text, type: 'open_ended', points: 1 };

    const looksTrueFalse =
      cleanOptions.length === 2 &&
      cleanOptions.every((o) => /^(pravda|nepravda|ano|ne|true|false)$/i.test(o));

    if (looksTrueFalse) {
      q.type = 'true_false';
      const trueIdx = cleanOptions.findIndex((o) => /^(pravda|ano|true)$/i.test(o));
      const correct = marked.length ? marked[0] : -1;
      q.correct_answer = correct === -1 || correct === trueIdx ? 'true' : 'false';
    } else if (cleanOptions.length >= 2) {
      q.options = cleanOptions;
      if (marked.length > 1) {
        q.type = 'multiple_select';
        q.correct_indices = marked;
      } else {
        q.type = 'multiple_choice';
        q.correct_index = marked.length ? marked[0] : 0;
      }
    } else if (explicit) {
      q.type = 'short_answer';
      q.correct_answer = explicit;
    }

    if (explicit) q.feedback = explicit;
    questions.push(q);
  };

  while (idx < tokens.length) {
    const t = tokens[idx];

    // Nadpis nižší nebo stejné úrovně ukončuje blok otázek (kromě „Klíč“)
    if (t.kind === 'heading') {
      if (/klíč|řešení|odpověd|answer/i.test(t.text)) {
        idx++;
        continue;
      }
      break;
    }

    if (t.kind === 'ordered') {
      for (const rawItem of t.items) {
        // Klíč zapsaný uvnitř položky („- Správně: a“) vytáhneme zvlášť,
        // jinak by se přilepil k textu poslední varianty.
        let item = rawItem;
        const folded = foldDiacritics(item);
        const inlineKey = folded.match(
          /[-–•]?\s*(?:spravn\w*(?:\s+odpoved\w*)?|odpoved\w*|reseni|answer|key)\s*[:.]\s*([^\n]+?)\s*$/
        );
        if (inlineKey && typeof inlineKey.index === 'number') {
          const keyValue = item.slice(inlineKey.index + inlineKey[0].length - inlineKey[1].length).trim();
          item = item.slice(0, inlineKey.index).trim();
          answerKey.set(questions.length + 1, keyValue);
        }

        // GFM checklisty (- [x] / - [ ]) v pokračování číslované otázky
        if (/[-*+•]\s*\[[ xX]\]/.test(item)) {
          const parts = item.split(/\s+[-*+•]\s*\[[ xX]\]\s*/);
          if (parts.length > 1) {
            const markers = [...item.matchAll(/\s+[-*+•]\s*\[([ xX])\]\s*/g)];
            const marked: number[] = [];
            markers.forEach((m, i2) => {
              if (/[xX]/.test(m[1])) marked.push(i2);
            });
            let explanation: string | undefined;
            const opts = parts.slice(1).map((opt) => {
              let cleaned = opt.trim();
              const expMatch = cleaned.match(
                /[-–•]?\s*(\*)?(?:vysv[eě]tlen[ií]|explanation|feedback|n[aá]pov[eě]d[a-z]*)\s*[:.]\s*\*?\s*([^\n]+)/i
              );
              if (expMatch && typeof expMatch.index === 'number') {
                let rawExp = expMatch[2].trim();
                if (expMatch[1] && rawExp.endsWith('*')) {
                  rawExp = rawExp.slice(0, -1).trim();
                }
                explanation = rawExp;
                cleaned = cleaned.slice(0, expMatch.index).trim();
              }
              return cleaned;
            });
            pushQuestion(parts[0], opts, marked, explanation);
            continue;
          }
        }

        // Varianty na jednom řádku: „Co je RAM? a) … b) … c) …“
        const parts = item.split(/(?=\s[a-eA-E][).]\s)/);
        if (parts.length > 2) {
          const marked: number[] = [];
          const opts = parts.slice(1).map((p, i2) => {
            if (/\*\*|\[x\]/i.test(p)) marked.push(i2);
            return p;
          });
          pushQuestion(parts[0], opts, marked);
        } else {
          pushQuestion(item, [], []);
        }
      }
      idx++;
      continue;
    }

    if (t.kind === 'paragraph') {
      // „Správně: b“ / „Odpověď 3: C“
      const key = foldDiacritics(t.text).match(
        /^(?:spravn\w*(?:\s+odpoved\w*)?|odpoved\w*|reseni|answer|key)\s*(\d+)?\s*[:.]\s*(.+)$/
      );
      if (key) {
        const target = key[1] ? Number(key[1]) : questions.length;
        answerKey.set(target, key[2].trim());
        idx++;
        continue;
      }

      // Zadání otázky jako odstavec + odrážky na dalším tokenu
      const next = tokens[idx + 1];
      if (next && next.kind === 'bullets') {
        const marked: number[] = [];
        next.items.forEach((o, i2) => {
          if (/\*\*|\[x\]|✔|✓/i.test(o) || /^\s*\[x\]/i.test(o)) marked.push(i2);
        });
        pushQuestion(t.text, next.items, marked);
        idx += 2;
        continue;
      }

      if (/[?]\s*$/.test(t.text)) {
        pushQuestion(t.text, [], []);
      }
      idx++;
      continue;
    }

    idx++;
  }

  // Doplnění klíče („Správně: b“ → correct_index 1)
  answerKey.forEach((value, questionNumber) => {
    const q = questions[questionNumber - 1];
    if (!q) return;
    const letter = value.trim().match(/^([a-eA-E])\b/);
    if (letter && q.options?.length) {
      const i2 = letter[1].toLowerCase().charCodeAt(0) - 97;
      if (i2 >= 0 && i2 < q.options.length) {
        q.type = 'multiple_choice';
        q.correct_index = i2;
        return;
      }
    }
    if (/^(pravda|ano|true)$/i.test(value.trim())) {
      q.type = 'true_false';
      q.correct_answer = 'true';
      return;
    }
    if (/^(nepravda|ne|false)$/i.test(value.trim())) {
      q.type = 'true_false';
      q.correct_answer = 'false';
      return;
    }
    if (!q.options?.length) {
      q.type = 'short_answer';
      q.correct_answer = inline(value);
    }
  });

  return { questions, consumed: idx - startIndex };
}

/* ------------------------------------------------------------------ */
/* Hlavní převod                                                       */
/* ------------------------------------------------------------------ */

export interface MarkdownImportResult {
  /** JSON ve tvaru spse-studio/v1 — připravený k vložení do Studia. */
  bundle: Record<string, unknown>;
  stats: {
    sections: number;
    slides: number;
    questions: number;
    tables: number;
    codeBlocks: number;
    images: number;
    sources: number;
  };
}

export function markdownToBundle(
  markdown: string,
  opts: { subject?: string; author?: string } = {}
): MarkdownImportResult {
  const tokens = tokenize(markdown);

  let title = '';
  let summary = '';
  let detectedSubject = '';
  let detectedAuthor = '';
  const objectives: string[] = [];
  const sections: DocumentSection[] = [];
  const slides: Slide[] = [];
  let questions: QuizQuestion[] = [];
  const reviewQuestions: ReviewQuestion[] = [];
  const sources: { title: string; url?: string }[] = [];

  const stats = { sections: 0, slides: 0, questions: 0, tables: 0, codeBlocks: 0, images: 0, sources: 0 };

  let current: DocumentSection | null = null;
  let currentSlide: Slide | null = null;
  let mode: 'body' | 'sources' = 'body';

  const openSection = (headingText: string, level: number): { sec: DocumentSection; slide: Slide } => {
    const secIdx = sections.length + 1;
    current = {
      id: `sec-${secIdx}`,
      title: headingText,
      level: (Math.min(Math.max(level - 1, 1), 3) as 1 | 2 | 3),
      content: '',
      bullet_points: [],
    };
    sections.push(current);

    currentSlide = {
      id: `slide-${secIdx}`,
      title: headingText,
      type: 'theory',
      content: { bullet_points: [] },
    };
    slides.push(currentSlide);
    return { sec: current, slide: currentSlide };
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    if (t.kind === 'heading') {
      if (t.level === 1 && !title) {
        title = t.text;
        continue;
      }

      if (isQuestionHeading(t.text)) {
        const res = parseQuestions(tokens, i + 1);
        if (res.questions.length) {
          questions = questions.concat(res.questions);
          res.questions.forEach((q, qi) => {
            let answer: string | undefined;
            if (q.type === 'multiple_choice' && q.options && q.correct_index !== undefined) {
              answer = q.options[q.correct_index];
            } else if (
              q.type === 'multiple_select' &&
              q.options &&
              Array.isArray(q.correct_indices) &&
              q.correct_indices.length
            ) {
              answer = q.correct_indices.map((idx) => q.options![idx]).filter(Boolean).join(', ');
            } else {
              answer = q.correct_answer;
            }
            reviewQuestions.push({
              id: `rq-${reviewQuestions.length + qi + 1}`,
              question: q.text,
              answer,
              difficulty: 'medium',
              category: 'teorie',
            });
          });
          i += res.consumed;
          current = null;
          currentSlide = null;
          continue;
        }
      }

      if (isSourcesHeading(t.text)) {
        mode = 'sources';
        current = null;
        currentSlide = null;
        continue;
      }

      if (/^(shrnuti|souhrn|abstrakt|anotace|summary)\b/.test(foldDiacritics(t.text))) {
        const next = tokens[i + 1];
        if (next?.kind === 'paragraph') {
          summary = next.text;
          i++;
          continue;
        }
      }

      if (/^(cile|vyukove cile|learning objectives|co se naucis|vzdelavaci cile)/.test(foldDiacritics(t.text))) {
        const next = tokens[i + 1];
        if (next?.kind === 'bullets' || next?.kind === 'ordered') {
          objectives.push(...next.items);
          i++;
          continue;
        }
      }

      mode = 'body';
      openSection(t.text, t.level);
      continue;
    }

    if (mode === 'sources') {
      if (t.kind === 'bullets' || t.kind === 'ordered') {
        t.items.forEach((item) => {
          const url = item.match(/(https?:\/\/\S+)/)?.[1];
          sources.push({ title: item.replace(/\s*\(?https?:\/\/\S+\)?/, '').trim() || item, url });
        });
      } else if (t.kind === 'paragraph') {
        const url = t.text.match(/(https?:\/\/\S+)/)?.[1];
        sources.push({ title: t.text.replace(/\s*\(?https?:\/\/\S+\)?/, '').trim() || t.text, url });
      }
      continue;
    }

    // Obsah bez nadpisu → úvodní shrnutí / metadata
    if (!current) {
      if (t.kind === 'paragraph') {
        const subjMatch = t.text.match(/^p[řr]edm[eě]t\s*:\s*(.+)$/i);
        const authMatch = t.text.match(/^autor\s*:\s*(.+)$/i);
        if (subjMatch) {
          if (!opts.subject) detectedSubject = subjMatch[1].trim();
          continue;
        }
        if (authMatch) {
          if (!opts.author) detectedAuthor = authMatch[1].trim();
          continue;
        }
        summary = summary ? `${summary}\n\n${t.text}` : t.text;
        continue;
      }
      if (t.kind === 'bullets' && !objectives.length) {
        objectives.push(...t.items);
        continue;
      }
      const opened = openSection(title || 'Úvod', 2);
      current = opened.sec;
      currentSlide = opened.slide;
    }

    const sec: DocumentSection = current!;
    const slide: Slide = currentSlide!;

    switch (t.kind) {
      case 'paragraph': {
        sec.content = sec.content ? `${sec.content}\n\n${t.text}` : t.text;
        // Prezentace potřebuje odrážky — z odstavce uděláme krátké body,
        // aby kapitola nezmizela jen proto, že byla napsaná jako text.
        const sentences = t.text
          .split(/(?<=[.!?])\s+(?=[A-ZÁ-Ž])/)
          .map((x) => x.trim())
          .filter((x) => x.length > 2);
        const asBullets = (sentences.length ? sentences : [t.text]).slice(0, 6);
        slide.content.bullet_points = [...(slide.content.bullet_points || []), ...asBullets];
        break;
      }

      case 'bullets':
      case 'ordered':
        sec.bullet_points = [...(sec.bullet_points || []), ...t.items];
        slide.content.bullet_points = [...(slide.content.bullet_points || []), ...t.items];
        break;

      case 'code': {
        stats.codeBlocks++;
        if (t.language === 'mermaid') {
          sec.mermaid_diagram = t.text;
          if (!slide.content.mermaid_diagram) {
            slide.content.mermaid_diagram = t.text;
            slide.type = 'network_topology';
          }
        } else if (TERMINAL_LANGS.includes(t.language)) {
          const lines = t.text.split('\n');
          const cmdLine = lines.find((l) => /^\s*[$#>]\s+/.test(l));
          const command = cmdLine ? cmdLine.replace(/^\s*[$#>]\s+/, '') : lines[0] || '';
          const output = (cmdLine
            ? lines.slice(lines.indexOf(cmdLine) + 1)
            : lines.slice(1)
          )
            .join('\n')
            .trim();
          const terminal = { command, output };
          if (!sec.terminal) sec.terminal = terminal;
          if (!slide.content.terminal) {
            slide.content.terminal = terminal;
            slide.type = 'terminal_output';
          }
        } else {
          const code = { language: t.language || 'text', snippet: t.text };
          if (!sec.code) sec.code = code;
          if (!slide.content.code) {
            slide.content.code = code;
            slide.type = 'code_walkthrough';
          }
        }
        break;
      }

      case 'table':
        stats.tables++;
        if (!sec.table) sec.table = t.table;
        if (!slide.content.table) {
          slide.content.table = t.table;
          slide.type = 'table';
        }
        break;

      case 'image':
        stats.images++;
        slide.content.images = [...(slide.content.images || []), { url: t.url, caption: t.caption }];
        if (!slide.content.bullet_points?.length && !slide.content.code) slide.type = 'image';
        sec.content = sec.content
          ? `${sec.content}\n\n![${t.caption || ''}](${t.url})`
          : `![${t.caption || ''}](${t.url})`;
        break;

      case 'quote':
        if (!sec.callout) sec.callout = calloutTypeFromText(t.text);
        break;
    }
  }

  // Snímky bez jakéhokoli obsahu vyhodíme
  const usableSlides = slides.filter(
    (s) =>
      (s.content.bullet_points && s.content.bullet_points.length) ||
      s.content.code ||
      s.content.terminal ||
      s.content.mermaid_diagram ||
      s.content.table ||
      (s.content.images && s.content.images.length)
  );

  // Kapitoly bez textu i odrážek nemají smysl
  const usableSections = sections.filter(
    (s) => s.content.trim() || (s.bullet_points && s.bullet_points.length) || s.code || s.table || s.terminal
  );

  stats.sections = usableSections.length;
  stats.slides = usableSlides.length;
  stats.questions = questions.length;
  stats.sources = sources.length;

  const finalTitle = title || usableSections[0]?.title || 'Importovaný materiál';
  const subject = opts.subject || detectedSubject || 'Operační systémy a počítačové sítě';
  const author = opts.author || detectedAuthor || 'Ing. Filip Hanel';

  const bundle: Record<string, unknown> = {
    schema: 'spse-studio/v1',
    meta: { topic: finalTitle, subject, author, source: 'markdown-import' },
    slides: usableSlides.map((s, i) => ({ ...s, id: `slide-${i + 1}` })),
    document: {
      id: createId('doc'),
      title: finalTitle,
      subject,
      author,
      school: 'VOŠ a SPŠE Františka Křižíka',
      date: new Date().toLocaleDateString('cs-CZ'),
      tags: [subject],
      summary: summary || `Studijní materiál k tématu ${finalTitle}.`,
      learning_objectives: objectives,
      sections: usableSections,
      review_questions: reviewQuestions,
    },
    quiz_bank: questions,
  };

  if (sources.length) bundle.sources = sources;

  return { bundle, stats };
}

/** Krátký lidský popis toho, co se z Markdownu vytáhlo. */
export function describeImport(stats: MarkdownImportResult['stats']): string {
  const parts: string[] = [];
  if (stats.slides) parts.push(`${stats.slides} snímků`);
  if (stats.sections) parts.push(`${stats.sections} kapitol`);
  if (stats.questions) parts.push(`${stats.questions} otázek`);
  if (stats.tables) parts.push(`${stats.tables}× tabulka`);
  if (stats.codeBlocks) parts.push(`${stats.codeBlocks}× kód`);
  if (stats.images) parts.push(`${stats.images}× obrázek`);
  if (stats.sources) parts.push(`${stats.sources} zdrojů`);
  return parts.length ? `Z Markdownu jsem vytáhl ${parts.join(', ')}.` : 'V Markdownu jsem nenašel použitelný obsah.';
}
