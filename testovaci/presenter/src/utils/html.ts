/**
 * Bezpečné vkládání textu do generovaného HTML (export, tisk).
 */
export function escapeHtml(str: string | undefined | null): string {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** Odstraní HTML značky (např. <code>, <b>), které povolujeme v odrážkách. */
export function stripHtmlTags(str: string): string {
  return str.replace(/<[^>]*>?/gm, '');
}
