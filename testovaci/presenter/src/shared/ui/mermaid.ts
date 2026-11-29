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

const MERMAID_LIGHT_THEME_VARS = {
  background: '#ffffff',
  fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
  fontSize: '15px',
  primaryColor: '#ebf4fc',
  primaryTextColor: '#0f172a',
  primaryBorderColor: '#1674bb',
  secondaryColor: '#f1f5f9',
  secondaryTextColor: '#0f172a',
  secondaryBorderColor: '#64748b',
  tertiaryColor: '#ecfdf5',
  tertiaryTextColor: '#064e3b',
  tertiaryBorderColor: '#059669',
  lineColor: '#334155',
  textColor: '#0f172a',
  mainBkg: '#ebf4fc',
  nodeBorder: '#1674bb',
  clusterBkg: '#f8fafc',
  clusterBorder: '#94a3b8',
  edgeLabelBackground: '#ffffff',
  actorBkg: '#1674bb',
  actorBorder: '#0e4c80',
  actorTextColor: '#ffffff',
  actorLineColor: '#94a3b8',
  signalColor: '#0f172a',
  signalTextColor: '#0f172a',
  labelBoxBkgColor: '#f8fafc',
  labelBoxBorderColor: '#cbd5e1',
  labelTextColor: '#0f172a',
  noteBkgColor: '#fef3c7',
  noteBorderColor: '#d97706',
  noteTextColor: '#78350f',
  activationBkgColor: '#dbeafe',
  activationBorderColor: '#1674bb',
  sequenceNumberColor: '#ffffff',
};

const MERMAID_DARK_THEME_VARS = {
  background: '#0f172a',
  fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
  fontSize: '15px',
  primaryColor: '#1e3a5f',
  primaryTextColor: '#f8fafc',
  primaryBorderColor: '#38bdf8',
  secondaryColor: '#1e293b',
  secondaryTextColor: '#e2e8f0',
  secondaryBorderColor: '#64748b',
  tertiaryColor: '#064e3b',
  tertiaryTextColor: '#ecfdf5',
  tertiaryBorderColor: '#34d399',
  lineColor: '#93c5fd',
  textColor: '#f8fafc',
  mainBkg: '#1e3a5f',
  nodeBorder: '#38bdf8',
  clusterBkg: '#0b1526',
  clusterBorder: '#334155',
  edgeLabelBackground: '#0f172a',
  actorBkg: '#1674bb',
  actorBorder: '#7dd3fc',
  actorTextColor: '#ffffff',
  actorLineColor: '#475569',
  signalColor: '#e2e8f0',
  signalTextColor: '#f8fafc',
  noteBkgColor: '#451a03',
  noteBorderColor: '#f59e0b',
  noteTextColor: '#fef3c7',
  activationBkgColor: '#1d4ed8',
  activationBorderColor: '#93c5fd',
  sequenceNumberColor: '#0f172a',
};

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
    const isLight = options.theme === 'default';
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      themeVariables: isLight ? MERMAID_LIGHT_THEME_VARS : MERMAID_DARK_THEME_VARS,
      securityLevel: 'strict',
      sequence: {
        actorMargin: 44,
        boxMargin: 10,
        messageMargin: 34,
        mirrorActors: true,
        useMaxWidth: true,
      },
      // SVG foreignObject labels taint canvas in Chromium. Raster exports use
      // native SVG text instead; normal on-screen diagrams retain HTML labels.
      ...(options.htmlLabels === false
        ? { htmlLabels: false, flowchart: { htmlLabels: false } }
        : { flowchart: { curve: 'basis', nodeSpacing: 44, rankSpacing: 54, padding: 14, useMaxWidth: true } }),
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
