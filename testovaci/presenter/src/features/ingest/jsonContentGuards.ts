import type { CodeBlock, EmbedBlock, ImageItem, TableBlock, TerminalBlock, VisualBlock } from '../../core/types/presentation';
import type { CalloutBox, DocumentChart, DocumentSection } from '../../core/types/document';
import { isRecord, isUnknownArray } from './jsonGuards';

/*
 * Normalizace historicky média a podkapitoly pouze předává dál. Modely dodávají
 * i neúplné bloky (kód bez language, podkapitolu bez id/level) a číselné buňky
 * tabulek, které zobrazovače umějí použít. Povinná pole sem NESMÍME doplňovat
 * ani kvůli nim obsah zahazovat. Následující úzká přetypování jednotlivých
 * ověřených bloků překlenují tento starší, širší kontrakt; nejsou type guardy
 * slibující úplnost doménových typů. Celý dokument ani snímek nepřetypováváme.
 */
type NullablePartial<T> = { [K in keyof T]?: T[K] | null };
type ImportedCode = NullablePartial<Omit<CodeBlock, 'highlight_lines'> & { highlight_lines: string | number | Cell[] }>;
type ImportedTerminal = NullablePartial<TerminalBlock>;
type ImportedEmbed = NullablePartial<Omit<EmbedBlock, 'height'> & { height: string | number }>;
type ImportedImage = NullablePartial<ImageItem>;
type Cell = string | number | boolean | null;
type ImportedTable = NullablePartial<{ headers: Cell[]; rows: Cell[][] }>;
type ImportedCallout = NullablePartial<{ type: string; title: string; content: string }>;
type ImportedChartItem = NullablePartial<{ label: string; value: number | string; color: string; unit: string }>;
type ImportedChart = NullablePartial<{
  type: string; title: string; description: string; data: ImportedChartItem[];
  xAxisLabel: string; yAxisLabel: string;
}>;
interface ImportedSection {
  id?: string | null;
  title?: string | null;
  level?: number | string | null;
  content?: string | null;
  bullet_points?: Cell[] | null;
  callout?: ImportedCallout | null;
  code?: ImportedCode | null;
  terminal?: ImportedTerminal | null;
  mermaid_diagram?: string | null;
  chart?: ImportedChart | null;
  table?: ImportedTable | null;
  embed?: ImportedEmbed | null;
  subsections?: ImportedSection[] | null;
  blocks?: unknown[] | null;
  lessonPartIndex?: number | null;
  sourceHash?: string | null;
}

const optionalText = (value: unknown): value is string | null | undefined =>
  value == null || typeof value === 'string';
const optionalNumber = (value: unknown): value is number | string | null | undefined =>
  value == null || typeof value === 'number' || typeof value === 'string';
const isCell = (value: unknown): value is Cell =>
  value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
const isRow = (value: unknown): value is Cell[] => isUnknownArray(value) && value.every(isCell);

function hasCodeShape(value: unknown): value is ImportedCode {
  return isRecord(value) && optionalText(value.language) &&
    optionalText(value.snippet) && (optionalNumber(value.highlight_lines) || isRow(value.highlight_lines));
}

export function readCodeBlock(value: unknown): CodeBlock | undefined {
  // language a snippet mohou chybět; zachováme i neznámá doplňující pole a identitu.
  return hasCodeShape(value) ? value as CodeBlock : undefined;
}

/** Zvýrazněné řádky modely vracejí i číslem či polem, které původní import zachovává. */
export function readHighlightLines(value: unknown): CodeBlock['highlight_lines'] {
  return typeof value === 'string' || typeof value === 'number' || isRow(value)
    ? value as CodeBlock['highlight_lines']
    : undefined;
}

function hasTerminalShape(value: unknown): value is ImportedTerminal {
  return isRecord(value) && optionalText(value.command) && optionalText(value.output);
}

export function readTerminalBlock(value: unknown): TerminalBlock | undefined {
  // Příkaz i výstup se v původním importu mohly vyskytovat samostatně.
  return hasTerminalShape(value) ? value as TerminalBlock : undefined;
}

function hasEmbedShape(value: unknown): value is ImportedEmbed {
  return isRecord(value) && optionalText(value.url) &&
    optionalText(value.title) && optionalNumber(value.height);
}

export function readEmbedBlock(value: unknown): EmbedBlock | undefined {
  return hasEmbedShape(value) ? value as EmbedBlock : undefined;
}

function hasTableShape(value: unknown): value is ImportedTable {
  return isRecord(value) && (value.headers == null || isRow(value.headers)) &&
    (value.rows == null || (isUnknownArray(value.rows) && value.rows.every(isRow)));
}

export function readTableBlock(value: unknown): TableBlock | undefined {
  // Buňky se nepřevádějí na text, numerické hodnoty se musí zachovat i při exportu.
  return hasTableShape(value) ? value as TableBlock : undefined;
}

export function readImages(value: unknown): ImageItem[] | undefined {
  if (!isUnknownArray(value) || !value.every((image): image is ImportedImage =>
    isRecord(image) && optionalText(image.url) && optionalText(image.caption))) return undefined;
  // I prázdná obrazová položka se dosud předávala dál, žádné položky nefiltrujeme.
  return value as ImageItem[];
}

function hasCalloutShape(value: unknown): value is ImportedCallout {
  return isRecord(value) && optionalText(value.type) &&
    optionalText(value.title) && optionalText(value.content);
}

export function readCallout(value: unknown): CalloutBox | undefined {
  // Výchozí podobu neúplného rámečku řeší až zobrazovač.
  return hasCalloutShape(value) ? value as CalloutBox : undefined;
}

function hasChartShape(value: unknown): value is ImportedChart {
  return isRecord(value) && optionalText(value.type) &&
    optionalText(value.title) && optionalText(value.description) &&
    optionalText(value.xAxisLabel) && optionalText(value.yAxisLabel) &&
    (value.data == null || (isUnknownArray(value.data) && value.data.every((item) =>
      isRecord(item) && optionalText(item.label) && optionalNumber(item.value) &&
      optionalText(item.color) && optionalText(item.unit))));
}

export function readChart(value: unknown): DocumentChart | undefined {
  return hasChartShape(value) ? value as DocumentChart : undefined;
}

function hasSectionShape(value: unknown): value is ImportedSection {
  return isRecord(value) && optionalText(value.id) && optionalText(value.title) &&
    optionalNumber(value.level) && optionalText(value.content) &&
    (value.bullet_points == null || isRow(value.bullet_points)) &&
    (value.callout == null || hasCalloutShape(value.callout)) &&
    (value.code == null || hasCodeShape(value.code)) &&
    (value.terminal == null || hasTerminalShape(value.terminal)) &&
    optionalText(value.mermaid_diagram) &&
    (value.chart == null || hasChartShape(value.chart)) &&
    (value.table == null || hasTableShape(value.table)) &&
    (value.embed == null || hasEmbedShape(value.embed)) &&
    (value.subsections == null || (isUnknownArray(value.subsections) && value.subsections.every(hasSectionShape))) &&
    (value.blocks == null || isUnknownArray(value.blocks)) &&
    (value.lessonPartIndex == null || typeof value.lessonPartIndex === 'number') &&
    optionalText(value.sourceHash);
}

export function readSections(value: unknown): DocumentSection[] | undefined {
  if (!isUnknownArray(value) || !value.every(hasSectionShape)) return undefined;
  // Bez rekurzivní normalizace: nedoplňujeme id/level/content ani nečistíme vnořený Mermaid.
  return value as DocumentSection[];
}

export function readBlocks(value: unknown): VisualBlock[] | undefined {
  if (!isUnknownArray(value)) return undefined;
  const blocks: VisualBlock[] = [];
  for (const item of value) {
    if (isRecord(item)) {
      const text = typeof item.text === 'string' ? item.text : (typeof item.description === 'string' ? item.description : (typeof item.content === 'string' ? item.content : ''));
      const title = typeof item.title === 'string' ? item.title : undefined;
      const icon = typeof item.icon === 'string' ? item.icon : undefined;
      if (text || title) {
        blocks.push({ title, text, icon });
      }
    }
  }
  return blocks.length > 0 ? blocks : undefined;
}

export function readBlocksStyle(value: unknown): 'grid' | 'list' | 'timeline' | undefined {
  if (value === 'grid' || value === 'list' || value === 'timeline') return value;
  return undefined;
}
