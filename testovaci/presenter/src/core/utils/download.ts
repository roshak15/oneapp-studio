/**
 * Stahování souborů z prohlížeče a tvorba bezpečných názvů souborů.
 *
 * Jedno místo místo šesti kopií `createObjectURL → <a download> → revoke`.
 */

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadText(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([content], { type: mime }), filename);
}

export function downloadJson(data: unknown, filename: string): void {
  downloadText(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8');
}

/**
 * Název souboru odvozený z titulku: mezery → podtržítka, malá písmena.
 * Zachovává původní chování exportů (diakritika zůstává, OS ji zvládne).
 */
export function fileStem(title: string | undefined, fallback = 'material'): string {
  return (title || fallback).toLowerCase().replace(/\s+/g, '_');
}

/**
 * URL-bezpečný slug bez diakritiky (pro GitHub Pages a názvy v editorech).
 */
export function slugify(text: string | undefined, fallback = 'material', maxLength = 40): string {
  const slug = (text || fallback)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLength);
  return slug || fallback;
}
