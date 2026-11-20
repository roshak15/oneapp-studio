/**
 * Import .md → JSON balíček.
 *
 * Od Fáze 2 deleguje na `markdownAstParser.ts` (`unified` + `remark-parse` + `remark-gfm`),
 * při zachování 100% zpětné kompatibility původního rozhraní `markdownToBundle`,
 * `cleanPerplexityCitations` a `describeImport`.
 */

import {
  astPackageToLegacyBundle,
  cleanPerplexityCitations,
  parseMarkdownToAstPackage,
} from './markdownAstParser';

export { cleanPerplexityCitations };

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
  const pkg = parseMarkdownToAstPackage(markdown, opts);
  const bundle = astPackageToLegacyBundle(pkg);

  return {
    bundle,
    stats: {
      sections: pkg.stats.sections,
      slides: pkg.stats.slides,
      questions: pkg.stats.questions,
      tables: pkg.stats.tables,
      codeBlocks: pkg.stats.codeBlocks + pkg.stats.terminalBlocks + pkg.stats.mermaidBlocks,
      images: pkg.stats.images,
      sources: pkg.sourceMaterial.citations.length,
    },
  };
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
  return parts.length
    ? `Z Markdownu jsem vytáhl ${parts.join(', ')}.`
    : 'V Markdownu jsem nenašel použitelný obsah.';
}
