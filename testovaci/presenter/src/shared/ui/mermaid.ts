/**
 * Jediné místo pro práci s Mermaid diagramy.
 *
 *  - `cleanMermaid`      – „self-healing“ oprava kódu, který generují jazykové modely
 *  - `renderMermaidSvg`  – vykreslení do SVG řetězce (knihovna se načte až při prvním použití)
 *  - `renderMermaidRaster` – vykreslení do PNG data-URL (PowerPoint)
 *
 * Dřív měl každý viewer/exportér vlastní kopii regexů i inicializace.
 */

import { createId } from '../../core/utils/ids';

export type MermaidTheme = 'dark' | 'default';

/**
 * Oprava nejčastějších chyb z AI výstupů:
 *  1. Popisek uzlu se závorkami bez uvozovek – `[CorePC (2026)]` → `["CorePC (2026)"]`
 *  2. Středníky na konci řádků, které Mermaid v některých diagramech odmítá
 */
export function cleanMermaid(diagram: string): string {
  return diagram
    .replace(/\[([^\]"']*?\([^\]"']*?\)[^\]"']*?)\]/g, '["$1"]')
    .replace(/;\s*$/gm, '');
}

/** Varianta pro nepovinné pole – vrací `undefined`, když není co čistit. */
export function cleanMermaidOptional(diagram?: unknown): string | undefined {
  if (!diagram || typeof diagram !== 'string') return undefined;
  return cleanMermaid(diagram);
}

function checkChunkError(err: unknown) {
  const msg = String(err);
  if (msg.includes('MIME type') || msg.includes('Failed to fetch dynamically imported module') || msg.includes('text/html')) {
    const reloadKey = 'spse_last_chunk_preload_reload';
    const lastReload = sessionStorage.getItem(reloadKey);
    const now = Date.now();
    if (!lastReload || now - Number(lastReload) > 10000) {
      sessionStorage.setItem(reloadKey, String(now));
      window.location.reload();
    }
  }
}

async function loadMermaid() {
  try {
    return (await import('mermaid')).default;
  } catch (err) {
    checkChunkError(err);
    throw err;
  }
}

/**
 * Vykreslí (už vyčištěný nebo surový) Mermaid kód do SVG.
 * Vyhazuje chybu z Mermaidu dál – volající rozhodne, jak ji zobrazit.
 */
export async function renderMermaidSvg(
  diagram: string,
  options: { theme?: MermaidTheme; idPrefix?: string; htmlLabels?: boolean } = {}
): Promise<string> {
  try {
    const mermaid = await loadMermaid();
    mermaid.initialize({
      startOnLoad: false,
      theme: options.theme ?? 'dark',
      securityLevel: 'strict',
      // SVG foreignObject labels taint canvas in Chromium. Raster exports use
      // native SVG text instead; normal on-screen diagrams retain HTML labels.
      ...(options.htmlLabels === false ? { htmlLabels: false, flowchart: { htmlLabels: false } } : {}),
    });
    const { svg } = await mermaid.render(createId(options.idPrefix ?? 'mermaid-svg'), cleanMermaid(diagram));
    return svg;
  } catch (err) {
    checkChunkError(err);
    throw err;
  }
}

/** Jednotná chybová hláška do náhledů. */
export function mermaidErrorHtml(message: string, label = 'Chyba vykreslení Mermaid'): string {
  return `<div class="text-xs text-red-400 p-2">${label}: ${message}</div>`;
}

export interface RasterImage {
  dataUrl: string;
  /** Poměr stran (šířka / výška) originálu. */
  ratio: number;
}

interface RasterOptions {
  theme?: MermaidTheme;
  bgColor: string;
  /** Pevné rozměry (šablony PPTX) – jinak se odvodí z viewBoxu při zachování poměru stran. */
  fixedSize?: { width: number; height: number };
}

/**
 * Vykreslí Mermaid do PNG data-URL. Bez `fixedSize` respektuje skutečný
 * poměr stran diagramu, takže se v PowerPointu nedeformuje.
 */
export async function renderMermaidRaster(
  mermaidCode: string,
  options: RasterOptions
): Promise<RasterImage | null> {
  const host = document.createElement('div');
  host.style.position = 'absolute';
  host.style.left = '-9999px';
  host.style.top = '0';
  document.body.appendChild(host);

  try {
    host.innerHTML = await renderMermaidSvg(mermaidCode, {
      theme: options.theme ?? 'default', idPrefix: 'raster-mermaid', htmlLabels: false,
    });
    const svgEl = host.querySelector('svg');
    if (!svgEl) return null;

    // Skutečné rozměry diagramu
    const viewBox = (svgEl.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    const naturalW = viewBox.length === 4 && viewBox[2] > 0 ? viewBox[2] : svgEl.clientWidth || 1200;
    const naturalH = viewBox.length === 4 && viewBox[3] > 0 ? viewBox[3] : svgEl.clientHeight || 600;
    const ratio = naturalW / naturalH;

    let targetW: number;
    let targetH: number;
    if (options.fixedSize) {
      targetW = options.fixedSize.width;
      targetH = options.fixedSize.height;
    } else {
      // Rastrujeme na dostatečné rozlišení, ale v původním poměru
      targetW = Math.min(2400, Math.max(1200, Math.round(naturalW * 2)));
      targetH = Math.round(targetW / ratio);
      svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    }

    svgEl.setAttribute('width', String(targetW));
    svgEl.setAttribute('height', String(targetH));

    const svgString = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((res, reject) => {
        img.onload = res;
        img.onerror = () => reject(new Error('Diagram SVG se nepodařilo načíst.'));
        img.src = url;
      });

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = options.bgColor;
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      return { dataUrl: canvas.toDataURL('image/png'), ratio };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (err) {
    console.error('Mermaid raster error:', err);
    return null;
  } finally {
    document.body.removeChild(host);
  }
}
