/**
 * Markdown AST pipeline postavená na `unified` + `remark-parse` + `remark-gfm`.
 *
 * Nahrazuje křehkou řádkovou tokenizaci:
 *  - Zachovává hierarchii H1 → H2 → H3 (`DocumentSection.children`)
 *  - Deduplikuje inline odkazy do `SourceMaterial.citations` (0 surových URL ve slidech)
 *  - Klasifikuje `code` (shebang / >= 6 řádků) vs. `terminal` (prompt / < 6 řádků)
 *  - Generuje víceblokové snímky (`primaryBlocks` + `secondaryBlocks`, `split_2col`)
 *  - Stránkuje tabulky s > 6 datovými řádky na 1/2, 2/2 se zopakovanou hlavičkou
 *  - Odděluje klíč odpovědí (`answerKey`) u inline Q&A bez prozrazení v zadání
 */

import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';

const MD_AST_PROCESSOR = unified().use(remarkParse).use(remarkGfm).freeze();
import type {
  Blockquote,
  Code,
  Heading,
  Image,
  Link,
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Table,
} from 'mdast';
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
} from '../../core/types/content';
import type {
  DocumentSection as LegacyDocumentSection,
  QuizQuestion as LegacyQuizQuestion,
  ReviewQuestion,
} from '../../core/types/document';
import type { Slide as LegacySlide } from '../../core/types/presentation';
import {
  canonicalQuizQuestionToLegacy,
  canonicalSectionToLegacy,
  canonicalSlideToLegacy,
  createSyncMetadata,
} from '../../core/types/legacy';
import { createId, createUuid } from '../../core/utils/ids';
import { escapeHtml } from '../../core/utils/html';
import { safeWebUrl } from '../../core/utils/sanitizer';
import { detectSubjectTheme } from '../../shared/theme/subjectTheme';

function applyOutsideInlineCode(text: string, fn: (segment: string) => string): string {
  if (!text.includes('`')) return fn(text);
  return text
    .split(/(`[^`]+`)/g)
    .map((part, idx) => (idx % 2 === 1 ? part : fn(part)))
    .join('');
}

/** Odstraní citační značky typu [1], [2, 3] nebo [1–3] z Perplexity výstupů. */
export function cleanPerplexityCitations(text: string): string {
  return applyOutsideInlineCode(text, (segment) =>
    segment
      .replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\()(?=[.,;:!?]|$)/g, '')
      .replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\()/g, '')
      .replace(/\s+([.,;:!?])/g, '$1')
      .replace(/\s{2,}/g, ' ')
  ).trim();
}

function foldDiacritics(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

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

export function isQuestionHeading(text: string): boolean {
  const folded = foldDiacritics(text).trim();
  const withoutNum = folded.replace(/^(\d+|[ivx]+)[.)\s:-]+/i, '').trim();
  return QUESTION_HEADINGS.some((re) => re.test(folded) || re.test(withoutNum));
}

export function isSourcesHeading(text: string): boolean {
  const folded = foldDiacritics(text).trim();
  const withoutNum = folded.replace(/^(\d+|[ivx]+)[.)\s:-]+/i, '').trim();
  return SOURCES_HEADINGS.some((re) => re.test(folded) || re.test(withoutNum));
}

/* ------------------------------------------------------------------ */
/* Citation Registry                                                   */
/* ------------------------------------------------------------------ */

export class CitationRegistry {
  private readonly byUrl = new Map<string, { citation: SourceCitation; index: number }>();
  private readonly list: SourceCitation[] = [];
  public linksExtracted = 0;

  register(label: string, rawUrl: string): number | null {
    const safe = safeWebUrl(rawUrl.trim());
    if (!safe) return null;
    this.linksExtracted += 1;

    const normalizedKey = safe.replace(/#.*$/, '');
    const existing = this.byUrl.get(normalizedKey);
    if (existing) {
      return existing.index;
    }

    const index = this.list.length + 1;
    const citation: SourceCitation = {
      id: `cit-${index}`,
      label: buildCitationLabel(label, safe),
      url: safe,
      locator: buildCitationLocator(safe),
      kind: classifyCitationKind(safe),
    };
    this.list.push(citation);
    this.byUrl.set(normalizedKey, { citation, index });
    return index;
  }

  addStandalone(citation: Omit<SourceCitation, 'id'>): number {
    if (citation.url) {
      const normalized = citation.url.replace(/#.*$/, '');
      const existing = this.byUrl.get(normalized);
      if (existing) return existing.index;
    }
    const index = this.list.length + 1;
    const item: SourceCitation = {
      id: `cit-${index}`,
      ...citation,
    };
    this.list.push(item);
    if (citation.url) {
      this.byUrl.set(citation.url.replace(/#.*$/, ''), { citation: item, index });
    }
    return index;
  }

  getAll(): SourceCitation[] {
    return this.list;
  }
}

function classifyCitationKind(url: string): SourceCitation['kind'] {
  const lower = url.toLowerCase();
  if (lower.includes('man7.org') || lower.includes('/man/')) return 'manpage';
  if (lower.includes('rfc-editor.org') || lower.includes('ietf.org/rfc')) return 'rfc';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'video';
  if (
    lower.includes('gnu.org') ||
    lower.includes('wiki.') ||
    lower.includes('docs.') ||
    lower.includes('nist.gov') ||
    lower.includes('/manual/') ||
    lower.includes('/docs/')
  ) {
    return 'docs';
  }
  return 'web';
}

function buildCitationLocator(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    return segments.length > 0 ? segments[segments.length - 1] : parsed.hostname;
  } catch {
    return undefined;
  }
}

function isDomainTagLabel(label: string, url: string): boolean {
  const clean = label.trim().toLowerCase().replace(/^www\./, '');
  if (!clean) return true;
  if (/^\[\d+\]$/.test(clean) || /^\d+$/.test(clean)) return true;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    if (host === clean || host.startsWith(`${clean}.`) || clean.startsWith(`${host.split('.')[0]}`)) {
      return clean.split(/\s+/).length <= 2 && clean.length <= 28;
    }
  } catch {
    // ignore invalid URL
  }
  return false;
}

function buildCitationLabel(rawLabel: string, url: string): string {
  const cleanLabel = rawLabel.trim();
  const locator = buildCitationLocator(url);
  if (!cleanLabel || isDomainTagLabel(cleanLabel, url)) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, '');
      return locator && locator !== host ? `${host} (${locator})` : host;
    } catch {
      return cleanLabel || url;
    }
  }
  return cleanLabel;
}

/* ------------------------------------------------------------------ */
/* Phrasing Rendering                                                  */
/* ------------------------------------------------------------------ */

function phrasingPlainText(nodes: PhrasingContent[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return node.value;
        case 'inlineCode':
          return node.value;
        case 'break':
          return ' ';
        case 'strong':
        case 'emphasis':
        case 'delete':
        case 'link':
          return phrasingPlainText(node.children);
        case 'image':
          return node.alt || '';
        default:
          return '';
      }
    })
    .join('');
}

function cleanupPunctuationSpacing(text: string): string {
  return applyOutsideInlineCode(cleanPerplexityCitations(text), (segment) =>
    segment
      .replace(/\s+([.,;:!?])/g, '$1')
      .replace(/[ \t]{2,}/g, ' ')
  ).trim();
}

function renderPhrasingForDocument(nodes: PhrasingContent[], registry: CitationRegistry): string {
  const parts = nodes.map((node): string => {
    switch (node.type) {
      case 'text':
        return cleanPerplexityCitationsKeepPunct(node.value);
      case 'inlineCode':
        return `\`${node.value}\``;
      case 'break':
        return ' ';
      case 'strong':
        return `**${renderPhrasingForDocument(node.children, registry)}**`;
      case 'emphasis':
        return `*${renderPhrasingForDocument(node.children, registry)}*`;
      case 'delete':
        return renderPhrasingForDocument(node.children, registry);
      case 'link': {
        const label = phrasingPlainText(node.children).trim();
        const citIndex = registry.register(label, node.url);
        if (citIndex === null) return label;
        if (isDomainTagLabel(label, node.url)) {
          return `[${citIndex}]`;
        }
        return `${label} [${citIndex}]`;
      }
      case 'image':
        return node.alt || '';
      default:
        return '';
    }
  });
  return cleanupPunctuationSpacing(parts.join(''));
}

function renderPhrasingForSlide(
  nodes: PhrasingContent[],
  registry: CitationRegistry,
  allowHtml = true
): string {
  const parts = nodes.map((node): string => {
    switch (node.type) {
      case 'text':
        return cleanPerplexityCitationsKeepPunct(node.value);
      case 'inlineCode':
        return allowHtml ? `<code>${escapeHtml(node.value)}</code>` : node.value;
      case 'break':
        return ' ';
      case 'strong': {
        const inner = renderPhrasingForSlide(node.children, registry, allowHtml);
        return allowHtml ? `<strong>${inner}</strong>` : inner;
      }
      case 'emphasis': {
        const inner = renderPhrasingForSlide(node.children, registry, allowHtml);
        return allowHtml ? `<em>${inner}</em>` : inner;
      }
      case 'delete':
        return renderPhrasingForSlide(node.children, registry, allowHtml);
      case 'link': {
        const label = phrasingPlainText(node.children).trim();
        registry.register(label, node.url);
        if (isDomainTagLabel(label, node.url)) {
          return '';
        }
        return label;
      }
      case 'image':
        return node.alt || '';
      default:
        return '';
    }
  });
  return cleanupPunctuationSpacing(parts.join(''));
}

function cleanPerplexityCitationsKeepPunct(text: string): string {
  return text
    .replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\()(?=[.,;:!?]|$)/g, '')
    .replace(/\s*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\()/g, '');
}

function stripMarkdownMarkupToPlain(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*\w])\*(\S(?:[^*]*?\S)?)\*/g, '$1$2')
    .trim();
}

/* ------------------------------------------------------------------ */
/* Code vs Terminal Classification                                     */
/* ------------------------------------------------------------------ */

const TERMINAL_LANGS = new Set([
  'bash',
  'sh',
  'shell',
  'zsh',
  'console',
  'terminal',
  'cmd',
  'powershell',
]);

const PROMPT_LINE_RE = /^([\w.-]+@[\w.-]+:[^$#\n]*[$#]|[$#>])\s+(.+)$/;
const SHEBANG_RE = /^\s*#!\s*\/\S+/;

export function classifyCodeBlock(
  node: Code,
  precedingText?: string
):
  | { kind: 'mermaid'; code: string }
  | { kind: 'terminal'; prompt?: string; command: string; output: string }
  | { kind: 'code'; language: string; filename?: string; snippet: string } {
  const lang = (node.lang || 'text').trim().toLowerCase();
  const value = node.value || '';

  if (lang === 'mermaid') {
    return { kind: 'mermaid', code: value };
  }

  const rawLines = value.split('\n');
  const nonEmptyLines = rawLines.filter((l) => l.trim().length > 0);
  const firstNonEmpty = nonEmptyLines[0] || '';
  const promptMatch = firstNonEmpty.match(PROMPT_LINE_RE);

  // Explicit shebang -> always syntax-highlighted source code
  if (SHEBANG_RE.test(value)) {
    const filename = extractFilenameHint(precedingText);
    return {
      kind: 'code',
      language: lang === 'text' ? 'bash' : lang,
      ...(filename ? { filename } : {}),
      snippet: value,
    };
  }

  const isShellScriptLang = lang === 'bash' || lang === 'sh' || lang === 'zsh';
  const effectivePromptMatch =
    promptMatch && !(isShellScriptLang && promptMatch[1].trim() === '#')
      ? promptMatch
      : null;

  // Explicit terminal prompt (including `lang=text` with `student@lab:~/bash-lab$ ls -lah`)
  if (effectivePromptMatch) {
    const promptIdx = rawLines.indexOf(firstNonEmpty);
    const output = rawLines.slice(promptIdx + 1).join('\n').trimEnd();
    return {
      kind: 'terminal',
      prompt: effectivePromptMatch[1].trim(),
      command: effectivePromptMatch[2].trim(),
      output,
    };
  }

  // Short interactive shell snippets (< 6 non-empty lines)
  if (TERMINAL_LANGS.has(lang) && nonEmptyLines.length < 6) {
    return {
      kind: 'terminal',
      command: rawLines[0] || '',
      output: rawLines.slice(1).join('\n').trimEnd(),
    };
  }

  const filename = extractFilenameHint(precedingText);
  return {
    kind: 'code',
    language: lang || 'text',
    ...(filename ? { filename } : {}),
    snippet: value,
  };
}

function extractFilenameHint(precedingText?: string): string | undefined {
  if (!precedingText) return undefined;
  const backtickFile = precedingText.match(
    /`([\w.-]+\.(?:sh|bash|py|js|ts|tsx|c|cpp|h|conf|cfg|yaml|yml|json|ini))`/i
  );
  if (backtickFile) return backtickFile[1];
  const bareFile = precedingText.match(
    /\b([\w.-]+\.(?:sh|bash|py|js|ts|tsx|c|cpp|h|conf|cfg|yaml|yml|json|ini))\b/i
  );
  return bareFile?.[1];
}

/* ------------------------------------------------------------------ */
/* Table Pagination                                                    */
/* ------------------------------------------------------------------ */

export function paginateTableRows(
  headers: string[],
  rows: string[][],
  maxRows = 6
): Array<{ headers: string[]; rows: string[][]; pageIndex: number; pageTotal: number }> {
  if (rows.length <= maxRows) {
    return [{ headers: [...headers], rows: rows.map((r) => [...r]), pageIndex: 1, pageTotal: 1 }];
  }

  const pageTotal = rows.length === maxRows * 2 + 1 ? 2 : Math.ceil(rows.length / maxRows);
  const baseSize = Math.floor(rows.length / pageTotal);
  const remainder = rows.length % pageTotal;

  const pages: Array<{ headers: string[]; rows: string[][]; pageIndex: number; pageTotal: number }> = [];
  let cursor = 0;
  for (let p = 0; p < pageTotal; p++) {
    const size = baseSize + (p < remainder ? 1 : 0);
    const slice = rows.slice(cursor, cursor + size).map((r) => [...r]);
    cursor += size;
    pages.push({
      headers: [...headers],
      rows: slice,
      pageIndex: p + 1,
      pageTotal,
    });
  }
  return pages;
}

/* ------------------------------------------------------------------ */
/* Callout Classification                                              */
/* ------------------------------------------------------------------ */

function extractBlockquoteText(node: Blockquote): string {
  const lines: string[] = [];
  for (const child of node.children) {
    if (child.type === 'paragraph') {
      lines.push(phrasingPlainText(child.children));
    } else if (child.type === 'blockquote') {
      lines.push(extractBlockquoteText(child));
    } else if (child.type === 'list') {
      for (const item of child.children) {
        const firstPara = item.children.find((c): c is Paragraph => c.type === 'paragraph');
        if (firstPara) lines.push(phrasingPlainText(firstPara.children));
      }
    }
  }
  return lines.join('\n').trim();
}

function classifyCallout(rawText: string): {
  variant: 'info' | 'warning' | 'tip' | 'exam' | 'success';
  title: string;
  markdown: string;
} {
  const flat = rawText.replace(/^\[!(\w+)\]\s*/i, '');
  const marker = rawText.match(/^\[!(\w+)\]/i)?.[1]?.toLowerCase() || '';
  const lower = `${marker} ${flat}`.toLowerCase();

  let variant: 'info' | 'warning' | 'tip' | 'exam' | 'success' = 'info';
  let title = 'Poznámka';

  if (/matur|zkoušk|exam|u zkoušky/.test(lower)) {
    variant = 'exam';
    title = 'K maturitě';
  } else if (/pozor|varov|warning|caution|nebezpeč|chyb/.test(lower)) {
    variant = 'warning';
    title = 'Pozor';
  } else if (/tip|rada|doporuč|hint/.test(lower)) {
    variant = 'tip';
    title = 'Tip';
  } else if (/hotovo|success|správn|shrnut/.test(lower)) {
    variant = 'success';
    title = 'Shrnutí';
  }

  const labelled = flat.match(/^\s*(?:\*\*)?([^:*\n]{2,28})(?:\*\*)?\s*:\s*([\s\S]+)$/);
  if (labelled) {
    return {
      variant,
      title: stripMarkdownMarkupToPlain(labelled[1]),
      markdown: cleanPerplexityCitations(labelled[2]),
    };
  }
  return {
    variant,
    title,
    markdown: cleanPerplexityCitations(flat),
  };
}

/* ------------------------------------------------------------------ */
/* AST Quiz Parser (Strict AnswerKey Separation)                       */
/* ------------------------------------------------------------------ */

function splitPhrasingAtQuestionMark(
  nodes: PhrasingContent[],
  registry: CitationRegistry
): { prompt: string; expectedAnswer?: string } {
  // 1. Bold prompt prefix: `**Co určuje `/bin/sh`?** Odpověď...`
  if (nodes.length > 0 && nodes[0].type === 'strong') {
    const strongPlain = phrasingPlainText(nodes[0].children);
    const qMarkIdx = strongPlain.indexOf('?');
    if (qMarkIdx !== -1) {
      const prompt = cleanupPunctuationSpacing(
        renderPhrasingForDocument([nodes[0]], registry).replace(/^\*\*|\*\*$/g, '')
      );
      const rest = nodes.slice(1);
      const expectedAnswer = cleanupPunctuationSpacing(renderPhrasingForDocument(rest, registry));
      return {
        prompt: stripMarkdownMarkupToPlain(prompt),
        ...(expectedAnswer ? { expectedAnswer: stripMarkdownMarkupToPlain(expectedAnswer) } : {}),
      };
    }
  }

  // 2. Walk phrasing nodes skipping `inlineCode` and `link.url` for `?`
  const prefixNodes: PhrasingContent[] = [];
  const suffixNodes: PhrasingContent[] = [];
  let foundBoundary = false;

  for (const node of nodes) {
    if (foundBoundary) {
      suffixNodes.push(node);
      continue;
    }
    if (node.type === 'text') {
      const qIdx = node.value.indexOf('?');
      if (qIdx !== -1) {
        const before = node.value.slice(0, qIdx + 1);
        const after = node.value.slice(qIdx + 1);
        if (before) prefixNodes.push({ type: 'text', value: before });
        if (after.trim()) suffixNodes.push({ type: 'text', value: after });
        foundBoundary = true;
        continue;
      }
    }
    prefixNodes.push(node);
  }

  if (!foundBoundary) {
    const full = stripMarkdownMarkupToPlain(renderPhrasingForDocument(nodes, registry));
    return { prompt: full };
  }

  const prompt = stripMarkdownMarkupToPlain(renderPhrasingForDocument(prefixNodes, registry));
  const expectedAnswer = stripMarkdownMarkupToPlain(
    renderPhrasingForDocument(suffixNodes, registry)
  );
  return {
    prompt,
    ...(expectedAnswer ? { expectedAnswer } : {}),
  };
}

function collectListItemFullText(item: ListItem, registry: CitationRegistry): string {
  const chunks: string[] = [];
  for (const child of item.children) {
    if (child.type === 'paragraph') {
      chunks.push(renderPhrasingForDocument(child.children, registry));
    }
  }
  return chunks.join(' ').trim();
}

function collectListItemPlainText(item: ListItem, registry: CitationRegistry): string {
  const chunks: string[] = [];
  for (const child of item.children) {
    if (child.type === 'paragraph') {
      // Register any links in citation registry, return clean plain text preserving literal `*` in math
      renderPhrasingForDocument(child.children, registry);
      chunks.push(cleanPerplexityCitations(phrasingPlainText(child.children)));
    }
  }
  return chunks.join('\n').trim();
}

function parseQuestionsAst(
  nodes: RootContent[],
  startIndex: number,
  headingDepth: number,
  registry: CitationRegistry
): {
  questions: CanonicalQuizQuestion[];
  legacyQuestions: LegacyQuizQuestion[];
  reviewQuestions: ReviewQuestion[];
  consumed: number;
  subHeadingsCounted: number;
} {
  const questions: CanonicalQuizQuestion[] = [];
  const legacyQuestions: LegacyQuizQuestion[] = [];
  const reviewQuestions: ReviewQuestion[] = [];
  const answerKeyByNum = new Map<number, string>();
  let idx = startIndex;
  let subHeadingsCounted = 0;

  const pushParsedQuestion = (
    promptText: string,
    rawOptions: string[],
    marked: number[],
    explicitAnswer?: string,
    explanation?: string
  ) => {
    const cleanPrompt = promptText.replace(/^\d+[.)]\s*/, '').trim();
    if (!cleanPrompt) return;

    const num = questions.length + 1;
    const cleanOptions = rawOptions.map((o) =>
      stripMarkdownMarkupToPlain(o)
        .replace(/^\s*[-*+•]\s*/, '')
        .replace(/^\s*\[[ xX]\]\s*/, '')
        .replace(/^\s*[a-eA-E][).]\s*/, '')
        .trim()
    );

    let type: CanonicalQuizQuestion['type'] = 'open_ended';
    const answerKey: CanonicalQuizQuestion['answerKey'] = {};

    const looksTrueFalse =
      cleanOptions.length === 2 &&
      cleanOptions.every((o) => /^(pravda|nepravda|ano|ne|true|false)$/i.test(o));

    if (looksTrueFalse) {
      type = 'true_false';
      const trueIdx = cleanOptions.findIndex((o) => /^(pravda|ano|true)$/i.test(o));
      const correct = marked.length ? marked[0] : -1;
      answerKey.expectedText = correct === -1 || correct === trueIdx ? 'true' : 'false';
    } else if (cleanOptions.length >= 2) {
      if (marked.length > 1) {
        type = 'multiple_select';
        answerKey.correctIndices = marked;
      } else {
        type = 'multiple_choice';
        answerKey.correctIndex = marked.length ? marked[0] : 0;
      }
    } else if (explicitAnswer) {
      const wordCount = explicitAnswer.split(/\s+/).filter(Boolean).length;
      type = explicitAnswer.length <= 60 && wordCount <= 6 ? 'short_answer' : 'open_ended';
      answerKey.expectedText = explicitAnswer;
    }

    const canonical: CanonicalQuizQuestion = {
      id: `q-${num}`,
      order: num - 1,
      type,
      prompt: cleanPrompt,
      ...(cleanOptions.length >= 2 && !looksTrueFalse ? { options: cleanOptions } : {}),
      points: 1,
      difficulty: 'medium',
      answerKey,
      ...(explanation ? { explanation } : {}),
    };

    questions.push(canonical);
    legacyQuestions.push(canonicalQuizQuestionToLegacy(canonical));
  };

  while (idx < nodes.length) {
    const node = nodes[idx];

    if (node.type === 'heading') {
      const h = node as Heading;
      const hText = phrasingPlainText(h.children).trim();
      if (h.depth <= headingDepth && !/klíč|řešení|odpověd|answer/i.test(hText)) {
        break;
      }
      if (/klíč|řešení|odpověd|answer/i.test(hText)) {
        if (h.depth === 3) subHeadingsCounted++;
        idx++;
        continue;
      }
      break;
    }

    if (node.type === 'list') {
      const list = node as List;
      if (!list.ordered) {
        // Adversarial contract: promptless unordered checklist directly under ## Otázky -> 0 questions
        idx++;
        continue;
      }

      for (const item of list.children) {
        const firstPara = item.children.find((c): c is Paragraph => c.type === 'paragraph');
        const nestedLists = item.children.filter((c): c is List => c.type === 'list');
        const extraParas = item.children.filter(
          (c): c is Paragraph => c.type === 'paragraph' && c !== firstPara
        );

        let explanation: string | undefined;
        // Check extra paragraphs inside list item (e.g. `*Vysvětlení:* ...`)
        for (const p of extraParas) {
          const pText = phrasingPlainText(p.children).trim();
          const expMatch = pText.match(
            /^(?:\*)?(?:vysv[eě]tlen[ií]|explanation|feedback|n[aá]pov[eě]d[a-z]*)\s*[:.]\s*(.+)$/i
          );
          if (expMatch) {
            explanation = cleanPerplexityCitations(expMatch[1]).trim();
          } else {
            const keyMatch = foldDiacritics(pText).match(
              /^(?:spravn\w*(?:\s+odpoved\w*)?|odpoved\w*|reseni|answer|key)\s*[:.]\s*(.+)$/
            );
            if (keyMatch) {
              const colonPos = pText.indexOf(':');
              answerKeyByNum.set(
                questions.length + 1,
                (colonPos >= 0 ? pText.slice(colonPos + 1) : keyMatch[1]).trim()
              );
            }
          }
        }

        if (nestedLists.length > 0 && firstPara) {
          const opts: string[] = [];
          const marked: number[] = [];

          for (const subList of nestedLists) {
            for (const subItem of subList.children) {
              const rawSub = collectListItemPlainText(subItem, registry);
              const expMatch = rawSub.match(
                /^\s*(?:vysv[eě]tlen[ií]|explanation|feedback|n[aá]pov[eě]d[a-z]*)\s*[:.]\s*([\s\S]+)$/i
              );
              if (expMatch) {
                explanation = expMatch[1].trim();
                continue;
              }

              // Check trailing `Vysvětlení:` tucked onto last option via softbreak (`\n`)
              let optText = rawSub;
              const trailingExp = optText.match(
                /\n+\s*(?:vysv[eě]tlen[ií]|explanation|feedback|n[aá]pov[eě]d[a-z]*)\s*[:.]\s*([\s\S]+)$/i
              );
              if (trailingExp && typeof trailingExp.index === 'number') {
                explanation = explanation || trailingExp[1].trim();
                optText = optText.slice(0, trailingExp.index).trim();
              }

              const keyMatch = foldDiacritics(optText).match(
                /^(?:spravn\w*(?:\s+odpoved\w*)?|odpoved\w*|reseni|answer|key)\s*(?:\d+)?\s*[:.]\s*(.+)$/
              );
              if (keyMatch) {
                const colonPos = optText.indexOf(':');
                answerKeyByNum.set(
                  questions.length + 1,
                  (colonPos >= 0 ? optText.slice(colonPos + 1) : keyMatch[1]).trim()
                );
                continue;
              }

              const rawFormatted = collectListItemFullText(subItem, registry);
              if (subItem.checked === true) {
                marked.push(opts.length);
              } else if (subItem.checked !== false) {
                const hasBoldOrCheck = /\*\*|✔|✓|\[x\]/i.test(rawFormatted);
                if (hasBoldOrCheck) marked.push(opts.length);
              }
              opts.push(optText);
            }
          }

          // Also check inline `Vysvětlení:` tucked inside same paragraph (2-space softbreak)
          const rawPromptFull = renderPhrasingForDocument(firstPara.children, registry);
          const inlineExpMatch = rawPromptFull.match(
            /\s+(\*)?(?:vysv[eě]tlen[ií]|explanation|feedback|n[aá]pov[eě]d[a-z]*)\s*[:.]\s*\*?\s*([^\n]+)$/i
          );
          let promptClean = rawPromptFull;
          if (inlineExpMatch && typeof inlineExpMatch.index === 'number') {
            let rawExp = inlineExpMatch[2].trim();
            if (inlineExpMatch[1] && rawExp.endsWith('*')) {
              rawExp = rawExp.slice(0, -1).trim();
            }
            explanation = explanation || stripMarkdownMarkupToPlain(rawExp);
            promptClean = rawPromptFull.slice(0, inlineExpMatch.index).trim();
          }

          // Check inline options like `a) ... b) ... c) ...` inside firstPara
          const inlineOptParts = stripMarkdownMarkupToPlain(promptClean).split(/(?=\s[a-eA-E][).]\s)/);
          if (opts.length === 0 && inlineOptParts.length > 2) {
            const inlineOpts = inlineOptParts.slice(1);
            const inlineMarked: number[] = [];
            inlineOpts.forEach((o, oi) => {
              if (/\*\*|\[x\]/i.test(o)) inlineMarked.push(oi);
            });
            pushParsedQuestion(inlineOptParts[0], inlineOpts, inlineMarked, undefined, explanation);
          } else {
            pushParsedQuestion(
              stripMarkdownMarkupToPlain(promptClean),
              opts,
              marked,
              undefined,
              explanation
            );
          }
          continue;
        }

        // Single-paragraph list item (may contain inline options, inline answer key, or Q? Answer)
        if (firstPara) {
          let rawLine = renderPhrasingForDocument(firstPara.children, registry);
          const plainPara = cleanPerplexityCitations(phrasingPlainText(firstPara.children));

          // Check trailing `*Vysvětlení:* ...` on softbreak line
          const expInPara = plainPara.match(
            /(?:\n|\s+)(?:vysv[eě]tlen[ií]|explanation|feedback|n[aá]pov[eě]d[a-z]*)\s*[:.]\s*([^\n]+)$/i
          );
          if (expInPara && typeof expInPara.index === 'number') {
            explanation = explanation || expInPara[1].trim();
            rawLine = rawLine.slice(0, expInPara.index).trim();
          }

          // Check inline `Správně: b` or `\nSprávně 4: ...` at end
          const plainBeforeKey = stripMarkdownMarkupToPlain(rawLine);
          const foldedLine = foldDiacritics(plainBeforeKey);
          const inlineKey = foldedLine.match(
            /(?:^|\n|\s)[-–•]?\s*(?:spravn\w*(?:\s+odpoved\w*)?|odpoved\w*|reseni|answer|key)\s*(?:\d+)?\s*[:.]\s*([^\n]+?)\s*$/
          );
          if (inlineKey && typeof inlineKey.index === 'number') {
            const colonPos = plainBeforeKey.indexOf(':', inlineKey.index);
            const keyVal = (colonPos >= 0 ? plainBeforeKey.slice(colonPos + 1) : inlineKey[1]).trim();
            answerKeyByNum.set(questions.length + 1, keyVal);
            rawLine = plainBeforeKey.slice(0, inlineKey.index).trim();
          }

          const plainLine = stripMarkdownMarkupToPlain(rawLine);
          // Check `a) ... b) ... c) ...` inside item
          const inlineParts = plainLine.split(/(?=\s[a-eA-E][).]\s)/);
          if (inlineParts.length > 2) {
            const marked: number[] = [];
            const opts = inlineParts.slice(1).map((p, oi) => {
              if (/\*\*|\[x\]/i.test(p)) marked.push(oi);
              return p;
            });
            pushParsedQuestion(inlineParts[0], opts, marked, undefined, explanation);
            continue;
          }

          // Check if immediately next sibling node is a 2-space indented unordered checklist
          const isLastItemInList = item === list.children[list.children.length - 1];
          const nextNode = isLastItemInList ? nodes[idx + 1] : undefined;
          if (
            nextNode &&
            nextNode.type === 'list' &&
            !(nextNode as List).ordered &&
            (nextNode as List).children.some((c) => c.checked !== null && c.checked !== undefined)
          ) {
            const opts: string[] = [];
            const marked: number[] = [];
            for (const subItem of (nextNode as List).children) {
              const optText = collectListItemPlainText(subItem, registry);
              const trailingExp = optText.match(
                /\n+\s*(?:vysv[eě]tlen[ií]|explanation|feedback|n[aá]pov[eě]d[a-z]*)\s*[:.]\s*([\s\S]+)$/i
              );
              let cleanOpt = optText;
              if (trailingExp && typeof trailingExp.index === 'number') {
                explanation = explanation || trailingExp[1].trim();
                cleanOpt = optText.slice(0, trailingExp.index).trim();
              }
              if (subItem.checked === true) {
                marked.push(opts.length);
              }
              opts.push(cleanOpt);
            }
            pushParsedQuestion(plainLine, opts, marked, undefined, explanation);
            idx++;
            continue;
          }

          // Check inline Q&A boundary (`**Otázka?** Odpověď` or `Otázka? Odpověď`)
          const split = splitPhrasingAtQuestionMark(firstPara.children, registry);
          if (split.expectedAnswer && !inlineKey) {
            pushParsedQuestion(
              split.prompt,
              [],
              [],
              split.expectedAnswer,
              explanation
            );
          } else {
            pushParsedQuestion(plainLine, [], [], undefined, explanation);
          }
        }
      }

      idx++;
      continue;
    }

    if (node.type === 'paragraph') {
      const pText = stripMarkdownMarkupToPlain(
        renderPhrasingForDocument((node as Paragraph).children, registry)
      );

      // `Správně: b` / `Odpověď 3: C` / `Správně 4: ...`
      const keyMatch = foldDiacritics(pText).match(
        /^(?:spravn\w*(?:\s+odpoved\w*)?|odpoved\w*|reseni|answer|key)\s*(\d+)?\s*[:.]\s*(.+)$/
      );
      if (keyMatch) {
        const target = keyMatch[1] ? Number(keyMatch[1]) : questions.length;
        const colonPos = pText.indexOf(':');
        const val = (colonPos >= 0 ? pText.slice(colonPos + 1) : keyMatch[2]).trim();
        answerKeyByNum.set(target, val);
        idx++;
        continue;
      }

      // `*Vysvětlení:* ...`
      const expMatch = pText.match(
        /^(?:vysv[eě]tlen[ií]|explanation|feedback)\s*[:.]\s*(.+)$/i
      );
      if (expMatch && questions.length > 0) {
        const prev = questions[questions.length - 1];
        prev.explanation = expMatch[1].trim();
        const prevLeg = legacyQuestions[legacyQuestions.length - 1];
        if (prevLeg) prevLeg.feedback = prev.explanation;
        idx++;
        continue;
      }

      // Question paragraph + next bullet list
      const next = nodes[idx + 1];
      if (next && next.type === 'list' && !(next as List).ordered) {
        const opts: string[] = [];
        const marked: number[] = [];
        for (const subItem of (next as List).children) {
          const text = collectListItemFullText(subItem, registry);
          if (subItem.checked === true) {
            marked.push(opts.length);
          } else if (subItem.checked !== false && /\*\*|✔|✓|\[x\]/i.test(text)) {
            marked.push(opts.length);
          }
          opts.push(text);
        }
        pushParsedQuestion(pText, opts, marked);
        idx += 2;
        continue;
      }

      if (/[?]\s*$/.test(pText)) {
        pushParsedQuestion(pText, [], []);
      }
      idx++;
      continue;
    }

    idx++;
  }

  // Apply collected answer keys
  answerKeyByNum.forEach((value, qNum) => {
    const q = questions[qNum - 1];
    const leg = legacyQuestions[qNum - 1];
    if (!q || !leg) return;

    const letter = value.trim().match(/^([a-eA-E])\b/);
    if (letter && q.options?.length) {
      const optionIdx = letter[1].toLowerCase().charCodeAt(0) - 97;
      if (optionIdx >= 0 && optionIdx < q.options.length) {
        q.type = 'multiple_choice';
        q.answerKey = { correctIndex: optionIdx };
        leg.type = 'multiple_choice';
        leg.correct_index = optionIdx;
        return;
      }
    }
    if (/^(pravda|ano|true)$/i.test(value.trim())) {
      q.type = 'true_false';
      q.answerKey = { expectedText: 'true' };
      leg.type = 'true_false';
      leg.correct_answer = 'true';
      return;
    }
    if (/^(nepravda|ne|false)$/i.test(value.trim())) {
      q.type = 'true_false';
      q.answerKey = { expectedText: 'false' };
      leg.type = 'true_false';
      leg.correct_answer = 'false';
      return;
    }
    if (!q.options?.length) {
      q.type = 'short_answer';
      q.answerKey = { expectedText: value };
      leg.type = 'short_answer';
      leg.correct_answer = value;
    }
  });

  // Populate reviewQuestions cleanly
  questions.forEach((q, qi) => {
    let answer: string | undefined;
    if (q.type === 'multiple_choice' && q.options && q.answerKey.correctIndex !== undefined) {
      answer = q.options[q.answerKey.correctIndex];
    } else if (
      q.type === 'multiple_select' &&
      q.options &&
      q.answerKey.correctIndices?.length
    ) {
      answer = q.answerKey.correctIndices
        .map((optIdx) => q.options![optIdx])
        .filter(Boolean)
        .join(', ');
    } else {
      answer = q.answerKey.expectedText;
    }
    reviewQuestions.push({
      id: `rq-${qi + 1}`,
      question: q.prompt,
      answer,
      difficulty: 'medium',
      category: 'teorie',
    });
  });

  return {
    questions,
    legacyQuestions,
    reviewQuestions,
    consumed: idx - startIndex,
    subHeadingsCounted,
  };
}

/* ------------------------------------------------------------------ */
/* Slide Construction per Section                                      */
/* ------------------------------------------------------------------ */

interface SectionSlideInput {
  sectionId: string;
  title: string;
  slideBullets: string[];
  slideTakeaways: string[];
  proseForNotes: string[];
  mediaBlocks: ContentBlock[];
}

function distillTakeaways(paragraphs: string[], maxItems = 2): string[] {
  const out: string[] = [];
  for (const p of paragraphs) {
    const firstSentence = p.split(/(?<=[.!?])\s+/)[0]?.trim() || p.trim();
    if (!firstSentence) continue;
    const clipped =
      firstSentence.length > 150 ? `${firstSentence.slice(0, 147).trimEnd()}…` : firstSentence;
    out.push(clipped);
    if (out.length >= maxItems) break;
  }
  return out;
}

function buildSlidesForSection(input: SectionSlideInput): CanonicalSlide[] {
  const bullets =
    input.slideBullets.length > 0
      ? input.slideBullets.slice(0, 6)
      : distillTakeaways(input.slideTakeaways, 2);
  const teacherNotes = input.proseForNotes.join('\n\n').trim() || undefined;

  if (bullets.length === 0 && input.mediaBlocks.length === 0) {
    return [];
  }

  const bulletBlock: ContentBlock | null =
    bullets.length > 0 ? { id: createId('blk'), kind: 'bullets', items: bullets } : null;

  // Separate non-table media from tables (so paginated tables produce clean 1/2, 2/2 slides)
  const nonTableMedia = input.mediaBlocks.filter((b) => b.kind !== 'table');
  const tableBlocks = input.mediaBlocks.filter(
    (b): b is Extract<ContentBlock, { kind: 'table' }> => b.kind === 'table'
  );

  // Case A: No tables -> single slide with bullets + all non-table media
  if (tableBlocks.length === 0) {
    if (nonTableMedia.length === 0 && bulletBlock) {
      return [
        {
          id: createId('slide'),
          order: 0,
          title: input.title,
          layout: 'single_column',
          primaryBlocks: [bulletBlock],
          ...(teacherNotes ? { teacherNotes } : {}),
          sourceSectionId: input.sectionId,
        },
      ];
    }

    const layout: SlideLayout =
      bulletBlock && nonTableMedia.length > 0
        ? 'split_2col'
        : nonTableMedia[0]?.kind === 'code'
          ? 'code_focus'
          : 'single_column';

    const primaryBlocks = bulletBlock ? [bulletBlock] : nonTableMedia;
    const secondaryBlocks = bulletBlock && nonTableMedia.length > 0 ? nonTableMedia : undefined;

    return [
      {
        id: createId('slide'),
        order: 0,
        title: input.title,
        layout,
        primaryBlocks,
        ...(secondaryBlocks ? { secondaryBlocks } : {}),
        ...(teacherNotes ? { teacherNotes } : {}),
        sourceSectionId: input.sectionId,
      },
    ];
  }

  // Case B: One or more tables (with optional pagination for > 6 rows).
  // Aby na snímku nebylo příliš mnoho textu a tabulka nebyla zmáčknutá ve 2 sloupcích,
  // oddělíme úvodní odrážky/kód na samostatný snímek a každou tabulku dáme přes celou šířku.
  const generated: CanonicalSlide[] = [];

  if (bulletBlock || nonTableMedia.length > 0) {
    const introLayout: SlideLayout =
      bulletBlock && nonTableMedia.length > 0
        ? 'split_2col'
        : nonTableMedia[0]?.kind === 'code'
          ? 'code_focus'
          : 'single_column';
    const introPrimary = bulletBlock ? [bulletBlock] : nonTableMedia;
    const introSecondary = bulletBlock && nonTableMedia.length > 0 ? nonTableMedia : undefined;

    generated.push({
      id: createId('slide'),
      order: 0,
      title: input.title,
      layout: introLayout,
      primaryBlocks: introPrimary,
      ...(introSecondary ? { secondaryBlocks: introSecondary } : {}),
      ...(teacherNotes ? { teacherNotes } : {}),
      sourceSectionId: input.sectionId,
    });
  }

  tableBlocks.forEach((tbl, tblIdx) => {
    const pages = paginateTableRows(tbl.headers, tbl.rows, 6);
    pages.forEach((page, pageIdx) => {
      const isFirstChunk = tblIdx === 0 && pageIdx === 0;
      const pageBlock: ContentBlock = {
        id: createId('blk'),
        kind: 'table',
        ...(tbl.caption ? { caption: tbl.caption } : {}),
        headers: page.headers,
        rows: page.rows,
      };
      const baseTitle = tbl.caption ? `${input.title} — ${tbl.caption}` : input.title;
      const slideTitle =
        page.pageTotal > 1 ? `${baseTitle} (${page.pageIndex}/${page.pageTotal})` : baseTitle;

      generated.push({
        id: createId('slide'),
        order: 0,
        title: slideTitle,
        layout: 'table_focus',
        primaryBlocks: [pageBlock],
        ...(teacherNotes && isFirstChunk && generated.length === 0 ? { teacherNotes } : {}),
        sourceSectionId: input.sectionId,
      });
    });
  });

  return generated;
}

/* ------------------------------------------------------------------ */
/* Main AST Parser                                                     */
/* ------------------------------------------------------------------ */

export interface AstImportStats {
  h1Count: number;
  h2Count: number;
  h3Count: number;
  sections: number;
  slides: number;
  questions: number;
  tables: number;
  codeBlocks: number;
  terminalBlocks: number;
  mermaidBlocks: number;
  images: number;
  linksExtracted: number;
  citationsCount: number;
}

export interface AstImportPackage {
  projectId: string;
  title: string;
  subject: string;
  author: string;
  sourceMaterial: SourceMaterial;
  document: LessonDocument;
  deck: PresentationDeck;
  quizBank: QuizBank;
  legacyReviewQuestions: ReviewQuestion[];
  legacyQuizQuestions: LegacyQuizQuestion[];
  stats: AstImportStats;
}

interface SectionBuildContext {
  section: CanonicalDocumentSection;
  slideBullets: string[];
  slideTakeaways: string[];
  proseForNotes: string[];
  mediaBlocks: ContentBlock[];
  lastParagraphPlain?: string;
}

export function parseMarkdownToAstPackage(
  markdown: string,
  opts: {
    subject?: string;
    author?: string;
    projectId?: string;
    fileName?: string;
  } = {}
): AstImportPackage {
  const normalized = (markdown || '').replace(/\r\n?/g, '\n');
  const tree = MD_AST_PROCESSOR.parse(normalized) as Root;
  const registry = new CitationRegistry();

  const projectId = opts.projectId || createUuid();
  const sourceId = createId('src');

  let title = '';
  let detectedSubject = '';
  let detectedAuthor = '';
  let summary = '';
  const objectives: string[] = [];
  let lessonCount: number | undefined;
  let totalMinutes: number | undefined;
  let environmentHint: string | undefined;

  let h1Count = 0;
  let h2Count = 0;
  let h3Count = 0;
  let tablesCount = 0;
  let codeBlocksCount = 0;
  let terminalBlocksCount = 0;
  let mermaidBlocksCount = 0;
  let imagesCount = 0;

  let quizQuestions: CanonicalQuizQuestion[] = [];
  let legacyQuizQuestions: LegacyQuizQuestion[] = [];
  let reviewQuestions: ReviewQuestion[] = [];

  const rootSections: SectionBuildContext[] = [];
  const allSectionsOrder: SectionBuildContext[] = [];
  let currentH2: SectionBuildContext | null = null;
  let activeSec: SectionBuildContext | null = null;
  let mode: 'body' | 'sources' = 'body';

  const openSection = (headingText: string, depth: number): SectionBuildContext => {
    const cleanTitle = headingText.trim();
    const sec: CanonicalDocumentSection = {
      id: `sec-${allSectionsOrder.length + 1}`,
      title: cleanTitle,
      level: depth <= 1 ? 1 : depth === 2 ? 2 : 3,
      blocks: [],
      children: [],
    };
    const ctx: SectionBuildContext = {
      section: sec,
      slideBullets: [],
      slideTakeaways: [],
      proseForNotes: [],
      mediaBlocks: [],
    };
    allSectionsOrder.push(ctx);
    if (depth === 3 && currentH2) {
      currentH2.section.children.push(sec);
    } else {
      rootSections.push(ctx);
      if (depth <= 2) {
        currentH2 = ctx;
      }
    }
    activeSec = ctx;
    return ctx;
  };

  const nodes = tree.children;

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];

    if (node.type === 'heading') {
      const h = node as Heading;
      const headingText = stripMarkdownMarkupToPlain(
        renderPhrasingForSlide(h.children, registry, false)
      );

      if (h.depth === 1) {
        h1Count++;
        if (!title) {
          title = headingText;
          continue;
        }
      } else if (h.depth === 2) {
        h2Count++;
      } else if (h.depth === 3) {
        h3Count++;
      }

      if (isQuestionHeading(headingText)) {
        const res = parseQuestionsAst(nodes, i + 1, h.depth, registry);
        if (res.questions.length > 0) {
          quizQuestions = quizQuestions.concat(res.questions);
          legacyQuizQuestions = legacyQuizQuestions.concat(res.legacyQuestions);
          reviewQuestions = reviewQuestions.concat(res.reviewQuestions);
          h3Count += res.subHeadingsCounted;
          i += res.consumed;
          activeSec = null;
          if (h.depth <= 2) currentH2 = null;
          continue;
        }
        // If no questions parsed, stay in quiz-avoidant skip only if heading explicitly matches
        // empty question heading (don't turn empty `## Otázky` into a content slide)
        activeSec = null;
        if (h.depth <= 2) currentH2 = null;
        continue;
      }

      if (isSourcesHeading(headingText)) {
        mode = 'sources';
        activeSec = null;
        if (h.depth <= 2) currentH2 = null;
        continue;
      }

      if (/^(shrnuti|souhrn|abstrakt|anotace|summary)\b/.test(foldDiacritics(headingText))) {
        const next = nodes[i + 1];
        if (next?.type === 'paragraph') {
          summary = renderPhrasingForDocument((next as Paragraph).children, registry);
          i++;
          continue;
        }
      }

      if (
        /^(cile|vyukove cile|learning objectives|co se naucis|vzdelavaci cile)/.test(
          foldDiacritics(headingText)
        )
      ) {
        const next = nodes[i + 1];
        if (next?.type === 'list') {
          for (const li of (next as List).children) {
            const txt = collectListItemFullText(li, registry);
            if (txt) objectives.push(stripMarkdownMarkupToPlain(txt));
          }
          i++;
          continue;
        }
      }

      mode = 'body';
      openSection(headingText, h.depth);
      continue;
    }

    if (mode === 'sources') {
      if (node.type === 'list') {
        for (const li of (node as List).children) {
          const para = li.children.find((c): c is Paragraph => c.type === 'paragraph');
          if (!para) continue;
          const link = para.children.find((c): c is Link => c.type === 'link');
          const plain = phrasingPlainText(para.children).trim();
          const urlMatch = link?.url || plain.match(/(https?:\/\/\S+)/)?.[1];
          const cleanTitle = plain.replace(/\s*\(?https?:\/\/\S+\)?/, '').trim() || plain;
          registry.addStandalone({
            label: cleanTitle || urlMatch || '',
            ...(urlMatch ? { url: urlMatch } : {}),
            kind: urlMatch ? classifyCitationKind(urlMatch) : 'other',
          });
        }
      } else if (node.type === 'paragraph') {
        const para = node as Paragraph;
        const link = para.children.find((c): c is Link => c.type === 'link');
        const plain = phrasingPlainText(para.children).trim();
        const urlMatch = link?.url || plain.match(/(https?:\/\/\S+)/)?.[1];
        const cleanTitle = plain.replace(/\s*\(?https?:\/\/\S+\)?/, '').trim() || plain;
        if (cleanTitle || urlMatch) {
          registry.addStandalone({
            label: cleanTitle || urlMatch || '',
            ...(urlMatch ? { url: urlMatch } : {}),
            kind: urlMatch ? classifyCitationKind(urlMatch) : 'other',
          });
        }
      }
      continue;
    }

    // Intro metadata / summary before any H2/H3
    if (!activeSec) {
      if (node.type === 'paragraph') {
        const para = node as Paragraph;
        const docText = renderPhrasingForDocument(para.children, registry);
        const lines = docText.split('\n').map((l) => l.trim()).filter(Boolean);
        const remainingLines: string[] = [];

        for (const line of lines) {
          const plainLine = stripMarkdownMarkupToPlain(line);
          const subjMatch = plainLine.match(/^p[řr]edm[ěe]t\s*:\s*(.+)$/i);
          if (subjMatch) {
            if (!opts.subject) detectedSubject = subjMatch[1].trim();
            continue;
          }
          const authMatch = plainLine.match(/^autor\s*:\s*(.+)$/i);
          if (authMatch) {
            if (!opts.author) detectedAuthor = authMatch[1].trim();
            continue;
          }

          if (/(?:rozsah|prost[řr]ed[ií]|v[ýy]stup)\s*:/i.test(plainLine)) {
            const segments = plainLine.split(/\s*[·|]\s*/);
            for (const seg of segments) {
              const scopeMatch = seg.match(/^rozsah\s*:\s*(.+)$/i);
              if (scopeMatch) {
                const mult = scopeMatch[1].match(/(\d+)\s*[×x*]\s*(\d+)\s*min/i);
                if (mult) {
                  lessonCount = Number(mult[1]);
                  totalMinutes = Number(mult[1]) * Number(mult[2]);
                } else {
                  const singleMin = scopeMatch[1].match(/(\d+)\s*min/i);
                  if (singleMin) totalMinutes = Number(singleMin[1]);
                }
                continue;
              }
              const envMatch = seg.match(/^prost[řr]ed[ií]\s*:\s*(.+)$/i);
              if (envMatch) {
                environmentHint = envMatch[1].trim();
                continue;
              }
              const outMatch = seg.match(/^v[ýy]stup\s*:\s*(.+)$/i);
              if (outMatch) {
                objectives.push(outMatch[1].trim());
                continue;
              }
            }
            continue;
          }

          remainingLines.push(line);
        }

        if (remainingLines.length > 0) {
          const rem = remainingLines.join(' ');
          summary = summary ? `${summary}\n\n${rem}` : rem;
        }
        continue;
      }

      if (node.type === 'list' && objectives.length === 0) {
        for (const li of (node as List).children) {
          const txt = collectListItemFullText(li, registry);
          if (txt) objectives.push(stripMarkdownMarkupToPlain(txt));
        }
        continue;
      }

      // Non-paragraph content before any heading (e.g. callout before heading)
      openSection(title || 'Úvod', 2);
    }

    const ctx = activeSec!;

    switch (node.type) {
      case 'paragraph': {
        const para = node as Paragraph;
        const firstChild = para.children[0];
        if (para.children.length === 1 && firstChild?.type === 'image') {
          const img = firstChild as Image;
          imagesCount++;
          const imgBlock: ContentBlock = {
            id: createId('blk'),
            kind: 'image',
            url: img.url,
            alt: img.alt || ctx.section.title,
            ...(img.alt ? { caption: img.alt } : {}),
          };
          ctx.section.blocks.push(imgBlock);
          ctx.mediaBlocks.push(imgBlock);
          break;
        }

        const docText = renderPhrasingForDocument(para.children, registry);
        const slideText = renderPhrasingForSlide(para.children, registry, false);
        ctx.lastParagraphPlain = phrasingPlainText(para.children);
        if (docText) {
          ctx.section.blocks.push({
            id: createId('blk'),
            kind: 'markdown_prose',
            markdown: docText,
          });
          ctx.proseForNotes.push(slideText || docText);
          if (slideText) ctx.slideTakeaways.push(slideText);
        }
        break;
      }

      case 'list': {
        const list = node as List;
        const docItems: string[] = [];
        const slideItems: string[] = [];
        for (const li of list.children) {
          const para = li.children.find((c): c is Paragraph => c.type === 'paragraph');
          if (!para) continue;
          const docItem = renderPhrasingForDocument(para.children, registry);
          const slideItem = renderPhrasingForSlide(para.children, registry, true);
          if (docItem) docItems.push(docItem);
          if (slideItem) slideItems.push(slideItem);
        }
        if (docItems.length > 0) {
          ctx.section.blocks.push({
            id: createId('blk'),
            kind: 'bullets',
            items: docItems,
            ...(list.ordered ? { ordered: true } : {}),
          });
          ctx.slideBullets.push(...slideItems);
        }
        break;
      }

      case 'code': {
        const classified = classifyCodeBlock(node as Code, ctx.lastParagraphPlain);
        if (classified.kind === 'mermaid') {
          mermaidBlocksCount++;
          const blk: ContentBlock = {
            id: createId('blk'),
            kind: 'mermaid',
            code: classified.code,
          };
          ctx.section.blocks.push(blk);
          ctx.mediaBlocks.push(blk);
        } else if (classified.kind === 'terminal') {
          terminalBlocksCount++;
          const blk: ContentBlock = {
            id: createId('blk'),
            kind: 'terminal',
            ...(classified.prompt ? { prompt: classified.prompt } : {}),
            command: classified.command,
            output: classified.output,
          };
          ctx.section.blocks.push(blk);
          ctx.mediaBlocks.push(blk);
        } else {
          codeBlocksCount++;
          const blk: ContentBlock = {
            id: createId('blk'),
            kind: 'code',
            language: classified.language,
            ...(classified.filename ? { filename: classified.filename } : {}),
            snippet: classified.snippet,
          };
          ctx.section.blocks.push(blk);
          ctx.mediaBlocks.push(blk);
        }
        break;
      }

      case 'table': {
        const tbl = node as Table;
        if (tbl.children.length === 0) break;
        tablesCount++;
        const headers = tbl.children[0].children.map((cell) =>
          stripMarkdownMarkupToPlain(renderPhrasingForDocument(cell.children, registry))
        );
        const rows = tbl.children.slice(1).map((row) =>
          row.children.map((cell) =>
            stripMarkdownMarkupToPlain(renderPhrasingForDocument(cell.children, registry))
          )
        );
        const blk: ContentBlock = {
          id: createId('blk'),
          kind: 'table',
          headers,
          rows,
        };
        ctx.section.blocks.push(blk);
        ctx.mediaBlocks.push(blk);
        break;
      }

      case 'blockquote': {
        const rawText = extractBlockquoteText(node as Blockquote);
        if (rawText) {
          const callout = classifyCallout(rawText);
          ctx.section.blocks.push({
            id: createId('blk'),
            kind: 'callout',
            variant: callout.variant,
            title: callout.title,
            markdown: callout.markdown,
          });
        }
        break;
      }

      default:
        break;
    }
  }

  // Filter empty sections and build slides in document traversal order
  const hasUsableContent = (sec: CanonicalDocumentSection): boolean =>
    sec.blocks.length > 0 || sec.children.some(hasUsableContent);

  const usableRootSections = rootSections
    .map((ctx) => ({
      ...ctx,
      section: {
        ...ctx.section,
        children: ctx.section.children.filter(hasUsableContent),
      },
    }))
    .filter((ctx) => hasUsableContent(ctx.section));

  const slides: CanonicalSlide[] = [];
  for (const ctx of allSectionsOrder) {
    if (ctx.section.blocks.length === 0) continue;
    const secSlides = buildSlidesForSection({
      sectionId: ctx.section.id,
      title: ctx.section.title,
      slideBullets: ctx.slideBullets,
      slideTakeaways: ctx.slideTakeaways,
      proseForNotes: ctx.proseForNotes,
      mediaBlocks: ctx.mediaBlocks,
    });
    for (const s of secSlides) {
      slides.push({ ...s, order: slides.length, id: `slide-${slides.length + 1}` });
    }
  }

  const finalTitle = title || usableRootSections[0]?.section.title || 'Importovaný materiál';
  const subject = opts.subject || detectedSubject || 'Operační systémy a počítačové sítě';
  const author = opts.author || detectedAuthor || 'Učitel SPŠE';
  const citations = registry.getAll();

  const fastSync = (contentHash = 'ast-local') => ({
    localDraftId: projectId,
    deviceId: 'local-device',
    ownerUid: 'guest',
    visibility: 'private' as const,
    contentHash,
    baseRevision: 0,
    localRevision: 1,
    updatedAt: new Date().toISOString(),
    syncStatus: 'local' as const,
    deletedAt: null,
  });

  const sourcePayload = {
    id: sourceId,
    projectId,
    originType: 'markdown' as const,
    ...(opts.fileName ? { fileName: opts.fileName } : {}),
    rawText: normalized,
    ...(lessonCount || totalMinutes || environmentHint
      ? {
          detectedScope: {
            ...(totalMinutes !== undefined ? { totalMinutes } : {}),
            ...(lessonCount !== undefined ? { lessonCount } : {}),
            ...(environmentHint ? { environmentHint } : {}),
          },
        }
      : {}),
    citations,
  };
  const sourceMaterial: SourceMaterial = {
    ...sourcePayload,
    sync: fastSync(),
  };

  const docPayload = {
    id: createId('doc'),
    projectId,
    sourceId,
    title: finalTitle,
    summary: summary || `Studijní materiál k tématu ${finalTitle}.`,
    learningObjectives: objectives,
    sections: usableRootSections.map((c) => c.section),
    reviewQuestions,
    citationIds: citations.map((c) => c.id),
  };
  const document: LessonDocument = {
    ...docPayload,
    sync: fastSync(),
  };

  const deckPayload = {
    id: createId('deck'),
    projectId,
    sourceId,
    title: finalTitle,
    lessonPartIndex: 1,
    lessonPartTotal: 1,
    durationMinutes: totalMinutes || 45,
    template: 'default' as const,
    slides,
  };
  const deck: PresentationDeck = {
    ...deckPayload,
    sync: fastSync(),
  };

  const quizPayload = {
    id: createId('quiz'),
    projectId,
    title: `Test: ${finalTitle}`,
    settings: {
      shuffleQuestions: false,
      shuffleOptions: false,
      antiCheatMode: 'warn_threshold' as const,
      maxBlurWarnings: 3,
      passingScorePercent: 60,
    },
    questions: quizQuestions,
  };
  const quizBank: QuizBank = {
    ...quizPayload,
    sync: createSyncMetadata(quizPayload),
  };

  return {
    projectId,
    title: finalTitle,
    subject,
    author,
    sourceMaterial,
    document,
    deck,
    quizBank,
    legacyReviewQuestions: reviewQuestions,
    legacyQuizQuestions,
    stats: {
      h1Count,
      h2Count,
      h3Count,
      sections: usableRootSections.length,
      slides: slides.length,
      questions: quizQuestions.length,
      tables: tablesCount,
      codeBlocks: codeBlocksCount,
      terminalBlocks: terminalBlocksCount,
      mermaidBlocks: mermaidBlocksCount,
      images: imagesCount,
      linksExtracted: registry.linksExtracted,
      citationsCount: citations.length,
    },
  };
}

export function astPackageToLegacyBundle(pkg: AstImportPackage): Record<string, unknown> {
  const legacySlides: LegacySlide[] = pkg.deck.slides.map(canonicalSlideToLegacy);
  const legacySections: LegacyDocumentSection[] = pkg.document.sections.map(
    canonicalSectionToLegacy
  );
  const legacySources = pkg.sourceMaterial.citations.map((c) => ({
    title: c.label,
    ...(c.url ? { url: c.url } : {}),
    ...(c.locator ? { locator: c.locator } : {}),
  }));

  const bundle: Record<string, unknown> = {
    schema: 'spse-studio/v1',
    meta: {
      topic: pkg.title,
      subject: pkg.subject,
      author: pkg.author,
      source: 'markdown-import',
      ...(pkg.sourceMaterial.detectedScope
        ? { detectedScope: pkg.sourceMaterial.detectedScope }
        : {}),
      subjectTheme: detectSubjectTheme(pkg.subject),
    },
    slides: legacySlides,
    document: {
      id: pkg.document.id,
      title: pkg.document.title,
      subject: pkg.subject,
      author: pkg.author,
      school: 'VOŠ a SPŠE Františka Křižíka',
      date: new Date().toLocaleDateString('cs-CZ'),
      tags: [pkg.subject],
      summary: pkg.document.summary,
      learning_objectives: pkg.document.learningObjectives,
      sections: legacySections,
      review_questions: pkg.legacyReviewQuestions,
      ...(pkg.sourceMaterial.citations.length
        ? { citations: pkg.sourceMaterial.citations, sources: legacySources }
        : {}),
    },
    quiz_bank: pkg.legacyQuizQuestions,
  };

  if (legacySources.length > 0) {
    bundle.sources = legacySources;
  }

  return bundle;
}
