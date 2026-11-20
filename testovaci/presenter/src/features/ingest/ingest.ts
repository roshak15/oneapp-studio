/**
 * Jedna jediná cesta, kterou se do Studia dostávají data zvenčí.
 *
 * Používá ji úvodní obrazovka, panel JSON v editorech i studio promptů,
 * takže se všude chová naprosto stejně: pozná Markdown, srovná obal ```json
 * a vysvětlí česky, co udělalo.
 */

import { extractJson, looksLikeMarkdown } from './jsonExtract';
import { markdownToBundle, describeImport } from './markdownImport';
import { recordImport } from '../../services/storage/importHistory';
import { objectValue, optionalString } from './jsonGuards';

export interface IngestOutcome {
  ok: boolean;
  /** Krátká hlavní zpráva pro uživatele. */
  msg: string;
  /** Doplňující vysvětlení — co se rozpoznalo a co se opravilo. */
  detail?: string;
  kind?: 'json' | 'markdown';
}

export type LoadJson = (parsed: unknown) => { ok: boolean; error?: string; info?: string };

export function ingestRaw(
  raw: string,
  onLoadJson: LoadJson,
  sourceLabel?: string,
  options?: { skipHistory?: boolean; historySource?: string }
): IngestOutcome {
  const text = (raw || '').trim();
  if (!text) return { ok: false, msg: 'Vstup je prázdný.' };

  const remember = (kind: 'json' | 'markdown', detail?: string) => {
    if (options?.skipHistory) return;
    recordImport({
      raw: text,
      kind,
      source: options?.historySource || sourceLabel || 'import',
      detail,
    });
  };

  if (looksLikeMarkdown(text)) {
    try {
      const { bundle, stats } = markdownToBundle(text);
      const result = onLoadJson(bundle);
      if (!result.ok) {
        return {
          ok: false,
          kind: 'markdown',
          msg: result.error || 'Z Markdownu se nepodařilo poskládat materiál.',
          detail: describeImport(stats),
        };
      }
      const detail = `${describeImport(stats)} ${result.info || ''}`.trim();
      remember('markdown', describeImport(stats));
      return {
        ok: true,
        kind: 'markdown',
        msg: sourceLabel ? `Markdown ${sourceLabel} načten.` : 'Markdown načten.',
        detail,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        kind: 'markdown',
        msg: 'Markdown se nepodařilo zpracovat.',
        detail: optionalString(objectValue(err).message),
      };
    }
  }

  const extracted = extractJson(text);
  if (!extracted.ok) {
    return { ok: false, kind: 'json', msg: extracted.error || 'Neplatný JSON.' };
  }

  const result = onLoadJson(extracted.parsed);
  if (!result.ok) {
    return {
      ok: false,
      kind: 'json',
      msg: result.error || 'Tvar JSONu se nepodařilo rozpoznat.',
    };
  }

  const repairNote = extracted.repairs.length
    ? `Automaticky jsem opravil: ${extracted.repairs.join(', ')}.`
    : '';

  remember('json', result.info);

  return {
    ok: true,
    kind: 'json',
    msg: sourceLabel ? `JSON ${sourceLabel} načten.` : 'JSON byl načten.',
    detail: [result.info, repairNote].filter(Boolean).join(' ') || undefined,
  };
}
