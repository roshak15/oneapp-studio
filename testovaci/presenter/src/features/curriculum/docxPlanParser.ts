/**
 * Klientský OOXML parser tematických plánů SPŠE (.docx → `CurriculumPlan`).
 *
 * Parsuje `word/document.xml`, `word/numbering.xml` a `word/footer*.xml` přes `jszip`
 * a `xmlDomAdapter` (nativní `DOMParser` v prohlížeči, pure-TS XML fallback v Node/Vitest).
 */

import JSZip from 'jszip';
import type {
  ClassCode,
  CurriculumPlan,
  LabExercise,
  ThematicUnit,
  TopicItem,
} from '../../core/types/curriculum';
import { createSyncMetadata } from '../../core/types/legacy';
import { detectSubjectTheme, type SubjectTheme } from '../../shared/theme/subjectTheme';
import { parseOoxmlXml, type XmlDocumentLike, type XmlElementLike } from './xmlDomAdapter';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export type DocxWarningCode =
  | 'hours_mismatch_lecture_vs_weekly'
  | 'hours_sum_differs_from_declared'
  | 'duplicate_topic'
  | 'missing_lab_number'
  | 'cross_row_unit_continuation'
  | 'period_numbering_normalized'
  | 'generic_teacher_fallback'
  | 'missing_footer_teachers';

export interface DocxParseWarning {
  code: DocxWarningCode;
  severity: 'info' | 'warning';
  message: string;
  context?: string;
}

export interface ParsedDocxPlanResult {
  plan: CurriculumPlan;
  warnings: DocxParseWarning[];
  stats: {
    rowCount: number;
    unitCount: number;
    topicCount: number;
    labCount: number;
    c1HoursSum: number;
    unitParensHoursSum: number;
  };
}

function fold(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function slugify(text: string): string {
  return fold(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

function directChildrenByLocal(parent: XmlElementLike, localName: string): XmlElementLike[] {
  const out: XmlElementLike[] = [];
  const children = parent.children;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.localName === localName && (!child.namespaceURI || child.namespaceURI === WORD_NS)) {
      out.push(child);
    }
  }
  return out;
}

function firstDirectChild(parent: XmlElementLike, localName: string): XmlElementLike | null {
  const children = parent.children;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.localName === localName && (!child.namespaceURI || child.namespaceURI === WORD_NS)) {
      return child;
    }
  }
  return null;
}

function getWAttr(el: XmlElementLike, localName: string): string | null {
  return (
    el.getAttributeNS(WORD_NS, localName) ??
    el.getAttribute(`w:${localName}`) ??
    el.getAttribute(localName)
  );
}

/* ------------------------------------------------------------------ */
/* Numbering Resolver (`word/numbering.xml`)                           */
/* ------------------------------------------------------------------ */

interface LevelSpec {
  numFmt: string;
  lvlText: string;
  start: number;
}

class NumberingResolver {
  private readonly numToAbstract = new Map<string, string>();
  private readonly abstractLevels = new Map<string, Map<number, LevelSpec>>();
  private readonly counters = new Map<string, number>();

  static fromXml(doc: XmlDocumentLike | null): NumberingResolver {
    const resolver = new NumberingResolver();
    if (!doc || !doc.documentElement) return resolver;

    const abstracts = doc.getElementsByTagNameNS(WORD_NS, 'abstractNum');
    for (let i = 0; i < abstracts.length; i++) {
      const abs = abstracts[i];
      const absId = getWAttr(abs, 'abstractNumId');
      if (!absId) continue;
      const lvlMap = new Map<number, LevelSpec>();
      const lvls = directChildrenByLocal(abs, 'lvl');
      for (const lvl of lvls) {
        const ilvlStr = getWAttr(lvl, 'ilvl') ?? '0';
        const ilvl = Number.parseInt(ilvlStr, 10) || 0;
        const startEl = firstDirectChild(lvl, 'start');
        const fmtEl = firstDirectChild(lvl, 'numFmt');
        const textEl = firstDirectChild(lvl, 'lvlText');
        const startVal = startEl ? Number.parseInt(getWAttr(startEl, 'val') || '1', 10) : 1;
        lvlMap.set(ilvl, {
          numFmt: (fmtEl ? getWAttr(fmtEl, 'val') : null) || 'decimal',
          lvlText: (textEl ? getWAttr(textEl, 'val') : null) || '%1.',
          start: Number.isFinite(startVal) ? startVal : 1,
        });
      }
      resolver.abstractLevels.set(absId, lvlMap);
    }

    const nums = doc.getElementsByTagNameNS(WORD_NS, 'num');
    for (let i = 0; i < nums.length; i++) {
      const numEl = nums[i];
      const numId = getWAttr(numEl, 'numId');
      const absRef = firstDirectChild(numEl, 'abstractNumId');
      const absId = absRef ? getWAttr(absRef, 'val') : null;
      if (numId && absId) {
        resolver.numToAbstract.set(numId, absId);
      }
    }

    return resolver;
  }

  consumeLabel(numId: string, ilvl: number): string | null {
    const absId = this.numToAbstract.get(numId);
    if (!absId) return null;
    const spec = this.abstractLevels.get(absId)?.get(ilvl);
    if (!spec) return null;
    if (spec.numFmt === 'bullet') return null;

    const counterKey = `${numId}:${ilvl}`;
    const current = this.counters.has(counterKey)
      ? this.counters.get(counterKey)! + 1
      : spec.start;
    this.counters.set(counterKey, current);

    return spec.lvlText.replace(/%\d+/g, String(current));
  }
}

/* ------------------------------------------------------------------ */
/* Paragraph Inspection (`w:p`)                                        */
/* ------------------------------------------------------------------ */

interface ParagraphInfo {
  text: string;
  ilvl: number | null;
  numId: string | null;
  explicitRunBoldChars: number;
  totalNonSpaceChars: number;
  hasParaBold: boolean;
}

function isBoldFlagOn(rPr: XmlElementLike | null): boolean {
  if (!rPr) return false;
  const bEl = firstDirectChild(rPr, 'b');
  if (!bEl) return false;
  const val = getWAttr(bEl, 'val');
  return val !== '0' && val !== 'false';
}

function extractRunText(run: XmlElementLike): string {
  let out = '';
  const children = run.children;
  for (let i = 0; i < children.length; i++) {
    const ch = children[i];
    if (ch.localName === 't' || ch.localName === 'delText') {
      out += ch.textContent || '';
    } else if (ch.localName === 'tab') {
      out += ' ';
    } else if (ch.localName === 'br' || ch.localName === 'cr') {
      out += '\n';
    }
  }
  return out;
}

function inspectParagraph(p: XmlElementLike): ParagraphInfo {
  const pPr = firstDirectChild(p, 'pPr');
  let ilvl: number | null = null;
  let numId: string | null = null;
  let hasParaBold = false;

  if (pPr) {
    const numPr = firstDirectChild(pPr, 'numPr');
    if (numPr) {
      const ilvlEl = firstDirectChild(numPr, 'ilvl');
      const numIdEl = firstDirectChild(numPr, 'numId');
      if (ilvlEl) {
        const parsed = Number.parseInt(getWAttr(ilvlEl, 'val') || '0', 10);
        if (Number.isFinite(parsed)) ilvl = parsed;
      }
      if (numIdEl) {
        numId = getWAttr(numIdEl, 'val');
      }
    }
    hasParaBold = isBoldFlagOn(firstDirectChild(pPr, 'rPr'));
  }

  let rawText = '';
  let explicitRunBoldChars = 0;
  let totalNonSpaceChars = 0;

  const collectRuns = (container: XmlElementLike) => {
    const children = container.children;
    for (let i = 0; i < children.length; i++) {
      const ch = children[i];
      if (ch.localName === 'r') {
        const t = extractRunText(ch);
        rawText += t;
        const nonSpace = t.replace(/[\s\u00a0]/g, '').length;
        totalNonSpaceChars += nonSpace;
        const rPr = firstDirectChild(ch, 'rPr');
        if (isBoldFlagOn(rPr)) {
          explicitRunBoldChars += nonSpace;
        }
      } else if (ch.localName === 'hyperlink' || ch.localName === 'sdtContent') {
        collectRuns(ch);
      }
    }
  };
  collectRuns(p);

  const normalized = rawText
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim();

  return {
    text: normalized,
    ilvl,
    numId,
    explicitRunBoldChars,
    totalNonSpaceChars,
    hasParaBold,
  };
}

function isUnitHeadingParagraph(info: ParagraphInfo): boolean {
  if (!info.text) return false;
  // Subtopics use ilvl === 1 (and in 3Op trap have pPr/rPr/w:b without run-level bold)
  if (info.ilvl === 1) return false;
  if (info.totalNonSpaceChars === 0) return false;

  const runBoldRatio = info.explicitRunBoldChars / info.totalNonSpaceChars;
  if (runBoldRatio >= 0.7) return true;

  if ((info.ilvl === 0 || info.ilvl === null) && /\(\s*\d+\s*\)\s*$/.test(info.text)) {
    return true;
  }

  return false;
}

/* ------------------------------------------------------------------ */
/* Period, Month, Teacher & CmdLab Helpers                             */
/* ------------------------------------------------------------------ */

const CZECH_MONTHS: Array<[string, number]> = [
  ['zari', 9],
  ['rijen', 10],
  ['listopad', 11],
  ['prosinec', 12],
  ['leden', 1],
  ['unor', 2],
  ['brezen', 3],
  ['duben', 4],
  ['kveten', 5],
  ['cerven', 6],
];

function detectMonthIndex(text: string): number | undefined {
  const folded = fold(text);
  for (const [m, idx] of CZECH_MONTHS) {
    if (folded.includes(m)) return idx;
  }
  return undefined;
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function normalizePeriodCell(
  cell: XmlElementLike,
  numbering: NumberingResolver,
  rowHours: number,
  weeklyLecture: number,
  weeklyLab: number,
  warnings: DocxParseWarning[]
): { period: string; monthIndex?: number } {
  const paras = directChildrenByLocal(cell, 'p');
  const tokens: string[] = [];

  for (const p of paras) {
    const info = inspectParagraph(p);
    let txt = info.text;
    if (!txt) continue;

    if (info.numId !== null) {
      const prefix = numbering.consumeLabel(info.numId, info.ilvl ?? 0);
      if (prefix) {
        const combined = `${prefix.trim()} ${txt}`.replace(/\s+/g, ' ').trim();
        txt = combined;
      }
    }

    if (/^týdn[yů]?\s*\)$/i.test(txt) || /^týden\s*\)$/i.test(txt)) {
      const denom = Math.max(1, weeklyLecture || weeklyLab || 2);
      const inferredWeeks = Math.max(1, Math.round(rowHours / denom));
      txt = `(${inferredWeeks} ${txt}`;
      warnings.push({
        code: 'period_numbering_normalized',
        severity: 'info',
        message: `Doplněno chybějící číslo týdnů v období: ${txt}`,
      });
    }

    tokens.push(txt);
  }

  let joined = tokens.join(' ').replace(/\s+/g, ' ').trim();
  joined = joined.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
  joined = capitalizeFirst(joined);
  return {
    period: joined,
    monthIndex: detectMonthIndex(joined),
  };
}

function parseAttributionLine(raw: string): string[] {
  const withoutApprover = raw.replace(/Schválil\s*:.*$/i, '').trim();
  const segments = withoutApprover.split(/(?:Zpracoval|Zkontroloval)\s*:/i);
  const names: string[] = [];

  for (const seg of segments) {
    const parts = seg.split(',');
    for (const part of parts) {
      const clean = part.replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').trim();
      if (!clean) continue;
      if (/^ředitel\s+školy$/i.test(clean)) continue;
      if (/^(?:Ph\.?D\.?|CSc\.?|DrSc\.?|DiS\.?|MBA|MSc\.?|Th\.?D\.?)$/i.test(clean) && names.length > 0) {
        names[names.length - 1] = `${names[names.length - 1]}, ${clean}`;
        continue;
      }
      if (!names.includes(clean)) {
        names.push(clean);
      }
    }
  }
  return names;
}

function matchRecommendedCmdLabPacks(classCode: ClassCode, title: string): string[] | undefined {
  const f = fold(title);
  const matched: string[] = [];
  if (/(bash|skript|prikaz|shell|soubor|text|prav|uzivatel)/.test(f)) {
    matched.push('linux-basics', 'processes-services');
  }
  if (/(sit|ip|tcp|dns|dhcp|firewall|ufw|mikrotik|smerov|vlan)/.test(f)) {
    matched.push('net-diagnostics', 'firewall-ufw');
  }
  if (/(server|nginx|web|ssh|docker|kontejner)/.test(f)) {
    matched.push('nginx-web', 'docker-basics');
  }
  if (classCode === '4Ky' || /(bezpec|utok|siem|log|audit|krypto|vpn)/.test(f)) {
    matched.push('firewall-ufw', 'net-diagnostics');
  }
  const unique = Array.from(new Set(matched));
  return unique.length > 0 ? unique : undefined;
}

function resolveClassAndTheme(
  subjectName: string,
  grade: 1 | 2 | 3 | 4,
  sourceFileName?: string
): { classCode: ClassCode; subjectTheme: SubjectTheme } {
  const foldedSubject = fold(subjectName);
  const foldedFile = fold(sourceFileName || '');

  if (foldedSubject.includes('kyber') || foldedFile.includes('ky')) {
    return { classCode: `${grade}Ky`, subjectTheme: 'cyber' };
  }
  if (grade === 2 && (foldedSubject.includes('sit') || foldedSubject.includes('operac') || foldedFile.startsWith('2op'))) {
    return { classCode: '2Op', subjectTheme: 'net' };
  }
  if ((grade === 3 || grade === 4) && (foldedSubject.includes('operac') || foldedFile.startsWith(`${grade}op`))) {
    return { classCode: `${grade}Op`, subjectTheme: 'os' };
  }

  const fileMatch = (sourceFileName || '').match(/^(\d+[A-Za-z]{2})/);
  const classCode: ClassCode = fileMatch ? fileMatch[1] : `${grade}It`;
  return {
    classCode,
    subjectTheme: detectSubjectTheme(subjectName),
  };
}

export function defaultPlanIdForClass(classCode: ClassCode): string {
  return `plan-${classCode.toLowerCase()}`;
}

/* ------------------------------------------------------------------ */
/* Main Parser                                                         */
/* ------------------------------------------------------------------ */

export async function parseDocxCurriculumPlan(
  input: ArrayBuffer | Uint8Array | Blob | File,
  options?: {
    sourceFileName?: string;
    parseXml?: (xml: string) => XmlDocumentLike;
    existingPlan?: CurriculumPlan | null;
  }
): Promise<ParsedDocxPlanResult> {
  const zip = await JSZip.loadAsync(input);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Soubor .docx neobsahuje word/document.xml.');
  }

  const documentXml = await docEntry.async('text');
  const documentDom = parseOoxmlXml(documentXml, options?.parseXml);

  const numberingEntry = zip.file('word/numbering.xml');
  const numberingDom = numberingEntry
    ? parseOoxmlXml(await numberingEntry.async('text'), options?.parseXml)
    : null;
  const numbering = NumberingResolver.fromXml(numberingDom);

  const footerEntries = Object.keys(zip.files)
    .filter((name) => /^word\/footer\d*\.xml$/i.test(name))
    .sort();
  const footerTexts: string[] = [];
  for (const name of footerEntries) {
    const fXml = await zip.file(name)!.async('text');
    const fDom = parseOoxmlXml(fXml, options?.parseXml);
    const fParas = fDom.getElementsByTagNameNS(WORD_NS, 'p');
    for (let i = 0; i < fParas.length; i++) {
      const info = inspectParagraph(fParas[i]);
      if (info.text) footerTexts.push(info.text);
    }
  }

  const warnings: DocxParseWarning[] = [];
  const body = documentDom.getElementsByTagNameNS(WORD_NS, 'body')[0];
  if (!body) {
    throw new Error('Dokument word/document.xml neobsahuje element w:body.');
  }

  const bodyChildren = body.children;
  const preTableLines: string[] = [];
  let mainTable: XmlElementLike | null = null;
  const postTableParagraphs: ParagraphInfo[] = [];

  for (let i = 0; i < bodyChildren.length; i++) {
    const child = bodyChildren[i];
    if (!mainTable && child.localName === 'tbl') {
      mainTable = child;
      continue;
    }
    if (child.localName === 'p') {
      const info = inspectParagraph(child);
      if (!mainTable) {
        if (info.text) preTableLines.push(info.text);
      } else {
        postTableParagraphs.push(info);
      }
    }
  }

  // 1. Header metadata extraction
  const joinedHeader = preTableLines.join('\n');
  const fieldMatch = joinedHeader.match(/Obor:\s*(.+?)(?=\s*Šk\.\s*r\.|\n|$)/i);
  const yearMatch = joinedHeader.match(/Šk\.\s*r\.:\s*(\d{4}\/\d{4})/i);
  const subjMatch = joinedHeader.match(/Předmět:\s*(.+?)(?=\s*Ročník:|\n|$)/i);
  const gradeMatch = joinedHeader.match(/Ročník:\s*([1-4])\b/i);
  const headerTeacherMatch = joinedHeader.match(/Vyučující:\s*(.+?)(?=\s*Studium:|\n|$)/i);

  const totalHoursMatch = joinedHeader.match(/Počet hodin:\s*(\d+)/i);
  const detailHoursMatch = joinedHeader.match(
    /z toho(?:\s+výklad:\s*(\d+))?(?:[\s,-]+cvičení:\s*(\d+))?/i
  );
  const weeklyHoursMatch = joinedHeader.match(
    /týdně:\s*(?:výklad:\s*(\d+))?(?:[\s,-]*cvičení:\s*(\d+))?/i
  );

  const subjectName = subjMatch ? subjMatch[1].trim() : 'INFORMAČNÍ TECHNOLOGIE';
  const rawGrade = gradeMatch ? Number.parseInt(gradeMatch[1], 10) : 3;
  const grade = (rawGrade >= 1 && rawGrade <= 4 ? rawGrade : 3) as 1 | 2 | 3 | 4;
  const schoolYear = yearMatch ? yearMatch[1].trim() : '2026/2027';
  const fieldOfStudy = fieldMatch ? fieldMatch[1].trim() : '18-20-M/01 INFORMAČNÍ TECHNOLOGIE';

  const hoursTotal = totalHoursMatch ? Number.parseInt(totalHoursMatch[1], 10) : 0;
  const hoursLecture = detailHoursMatch?.[1] ? Number.parseInt(detailHoursMatch[1], 10) : 0;
  const hoursLab = detailHoursMatch?.[2]
    ? Number.parseInt(detailHoursMatch[2], 10)
    : detailHoursMatch && !detailHoursMatch[1]
      ? hoursTotal
      : 0;

  const weeklyLecture = weeklyHoursMatch?.[1] ? Number.parseInt(weeklyHoursMatch[1], 10) : 0;
  const weeklyLab = weeklyHoursMatch?.[2] ? Number.parseInt(weeklyHoursMatch[2], 10) : 0;

  if (hoursLecture === 0 && weeklyLecture > 0) {
    warnings.push({
      code: 'hours_mismatch_lecture_vs_weekly',
      severity: 'warning',
      message: `Hlavička uvádí výklad ${hoursLecture}h, ale týdenní dotace uvádí výklad ${weeklyLecture}h.`,
    });
  }

  const { classCode, subjectTheme } = resolveClassAndTheme(
    subjectName,
    grade,
    options?.sourceFileName
  );

  // 2. Teacher extraction (footer XML + document body attribution lines + header fallback)
  const teacherNames: string[] = [];
  const appendTeachers = (candidates: string[]) => {
    for (const c of candidates) {
      if (c && !teacherNames.includes(c)) teacherNames.push(c);
    }
  };

  for (const fLine of footerTexts) {
    if (/(Zpracoval|Zkontroloval)\s*:/i.test(fLine)) {
      appendTeachers(parseAttributionLine(fLine));
    } else if (/^(?:Mgr\.|Ing\.|Bc\.|RNDr\.|PhDr\.)/i.test(fLine)) {
      appendTeachers(parseAttributionLine(fLine));
    }
  }

  for (const line of [...preTableLines, ...postTableParagraphs.map((p) => p.text)]) {
    if (/(Zpracoval|Zkontroloval)\s*:/i.test(line)) {
      appendTeachers(parseAttributionLine(line));
    }
  }

  if (teacherNames.length === 0) {
    const rawHeaderTeacher = headerTeacherMatch?.[1]?.trim() || '';
    if (rawHeaderTeacher && !/dle úvazku/i.test(rawHeaderTeacher)) {
      appendTeachers(parseAttributionLine(rawHeaderTeacher));
    } else {
      warnings.push({
        code: 'generic_teacher_fallback',
        severity: 'info',
        message: 'Vyučující není v patičce ani v záhlaví jmenovitě uveden.',
      });
    }
  }

  // 3. Parse 3-column table (`ThematicUnit[]`)
  const units: ThematicUnit[] = [];
  let rowCount = 0;
  let c1HoursSum = 0;
  let unitParensHoursSum = 0;
  const seenTopics = new Map<string, string>();
  let currentUnit: ThematicUnit | null = null;

  if (mainTable) {
    const rows = directChildrenByLocal(mainTable, 'tr');
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const cells = directChildrenByLocal(rows[rIdx], 'tc');
      if (cells.length < 3) continue;

      const c0Paras = directChildrenByLocal(cells[0], 'p').map(inspectParagraph).filter((p) => p.text);
      const c1Text = directChildrenByLocal(cells[1], 'p')
        .map((p) => inspectParagraph(p).text)
        .join(' ')
        .trim();
      const c2TextRaw = directChildrenByLocal(cells[2], 'p')
        .map((p) => inspectParagraph(p).text)
        .join(' ')
        .trim();

      // Skip table header row
      if (
        rIdx === 0 &&
        (/tematick/i.test(c0Paras.map((p) => p.text).join(' ')) ||
          /hodin/i.test(c1Text) ||
          /obdob/i.test(c2TextRaw))
      ) {
        continue;
      }

      rowCount++;
      const rowHours = Number.parseInt(c1Text, 10) || 0;
      c1HoursSum += rowHours;

      const { period: rowPeriod, monthIndex } = normalizePeriodCell(
        cells[2],
        numbering,
        rowHours,
        weeklyLecture,
        weeklyLab,
        warnings
      );

      let sawUnitInRow = false;
      for (const pInfo of c0Paras) {
        if (isUnitHeadingParagraph(pInfo)) {
          sawUnitInRow = true;
          const hoursParenMatch = pInfo.text.match(/\(\s*(\d+)\s*\)\s*$/);
          const allocatedHours = hoursParenMatch
            ? Number.parseInt(hoursParenMatch[1], 10)
            : rowHours;
          if (hoursParenMatch) {
            unitParensHoursSum += allocatedHours;
          }
          const cleanTitle = pInfo.text.replace(/\s*\(\s*\d+\s*\)\s*$/, '').trim();
          const unitId = `${classCode.toLowerCase()}-u-${units.length + 1}-${slugify(cleanTitle)}`;
          const newUnit: ThematicUnit = {
            id: unitId,
            order: units.length,
            period: rowPeriod,
            ...(monthIndex !== undefined ? { monthIndex } : {}),
            title: cleanTitle,
            allocatedHours,
            topics: [],
          };
          units.push(newUnit);
          currentUnit = newUnit;
        } else if (currentUnit) {
          if (!sawUnitInRow && rowPeriod && !currentUnit.period.includes(rowPeriod)) {
            currentUnit.period = currentUnit.period
              ? `${currentUnit.period} – ${rowPeriod}`
              : rowPeriod;
            warnings.push({
              code: 'cross_row_unit_continuation',
              severity: 'info',
              message: `Jednotka „${currentUnit.title}“ plynule pokračuje do období ${rowPeriod}.`,
              context: currentUnit.title,
            });
            sawUnitInRow = true;
          }

          const topicTitle = pInfo.text.trim();
          const topic: TopicItem = {
            id: `${currentUnit.id}-t-${currentUnit.topics.length + 1}`,
            order: currentUnit.topics.length,
            title: topicTitle,
          };
          currentUnit.topics.push(topic);

          const normTopic = fold(topicTitle).replace(/\s+/g, ' ').trim();
          const prevPeriod = seenTopics.get(normTopic);
          if (prevPeriod) {
            warnings.push({
              code: 'duplicate_topic',
              severity: 'warning',
              message: `Duplicitní podtéma „${topicTitle}“ (${prevPeriod} i ${rowPeriod}).`,
              context: topicTitle,
            });
          } else {
            seenTopics.set(normTopic, rowPeriod);
          }
        }
      }
    }
  }

  if (c1HoursSum > 0 && unitParensHoursSum > 0 && c1HoursSum !== unitParensHoursSum) {
    warnings.push({
      code: 'hours_sum_differs_from_declared',
      severity: 'warning',
      message: `Součet hodin u názvů jednotek (${unitParensHoursSum}h) se liší od součtu sloupce hodin (${c1HoursSum}h).`,
    });
  }

  // 4. Parse CVIČENÍ below the table
  const labs: LabExercise[] = [];
  let inLabs = false;
  let prevLabNum = 0;

  for (const pInfo of postTableParagraphs) {
    if (!inLabs) {
      if (/^\s*CVIČENÍ(?:\s*:|\s*$|\s+)/i.test(pInfo.text)) {
        inLabs = true;
      }
      continue;
    }

    if (/^(Zpracoval|Zkontroloval|Schválil)\s*:/i.test(pInfo.text)) {
      break;
    }

    if (!pInfo.text) continue;

    // Descriptive intro sentence before numbered labs
    const literalMatch = pInfo.text.match(/^\s*(\d+\.)\s*(.+)$/);
    if (!literalMatch && pInfo.numId === null) {
      if (/procvičuj|většina znalostí/i.test(pInfo.text)) {
        continue;
      }
      continue;
    }

    let displayNumber = '';
    let title = pInfo.text;

    if (literalMatch) {
      displayNumber = literalMatch[1].trim();
      title = literalMatch[2].trim();
    } else if (pInfo.numId !== null) {
      const label = numbering.consumeLabel(pInfo.numId, pInfo.ilvl ?? 0);
      displayNumber = (label || `${labs.length + 1}.`).trim();
      title = pInfo.text.trim();
    }

    const numericOrder = Number.parseInt(displayNumber, 10);
    if (Number.isFinite(numericOrder)) {
      if (prevLabNum > 0 && numericOrder !== prevLabNum + 1) {
        warnings.push({
          code: 'missing_lab_number',
          severity: 'warning',
          message: `Přeskočené číslo cvičení mezi ${prevLabNum}. a ${displayNumber}`,
          context: displayNumber,
        });
      }
      prevLabNum = numericOrder;
    }

    const recommendedCmdLabPacks = matchRecommendedCmdLabPacks(classCode, title);
    labs.push({
      id: `${classCode.toLowerCase()}-lab-${numericOrder || labs.length + 1}`,
      order: labs.length,
      displayNumber,
      title,
      ...(recommendedCmdLabPacks ? { recommendedCmdLabPacks } : {}),
    });
  }

  const planId = options?.existingPlan?.id || defaultPlanIdForClass(classCode);
  const planBase = {
    id: planId,
    classCode,
    subjectName,
    subjectTheme,
    grade,
    schoolYear,
    fieldOfStudy,
    teachers: teacherNames,
    hoursTotal,
    hoursLecture,
    hoursLab,
    weeklyHours: { lecture: weeklyLecture, lab: weeklyLab },
    units,
    labs,
    ...(options?.sourceFileName ? { sourceFileName: options.sourceFileName } : {}),
  };

  const plan: CurriculumPlan = {
    ...planBase,
    sync: createSyncMetadata(planBase, {
      localDraftId: planId,
      baseRevision: options?.existingPlan?.sync.baseRevision ?? 0,
      localRevision: (options?.existingPlan?.sync.localRevision ?? 0) + 1,
    }),
  };

  const topicCount = units.reduce((sum, u) => sum + u.topics.length, 0);

  return {
    plan,
    warnings,
    stats: {
      rowCount,
      unitCount: units.length,
      topicCount,
      labCount: labs.length,
      c1HoursSum,
      unitParensHoursSum,
    },
  };
}
