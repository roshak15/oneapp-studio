/**
 * Skládání snímků do PPTX — nativně, bez screenshotů.
 *
 * Předtím se kód, terminál i diagramy vykreslovaly do obrázku o pevné
 * velikosti 1200×600 a ten se natahoval do pevného rámečku. Výsledek:
 * rozmáznuté písmo, deformovaný poměr stran a text přetékající mimo snímek.
 *
 * Tady se každý blok vkládá jako skutečný PowerPointový prvek:
 *  - kód a terminál  → textové pole s neproporcionálním písmem a autofitem
 *  - tabulka         → nativní tabulka (dá se v PowerPointu editovat)
 *  - obrázek         → addImage se zachováním poměru stran (sizing contain)
 *  - Mermaid diagram → PNG v původním poměru stran, ne natažené
 *  - embed           → textové pole s klikacím odkazem
 *
 * Vertikální prostor se rozděluje podle toho, co na snímku skutečně je,
 * takže nic nikdy nepřeteče pod okraj.
 */

import type PptxGenJS from 'pptxgenjs';
import type { ContentBlock } from '../../../core/types/content';
import { Slide, type PresentationTemplate } from '../../../core/types/presentation';
import { renderMermaidRaster as renderMermaidRasterShared, type MermaidTheme, type RasterImage } from '../../../shared/ui/mermaid';
import { OP2_BLUE, OP2_LOGO_PNG_DATA_URI } from '../../../shared/theme/op2Brand';

/* ---------------------------- geometrie ---------------------------- */

/** LAYOUT_WIDE = 13,333 × 7,5 palce (LAYOUT_16x9 is the smaller 10 × 5.625). */
export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;

export interface Theme {
  bg: string;
  title: string;
  text: string;
  muted: string;
  codeText: string;
  codeBg: string;
  codeBorder: string;
  tableHeadBg: string;
  tableHeadText: string;
  tableRowBg: string;
  accent: string;
  /** Pozadí pro PNG diagramu — musí ladit s pozadím snímku. */
  diagramBg: string;
  titleSize?: number;
}

export const DARK_THEME: Theme = {
  bg: '0F172A',
  title: '38BDF8',
  text: 'F8FAFC',
  muted: '94A3B8',
  codeText: 'D1FADF',
  codeBg: '020617',
  codeBorder: '1E293B',
  tableHeadBg: '3B82F6',
  tableHeadText: 'F8FAFC',
  tableRowBg: '0B1220',
  accent: '38BDF8',
  diagramBg: '#0f172a',
};

export const LIGHT_THEME: Theme = {
  bg: 'FFFFFF',
  title: '1E293B',
  text: '1E293B',
  muted: '475569',
  codeText: '0F172A',
  codeBg: 'F1F5F9',
  codeBorder: 'CBD5E1',
  tableHeadBg: '3B82F6',
  tableHeadText: 'FFFFFF',
  tableRowBg: 'F8FAFC',
  accent: '00A86B',
  diagramBg: '#ffffff',
};

/** OP2 is intentionally light, independently of the app/subject theme. */
export const OP2_THEME: Theme = {
  ...LIGHT_THEME,
  title: OP2_BLUE.slice(1),
  text: '203246',
  muted: '4C6277',
  accent: OP2_BLUE.slice(1),
  tableHeadBg: OP2_BLUE.slice(1),
  titleSize: 30,
};

export const OP2_FOOTER_H = SLIDE_H * 0.115;
export const OP2_FOOTER_Y = SLIDE_H - OP2_FOOTER_H;
export const OP2_CONTENT_BOTTOM = OP2_FOOTER_Y - 0.2;

const MARGIN_X = 0.7;
const CONTENT_W = SLIDE_W - 2 * MARGIN_X;
const CONTENT_TOP = 1.32;
const CONTENT_BOTTOM = 6.85;
const CONTENT_H = CONTENT_BOTTOM - CONTENT_TOP;

const stripHtml = (s: string) => (s || '').replace(/<[^>]*>?/gm, '').trim();

/* --------------------------- autofit textu -------------------------- */

/**
 * Najde největší velikost písma, při které se text vejde do zadaného rámce.
 * Vychází z toho, že u neproporcionálního písma je šířka znaku ≈ 0,6 em.
 */
export function fitMonoFontSize(
  text: string,
  boxW: number,
  boxH: number,
  opts: { min?: number; max?: number; padding?: number } = {}
): number {
  const min = opts.min ?? 6;
  const max = opts.max ?? 13;
  const padding = opts.padding ?? 0.22; // vnitřní okraj textového pole v palcích

  const usableW = Math.max(0.5, boxW - 2 * padding) * 72; // v bodech
  const usableH = Math.max(0.3, boxH - 2 * padding) * 72;

  const rawLines = (text || '').split('\n');

  for (let size = max; size >= min; size -= 0.5) {
    const charW = size * 0.6;
    const lineH = size * 1.22;
    const perLine = Math.max(1, Math.floor(usableW / charW));

    let lines = 0;
    for (const l of rawLines) lines += Math.max(1, Math.ceil(l.length / perLine));

    if (lines * lineH <= usableH) return size;
  }
  return min;
}

/** Totéž pro proporcionální písmo odrážek (širší znaky ≈ 0,5 em). */
export function fitBodyFontSize(
  lines: string[],
  boxW: number,
  boxH: number,
  opts: { min?: number; max?: number } = {}
): number {
  const min = opts.min ?? 11;
  const max = opts.max ?? 18;
  const usableW = Math.max(0.5, boxW - 0.5) * 72;
  const usableH = Math.max(0.3, boxH - 0.2) * 72;

  for (let size = max; size >= min; size -= 0.5) {
    const charW = size * 0.5;
    const lineH = size * 1.5; // odrážky mají mezeru mezi odstavci
    const perLine = Math.max(1, Math.floor(usableW / charW));

    let total = 0;
    for (const l of lines) total += Math.max(1, Math.ceil(l.length / perLine));

    if (total * lineH <= usableH) return size;
  }
  return min;
}

/* ------------------------------ mermaid ----------------------------- */

export type { RasterImage } from '../../../shared/ui/mermaid';

/**
 * Vykreslí Mermaid do PNG v původním poměru stran (viz `utils/mermaid.ts`).
 * Ponechaná signatura kvůli stávajícím volajícím.
 */
export async function renderMermaidRaster(
  mermaidCode: string,
  bgColor: string,
  theme: MermaidTheme = 'default'
): Promise<RasterImage | null> {
  return renderMermaidRasterShared(mermaidCode, { bgColor, theme });
}

/** Zjistí poměr stran obrázku. Base64 PNG změří přímo z hlavičky i bez DOMu. */
export async function probeImageRatio(url: string): Promise<number | null> {
  if (/^data:image\/png;base64,/i.test(url)) {
    try {
      const header = Uint8Array.from(atob(url.split(',')[1].slice(0, 48)), (c) => c.charCodeAt(0));
      const view = new DataView(header.buffer);
      if (view.getUint32(0) === 0x89504e47) {
        const width = view.getUint32(16);
        const height = view.getUint32(20);
        if (width > 0 && height > 0) return width / height;
      }
    } catch {
      /* Invalid data falls through */
    }
  }

  if (typeof Image === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => done(null), 6000);
    const done = (r: number | null) => {
      clearTimeout(timeout);
      img.onload = null;
      img.onerror = null;
      resolve(r);
    };
    img.onload = () => done(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : null);
    img.onerror = () => done(null);
    img.src = url;
  });
}

/** SVG is rendered to PNG for PowerPoint/LibreOffice compatibility.
 *  Supports percent-encoded and base64 data URIs, plus CORS-enabled .svg URLs.
 *  Failed or tainted canvases return null so the caller shows a visible fallback.
 */
export async function rasterizeSvgImage(url: string): Promise<RasterImage | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  let objectUrl: string | undefined;
  try {
    let svgText: string;
    if (/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(url)) {
      const separator = url.indexOf(',');
      const metadata = url.slice(0, separator);
      const encoded = url.slice(separator + 1);
      svgText = /;base64/i.test(metadata)
        ? new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)))
        : decodeURIComponent(encoded);
    } else {
      const safeUrl = safePptxUrl(url);
      if (!safeUrl) return null;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(safeUrl, { mode: 'cors', credentials: 'omit', signal: controller.signal });
        if (!response.ok) return null;
        svgText = await response.text();
      } finally {
        clearTimeout(timeout);
      }
    }
    if (!/<svg(?:\s|>)/i.test(svgText)) return null;
    objectUrl = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
    const image = new Image();
    image.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error('SVG image load timed out.')), 8000);
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        image.onload = null;
        image.onerror = null;
        if (error) reject(error);
        else resolve();
      };
      // Set listeners before src, including for immediately available data.
      image.onload = () => finish();
      image.onerror = () => finish(new Error('SVG image could not be loaded.'));
      image.src = objectUrl!;
    });
    if (!image.naturalWidth || !image.naturalHeight) return null;
    const ratio = image.naturalWidth / image.naturalHeight;
    const scale = Math.min(
      2400 / Math.max(image.naturalWidth, image.naturalHeight),
      Math.max(1, 1200 / image.naturalWidth),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL('image/png'), ratio };
  } catch {
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/* ------------------------- skládání snímku ------------------------- */

type Box = { x: number; y: number; w: number; h: number };

/** Rozdělí svislý prostor mezi odrážky a médium podle jejich objemu. */
function splitVertical(
  hasBullets: boolean,
  bulletLines: number,
  hasMedia: boolean,
  contentH = CONTENT_H,
): { bullets?: Box; media?: Box } {
  if (hasBullets && hasMedia) {
    // Odrážky dostanou tolik, kolik potřebují, zbytek patří médiu.
    const wanted = Math.min(contentH * 0.5, 0.34 * Math.max(1, bulletLines) + 0.15);
    const bulletsH = Math.max(0.8, Math.min(wanted, contentH - 2.4));
    return {
      bullets: { x: MARGIN_X, y: CONTENT_TOP, w: CONTENT_W, h: bulletsH },
      media: {
        x: MARGIN_X,
        y: CONTENT_TOP + bulletsH + 0.18,
        w: CONTENT_W,
        h: contentH - bulletsH - 0.18,
      },
    };
  }
  if (hasBullets) {
    return { bullets: { x: MARGIN_X, y: CONTENT_TOP, w: CONTENT_W, h: contentH } };
  }
  if (hasMedia) {
    return { media: { x: MARGIN_X, y: CONTENT_TOP, w: CONTENT_W, h: contentH } };
  }
  return {};
}

export interface ComposeOptions {
  theme: Theme;
  template?: PresentationTemplate;
  /** Deck-level preference; a slide's explicit value takes precedence. */
  showBulletMarkers?: boolean;
  /** Vypnout média a exportovat jen text (režim „čistý text“). */
  textOnly?: boolean;
  fontFace?: string;
  monoFace?: string;
}

async function composeBlockListInBox(
  slide: PptxGenJS.Slide,
  blocks: ContentBlock[],
  region: Box,
  opts: ComposeOptions,
  showMarkers: boolean
): Promise<void> {
  const { theme } = opts;
  const font = opts.fontFace || 'Segoe UI';
  const mono = opts.monoFace || 'Consolas';
  const textOnly = !!opts.textOnly;

  const visibleBlocks = textOnly
    ? blocks.filter(
        (b) => b.kind === 'bullets' || b.kind === 'markdown_prose' || b.kind === 'callout'
      )
    : blocks;
  if (visibleBlocks.length === 0) return;

  const weights = visibleBlocks.map((b) => {
    if (b.kind === 'table') return Math.max(2, Math.min(5, (b.rows.length + 1) * 0.55));
    if (b.kind === 'terminal' || b.kind === 'code') return 2.2;
    if (b.kind === 'mermaid' || b.kind === 'image') return 2.5;
    if (b.kind === 'bullets') return Math.max(1.2, Math.min(2.6, b.items.length * 0.45));
    return 1.2;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const gap = 0.14;
  const usableH = Math.max(0.5, region.h - gap * Math.max(0, visibleBlocks.length - 1));

  let cursorY = region.y;
  for (let i = 0; i < visibleBlocks.length; i++) {
    const blk = visibleBlocks[i];
    const h = Math.max(0.45, usableH * (weights[i] / totalWeight));
    const box: Box = { x: region.x, y: cursorY, w: region.w, h };
    cursorY += h + gap;

    if (blk.kind === 'bullets') {
      const items = blk.items.map(stripHtml).filter(Boolean);
      if (!items.length) continue;
      const size = fitBodyFontSize(items, box.w, box.h, { min: 9, max: 16 });
      slide.addText(
        items.map((t) => ({
          text: t,
          options: {
            bullet: blk.ordered
              ? { type: 'number' as const }
              : showMarkers
                ? true
                : { characterCode: '2007' },
            fontSize: size,
            color: theme.text,
            fontFace: font,
            paraSpaceAfter: size * 0.35,
          },
        })),
        { ...box, valign: 'top', wrap: true, fit: 'shrink' }
      );
    } else if (blk.kind === 'markdown_prose') {
      const text = stripHtml(blk.markdown);
      if (!text) continue;
      const size = fitBodyFontSize([text], box.w, box.h, { min: 10, max: 15 });
      slide.addText(text, {
        ...box,
        fontSize: size,
        color: theme.text,
        fontFace: font,
        valign: 'top',
        wrap: true,
        fit: 'shrink',
      });
    } else if (blk.kind === 'callout') {
      slide.addText(`${blk.title}: ${stripHtml(blk.markdown)}`, {
        ...box,
        fontSize: 11,
        color: theme.text,
        fontFace: font,
        fill: { color: theme.codeBg },
        line: { color: theme.accent, width: 1.5 },
        valign: 'top',
        wrap: true,
        fit: 'shrink',
        margin: 8,
      });
    } else if (blk.kind === 'code') {
      const snippet = blk.snippet.replace(/\t/g, '  ');
      slide.addText(snippet, {
        ...box,
        fontSize: fitMonoFontSize(snippet, box.w, box.h, { min: 6, max: 12 }),
        color: theme.codeText,
        fontFace: mono,
        fill: { color: theme.codeBg },
        line: { color: theme.codeBorder, width: 1 },
        valign: 'top',
        wrap: true,
        fit: 'shrink',
        margin: 8,
      });
    } else if (blk.kind === 'terminal') {
      const prefix = blk.prompt ? `${blk.prompt} ` : '$ ';
      const cmd = `${prefix}${blk.command || ''}`;
      const out = blk.output || '';
      const size = fitMonoFontSize(`${cmd}\n${out}`, box.w, box.h, { min: 6, max: 12 });
      slide.addText(
        [
          { text: cmd, options: { fontSize: size, color: theme.accent, bold: true, fontFace: mono } },
          ...(out ? [{ text: '\n' + out, options: { fontSize: size, color: theme.codeText, fontFace: mono } }] : []),
        ],
        {
          ...box,
          fill: { color: theme.codeBg },
          line: { color: theme.codeBorder, width: 1 },
          valign: 'top',
          wrap: true,
          fit: 'shrink',
          margin: 8,
        }
      );
    } else if (blk.kind === 'table' && blk.headers.length) {
      const cols = blk.headers.length || 1;
      const rows = blk.rows || [];
      const rowCount = rows.length + 1;
      const perRowIn = box.h / Math.max(1, rowCount);
      const fontSize = Math.max(7, Math.min(12, Math.floor(perRowIn * 72 * 0.5)));
      const head = blk.headers.map((hd) => ({
        text: String(hd),
        options: {
          bold: true,
          color: theme.tableHeadText,
          fill: { color: theme.tableHeadBg },
          fontFace: font,
          fontSize,
          valign: 'middle' as const,
        },
      }));
      const body = rows.map((row, ri) =>
        Array.from({ length: cols }, (_, ci) => ({
          text: String(row[ci] ?? ''),
          options: {
            color: theme.text,
            fill: { color: ri % 2 === 0 ? theme.tableRowBg : theme.codeBg },
            fontFace: font,
            fontSize,
            valign: 'top' as const,
          },
        }))
      );
      slide.addTable([head, ...body], {
        x: box.x,
        y: box.y,
        w: box.w,
        colW: Array(cols).fill(box.w / cols),
        border: { type: 'solid', color: theme.codeBorder, pt: 0.5 },
        autoPage: false,
        margin: 4,
      });
    } else if (blk.kind === 'mermaid') {
      const raster = await renderMermaidRaster(
        blk.code,
        theme.diagramBg,
        theme.bg === '0F172A' ? 'dark' : 'default'
      );
      if (raster) {
        let w = box.w;
        let imgH = w / raster.ratio;
        if (imgH > box.h) {
          imgH = box.h;
          w = imgH * raster.ratio;
        }
        slide.addImage({
          data: raster.dataUrl,
          x: box.x + (box.w - w) / 2,
          y: box.y + (box.h - imgH) / 2,
          w,
          h: imgH,
        });
      } else {
        slide.addText(blk.code, {
          ...box,
          fontSize: fitMonoFontSize(blk.code, box.w, box.h, { min: 6, max: 10 }),
          color: theme.muted,
          fontFace: mono,
          fill: { color: theme.codeBg },
          line: { color: theme.codeBorder, width: 1 },
          valign: 'top',
          wrap: true,
          fit: 'shrink',
          margin: 8,
        });
      }
    } else if (blk.kind === 'image' && blk.url) {
      const captionH = blk.caption ? Math.min(0.26, box.h * 0.25) : 0;
      const picH = Math.max(0.25, box.h - captionH);
      try {
        const isSvg =
          /^data:image\/svg\+xml(?:;[^,]*)?,/i.test(blk.url) || /\.svg(?:[?#]|$)/i.test(blk.url);
        const raster = isSvg ? await rasterizeSvgImage(blk.url) : null;
        if (isSvg && !raster) throw new Error('SVG rasterization failed.');
        if (/^data:/i.test(blk.url) && !isSvg && !/;base64,/i.test(blk.url)) {
          throw new Error('Unsupported image data.');
        }

        const ratio = raster?.ratio ?? (await probeImageRatio(blk.url)) ?? 1;
        let w = Math.min(box.w, picH * ratio);
        let imgH = w / ratio;
        if (imgH > picH) {
          imgH = picH;
          w = imgH * ratio;
        }
        slide.addImage({
          ...(raster
            ? { data: raster.dataUrl }
            : /^data:image\//i.test(blk.url)
              ? { data: blk.url }
              : { path: blk.url }),
          x: box.x + (box.w - w) / 2,
          y: box.y + (picH - imgH) / 2,
          w,
          h: imgH,
          altText: blk.alt || blk.caption || 'Obrázek snímku',
        });
      } catch {
        const detail = /^data:/i.test(blk.url)
          ? 'Vložený obrazový podklad není dostupný.'
          : blk.url;
        slide.addText(`${blk.alt || 'Obrázek'}\n${detail}`, {
          x: box.x,
          y: box.y,
          w: box.w,
          h: picH,
          fontSize: 10,
          color: theme.muted,
          fontFace: font,
          valign: 'middle',
          align: 'center',
          wrap: true,
          fit: 'shrink',
          fill: { color: theme.codeBg },
          line: { color: theme.codeBorder, width: 1 },
        });
      }
      if (blk.caption) {
        slide.addText(blk.caption, {
          x: box.x,
          y: box.y + picH,
          w: box.w,
          h: captionH,
          fontSize: 9,
          italic: true,
          color: theme.muted,
          fontFace: font,
          align: 'center',
          valign: 'middle',
          wrap: true,
          fit: 'shrink',
        });
      }
    } else if (blk.kind === 'embed' && blk.url) {
      const safeUrl = safePptxUrl(blk.url);
      slide.addText(
        [
          {
            text: blk.title || 'Interaktivní simulace',
            options: { fontSize: 13, bold: true, color: theme.title, fontFace: font },
          },
          {
            text: `\nOtevřít v prohlížeči: ${blk.url}`,
            options: {
              fontSize: 10,
              color: theme.accent,
              fontFace: font,
              ...(safeUrl ? { hyperlink: { url: safeUrl, tooltip: blk.url } } : {}),
            },
          },
        ],
        {
          ...box,
          fill: { color: theme.codeBg },
          line: { color: theme.codeBorder, width: 1 },
          valign: 'middle',
          align: 'center',
          wrap: true,
          fit: 'shrink',
          margin: 8,
        }
      );
    } else if (blk.kind === 'chart' && blk.chart) {
      const rows = (blk.chart.data || []).map((d) => [
        d.label,
        `${d.value}${d.unit ? ` ${d.unit}` : ''}`,
      ]);
      if (rows.length > 0) {
        const head = [
          {
            text: blk.chart.title || 'Graf',
            options: {
              bold: true,
              color: theme.tableHeadText,
              fill: { color: theme.tableHeadBg },
              fontFace: font,
              fontSize: 10,
            },
          },
          {
            text: blk.chart.yAxisLabel || 'Hodnota',
            options: {
              bold: true,
              color: theme.tableHeadText,
              fill: { color: theme.tableHeadBg },
              fontFace: font,
              fontSize: 10,
            },
          },
        ];
        const body = rows.map((r, ri) =>
          r.map((cell) => ({
            text: cell,
            options: {
              color: theme.text,
              fill: { color: ri % 2 === 0 ? theme.tableRowBg : theme.codeBg },
              fontFace: font,
              fontSize: 9,
            },
          }))
        );
        slide.addTable([head, ...body], {
          x: box.x,
          y: box.y,
          w: box.w,
          colW: [box.w * 0.65, box.w * 0.35],
          border: { type: 'solid', color: theme.codeBorder, pt: 0.5 },
          autoPage: false,
          margin: 4,
        });
      }
    }
  }
}

async function composeMultiBlockSlideContent(
  slide: PptxGenJS.Slide,
  s: Slide,
  opts: ComposeOptions
): Promise<void> {
  const contentH = opts.template === 'op2' ? OP2_CONTENT_BOTTOM - CONTENT_TOP : CONTENT_H;
  const showMarkers = s.show_bullet_markers ?? opts.showBulletMarkers ?? true;
  const primary = s.primaryBlocks || [];
  const secondary = s.secondaryBlocks || [];

  if ((s.layout === 'split_2col' || secondary.length > 0) && secondary.length > 0) {
    const gap = 0.28;
    const leftW = (CONTENT_W - gap) * 0.46;
    const rightW = CONTENT_W - gap - leftW;
    await composeBlockListInBox(
      slide,
      primary,
      { x: MARGIN_X, y: CONTENT_TOP, w: leftW, h: contentH },
      opts,
      showMarkers
    );
    await composeBlockListInBox(
      slide,
      secondary,
      { x: MARGIN_X + leftW + gap, y: CONTENT_TOP, w: rightW, h: contentH },
      opts,
      showMarkers
    );
    return;
  }

  await composeBlockListInBox(
    slide,
    [...primary, ...secondary],
    { x: MARGIN_X, y: CONTENT_TOP, w: CONTENT_W, h: contentH },
    opts,
    showMarkers
  );
}

/**
 * Vloží obsah jednoho snímku. Nadpis a patičku řeší volající,
 * tady se skládá výhradně obsahová část.
 */
export async function composeSlideContent(
  slide: PptxGenJS.Slide,
  s: Slide,
  opts: ComposeOptions
): Promise<void> {
  if (
    (Array.isArray(s.primaryBlocks) && s.primaryBlocks.length > 0) ||
    (Array.isArray(s.secondaryBlocks) && s.secondaryBlocks.length > 0)
  ) {
    await composeMultiBlockSlideContent(slide, s, opts);
    return;
  }

  const { theme } = opts;
  const font = opts.fontFace || 'Segoe UI';
  const mono = opts.monoFace || 'Consolas';
  const textOnly = !!opts.textOnly;

  // Hidden content survives type changes, but may not leak into another type.
  const code = s.type === 'code_walkthrough' && s.content.code?.snippet ? s.content.code : undefined;
  const terminal = s.type === 'terminal_output' && (s.content.terminal?.command || s.content.terminal?.output) ? s.content.terminal : undefined;
  const mermaidCode = s.type === 'network_topology' ? s.content.mermaid_diagram : undefined;
  const table = s.type === 'table' && s.content.table?.headers?.length ? s.content.table : undefined;
  const images = s.type === 'image' ? (s.content.images || []).filter((i) => i.url) : [];
  const embed = s.type === 'embed' && s.content.embed?.url ? s.content.embed : undefined;
  const blocks = s.type === 'blocks' && s.content.blocks?.length ? s.content.blocks : undefined;

  const bullets = (s.content.bullet_points || []).map(stripHtml).filter(Boolean);
  let hasBullets = bullets.length > 0;
  
  if (blocks) {
    // Pro bloky nechceme standardní seznam odrážek, protože bullet_points využijeme
    // jako podtitul a zápatí "Zapamatuj si" rovnou v media boxu.
    hasBullets = false;
  }

  const mediaKind: 'code' | 'terminal' | 'mermaid' | 'table' | 'images' | 'embed' | 'blocks' | null = textOnly
    ? null
    : code
      ? 'code'
      : terminal
        ? 'terminal'
        : mermaidCode
          ? 'mermaid'
          : table
            ? 'table'
            : images.length
              ? 'images'
              : embed
                ? 'embed'
                : blocks
                  ? 'blocks'
                  : null;

  const layout = splitVertical(
    hasBullets, bullets.length, mediaKind !== null,
    opts.template === 'op2' ? OP2_CONTENT_BOTTOM - CONTENT_TOP : CONTENT_H,
  );
  const showMarkers = s.show_bullet_markers ?? opts.showBulletMarkers ?? true;

  /* --- odrážky --- */
  if (layout.bullets && hasBullets) {
    const size = fitBodyFontSize(bullets, layout.bullets.w, layout.bullets.h, {
      min: mediaKind ? 10 : 13,
      max: mediaKind ? 15 : 20,
    });
    slide.addText(
      bullets.map((t) => ({
        text: t,
        options: {
          // An invisible Unicode space preserves the native list paragraphs
          // and identical hanging indent. `bullet:false` resets both in OOXML.
          bullet: showMarkers ? true : { characterCode: '2007' },
          fontSize: size,
          color: theme.text,
          fontFace: font,
          paraSpaceAfter: size * 0.45,
        },
      })),
      {
        ...layout.bullets,
        valign: 'top',
        wrap: true,
        fit: 'shrink',
      }
    );
  }

  if (!layout.media || !mediaKind) return;
  const box = layout.media;

  /* --- kód --- */
  if (mediaKind === 'code' && code) {
    const label = `${(code.language || 'kód').toUpperCase()}${
      code.highlight_lines ? `  •  řádky ${code.highlight_lines}` : ''
    }`;
    slide.addText(label, {
      x: box.x,
      y: box.y,
      w: box.w,
      h: 0.26,
      fontSize: 10,
      bold: true,
      color: theme.accent,
      fontFace: font,
      valign: 'middle',
    });

    const bodyBox = { x: box.x, y: box.y + 0.3, w: box.w, h: box.h - 0.3 };
    const snippet = code.snippet.replace(/\t/g, '  ');
    slide.addText(snippet, {
      ...bodyBox,
      fontSize: fitMonoFontSize(snippet, bodyBox.w, bodyBox.h, { min: 6, max: 13 }),
      color: theme.codeText,
      fontFace: mono,
      fill: { color: theme.codeBg },
      line: { color: theme.codeBorder, width: 1 },
      valign: 'top',
      wrap: true,
      fit: 'shrink',
      margin: 8,
    });
    return;
  }

  /* --- terminál --- */
  if (mediaKind === 'terminal' && terminal) {
    slide.addText('Terminál', {
      x: box.x,
      y: box.y,
      w: box.w,
      h: 0.26,
      fontSize: 10,
      bold: true,
      color: theme.accent,
      fontFace: font,
      valign: 'middle',
    });

    const bodyBox = { x: box.x, y: box.y + 0.3, w: box.w, h: box.h - 0.3 };
    const cmd = `$ ${terminal.command || ''}`;
    const out = terminal.output || '';
    const whole = `${cmd}\n${out}`;
    const size = fitMonoFontSize(whole, bodyBox.w, bodyBox.h, { min: 6, max: 13 });

    slide.addText(
      [
        { text: cmd, options: { fontSize: size, color: theme.accent, bold: true, fontFace: mono } },
        { text: '\n' + out, options: { fontSize: size, color: theme.codeText, fontFace: mono } },
      ],
      {
        ...bodyBox,
        fill: { color: theme.codeBg },
        line: { color: theme.codeBorder, width: 1 },
        valign: 'top',
        wrap: true,
        fit: 'shrink',
        margin: 8,
      }
    );
    return;
  }

  /* --- Mermaid diagram --- */
  if (mediaKind === 'mermaid' && mermaidCode) {
    const raster = await renderMermaidRaster(
      mermaidCode,
      theme.diagramBg,
      theme.bg === '0F172A' ? 'dark' : 'default'
    );

    if (raster) {
      // Vepsat do rámce se zachováním poměru stran a vycentrovat
      let w = box.w;
      let h = w / raster.ratio;
      if (h > box.h) {
        h = box.h;
        w = h * raster.ratio;
      }
      slide.addImage({
        data: raster.dataUrl,
        x: box.x + (box.w - w) / 2,
        y: box.y + (box.h - h) / 2,
        w,
        h,
      });
    } else {
      // Bez vykresleného diagramu alespoň zdrojový zápis, ať se obsah neztratí
      const size = fitMonoFontSize(mermaidCode, box.w, box.h, { min: 6, max: 11 });
      slide.addText(mermaidCode, {
        ...box,
        fontSize: size,
        color: theme.muted,
        fontFace: mono,
        fill: { color: theme.codeBg },
        line: { color: theme.codeBorder, width: 1 },
        valign: 'top',
        wrap: true,
        fit: 'shrink',
        margin: 8,
      });
    }
    return;
  }

  /* --- tabulka (nativní, editovatelná) --- */
  if (mediaKind === 'table' && table) {
    const cols = table.headers.length || 1;
    const rows = table.rows || [];
    const rowCount = rows.length + 1;

    // Velikost písma podle počtu řádků, ať se tabulka vejde do rámce
    const perRowIn = box.h / Math.max(1, rowCount);
    let fontSize = Math.max(7, Math.min(13, Math.floor(perRowIn * 72 * 0.5)));
    let rowHeights: number[] | undefined;
    if (opts.template === 'op2') {
      const textRows = [table.headers, ...rows];
      const measureRows = (size: number) => {
        const charsPerLine = Math.max(1, Math.floor(((box.w / cols) * 72 - 8) / (size * 0.56)));
        return textRows.map(row => {
          const lines = Math.max(1, ...row.map(cell => String(cell).split('\n')
            .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0)));
          return (lines * size * 1.35 + 8) / 72;
        });
      };
      rowHeights = measureRows(fontSize);
      while (rowHeights.reduce((a, b) => a + b, 0) > box.h && fontSize > 7) {
        fontSize -= 0.5;
        rowHeights = measureRows(fontSize);
      }
      // OOXML table geometry must remain in the content region, not grow into
      // the school footer. Very dense tables should be split by their author.
      const total = rowHeights.reduce((a, b) => a + b, 0);
      if (total > box.h) rowHeights = rowHeights.map(h => h * box.h / total);
    }

    const head = table.headers.map((h) => ({
      text: String(h),
      options: {
        bold: true,
        color: theme.tableHeadText,
        fill: { color: theme.tableHeadBg },
        fontFace: font,
        fontSize,
        valign: 'middle' as const,
      },
    }));

    const body = rows.map((row, ri) =>
      Array.from({ length: cols }, (_, ci) => ({
        text: String(row[ci] ?? ''),
        options: {
          color: theme.text,
          fill: { color: ri % 2 === 0 ? theme.tableRowBg : theme.codeBg },
          fontFace: font,
          fontSize,
          valign: 'top' as const,
        },
      }))
    );

    slide.addTable([head, ...body], {
      x: box.x,
      y: box.y,
      w: box.w,
      colW: Array(cols).fill(box.w / cols),
      border: { type: 'solid', color: theme.codeBorder, pt: 0.5 },
      autoPage: false,
      margin: 4,
      ...(rowHeights ? { rowH: rowHeights } : {}),
    });
    return;
  }

  /* --- obrázky se zachováním poměru stran --- */
  if (mediaKind === 'images' && images.length) {
    const count = images.length;
    const cols = count === 1 ? 1 : 2;
    const rows = Math.ceil(count / cols);
    const gap = 0.18;
    const cellW = (box.w - gap * (cols - 1)) / cols;
    const cellH = (box.h - gap * (rows - 1)) / rows;

    for (let i = 0; i < count; i++) {
      const img = images[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cellX = box.x + col * (cellW + gap);
      const cellY = box.y + row * (cellH + gap);
      const captionH = img.caption ? Math.min(0.26, cellH * 0.25) : 0;
      const picH = cellH - captionH;

      try {
        const isSvg = /^data:image\/svg\+xml(?:;[^,]*)?,/i.test(img.url) || /\.svg(?:[?#]|$)/i.test(img.url);
        const raster = isSvg ? await rasterizeSvgImage(img.url) : null;
        if (isSvg && !raster) throw new Error('SVG rasterization failed.');
        if (/^data:/i.test(img.url) && !isSvg && !/;base64,/i.test(img.url)) throw new Error('Unsupported image data.');
        
        const ratio = raster?.ratio ?? await probeImageRatio(img.url) ?? 1;
        const w = Math.min(cellW, picH * ratio);
        const h = w / ratio;
        slide.addImage({
          ...(raster ? { data: raster.dataUrl } : /^data:image\//i.test(img.url) ? { data: img.url } : { path: img.url }),
          x: cellX + (cellW - w) / 2,
          y: cellY + (picH - h) / 2,
          w, h, altText: img.caption || 'Obrázek snímku',
        });
      } catch {
        const detail = /^data:/i.test(img.url) ? 'Vložený obrazový podklad není dostupný.' : img.url;
        slide.addText(`Obrázek se nepodařilo vložit.\n${detail}`, {
          x: cellX,
          y: cellY,
          w: cellW,
          h: picH,
          fontSize: 10,
          color: theme.muted,
          fontFace: font,
          valign: 'middle',
          align: 'center',
          wrap: true,
          fit: 'shrink',
          fill: { color: theme.codeBg },
          line: { color: theme.codeBorder, width: 1 },
        });
      }

      if (img.caption) {
        slide.addText(img.caption, {
          x: cellX,
          y: cellY + picH,
          w: cellW,
          h: captionH,
          fontSize: 10,
          italic: true,
          color: theme.muted,
          fontFace: font,
          align: 'center',
          valign: 'middle',
          wrap: true,
          fit: 'shrink',
        });
      }
    }
    return;
  }
  /* --- vizuální bloky --- */
  if (mediaKind === 'blocks' && blocks && blocks.length) {
    let currentY = box.y;
    
    // Podtitul
    if (bullets && bullets.length > 0) {
      slide.addText(bullets[0], {
        x: box.x, y: currentY, w: box.w, h: 0.4,
        fontSize: 14, color: theme.muted, fontFace: font,
        valign: 'top', align: 'center', wrap: true
      });
      currentY += 0.5;
    }
    
    // Zápatí (Alert)
    const alertMsg = bullets && bullets.length > 1 ? bullets.slice(1).join('\n') : null;
    const alertH = alertMsg ? 0.6 : 0;
    
    const style = s.content.blocks_style || 'grid';

    // Výpočet karet
    const count = blocks.length;
    let cols = 1, rows = count;
    if (style === 'grid') {
      cols = count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 2 : 3;
      rows = Math.ceil(count / cols);
    }
    
    const gap = 0.18;
    const availableH = box.h - (currentY - box.y) - (alertH > 0 ? alertH + 0.2 : 0);
    const cellW = (box.w - gap * (cols - 1)) / cols;
    const cellH = (availableH - gap * (rows - 1)) / rows;

    for (let i = 0; i < count; i++) {
      const b = blocks[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cellX = style === 'list' || style === 'timeline' ? box.x + 0.5 : box.x + col * (cellW + gap);
      const effectiveW = style === 'list' || style === 'timeline' ? box.w - 1 : cellW;
      const cellY = currentY + row * (cellH + gap);
      
      const textProps: PptxGenJS.TextProps[] = [];
      if (b.title) {
        textProps.push({ text: (b.icon || String(i + 1)) + '  ' + b.title, options: { bold: true, fontSize: 13, color: theme.title } });
      }
      textProps.push({ text: (b.title ? '\n\n' : '') + b.text, options: { fontSize: 11, color: theme.text } });
      
      slide.addText(textProps, {
        x: cellX, y: cellY, w: effectiveW, h: cellH,
        valign: 'top', align: 'left', wrap: true, fit: 'shrink',
        fill: { color: theme.codeBg },
        line: { color: '#3b82f6', width: 2 },
        margin: 10,
        fontFace: font
      });
    }
    
    // Vykreslení Alertu dole
    if (alertMsg) {
      slide.addText('⚡ Zapamatuj si: ' + alertMsg, {
        x: box.x, y: box.y + box.h - alertH, w: box.w, h: alertH,
        fontSize: 12, bold: true, color: '#ca8a04', fontFace: font,
        fill: { color: '#fef08a' },
        valign: 'middle', align: 'center', wrap: true, margin: 8
      });
    }
    return;
  }

  /* --- embed: do PPTX nepatří živý iframe, dáme klikací odkaz --- */
  if (mediaKind === 'embed' && embed) {
    slide.addText(
      [
        {
          text: embed.title || 'Interaktivní simulace',
          options: { fontSize: 16, bold: true, color: theme.title, fontFace: font },
        },
        {
          text: '\nOtevřít v prohlížeči: ' + embed.url,
          options: {
            fontSize: 12,
            color: theme.accent,
            fontFace: font,
            ...(safePptxUrl(embed.url) ? { hyperlink: { url: safePptxUrl(embed.url)!, tooltip: embed.url } } : {}),
          },
        },
        {
          text: '\n\nPoznámka: vložený web nelze do PowerPointu uložit, proto je zde odkaz.',
          options: { fontSize: 10, italic: true, color: theme.muted, fontFace: font },
        },
      ],
      {
        ...box,
        fill: { color: theme.codeBg },
        line: { color: theme.codeBorder, width: 1 },
        valign: 'middle',
        align: 'center',
        wrap: true,
        fit: 'shrink',
        margin: 12,
      }
    );
  }
}

/** Nadpis snímku s autofitem — dlouhý nadpis se zmenší, nikdy nepřeteče. */
export function addSlideTitle(slide: PptxGenJS.Slide, title: string, theme: Theme, fontFace = 'Segoe UI') {
  const t = stripHtml(title);
  const size = (t.length > 90 ? 17 : t.length > 60 ? 20 : t.length > 40 ? 22 : 24) * ((theme.titleSize ?? 24) / 24);
  slide.addText(t, {
    x: MARGIN_X,
    y: 0.42,
    w: CONTENT_W,
    h: 0.8,
    fontSize: size,
    bold: true,
    color: theme.title,
    fontFace,
    valign: 'middle',
    wrap: true,
    fit: 'shrink',
  });
}

/** Patička s číslem snímku. */
export function addSlideFooter(
  slide: PptxGenJS.Slide,
  left: string,
  right: string,
  theme: Theme,
  fontFace = 'Segoe UI'
) {
  slide.addText(left, {
    x: MARGIN_X,
    y: 6.95,
    w: CONTENT_W * 0.6,
    h: 0.35,
    fontSize: 9,
    color: theme.muted,
    fontFace,
    valign: 'middle',
  });
  slide.addText(right, {
    x: MARGIN_X + CONTENT_W * 0.6,
    y: 6.95,
    w: CONTENT_W * 0.4,
    h: 0.35,
    fontSize: 9,
    color: theme.muted,
    fontFace,
    align: 'right',
    valign: 'middle',
  });
}

/** Web links only: source text is still exported when its URL is unsafe. */
export function safePptxUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Reserved footer with embedded, proportionally sized original school logo. */
export function addOp2Footer(slide: PptxGenJS.Slide, subject: string, page: string) {
  const blue = OP2_BLUE.slice(1);
  slide.addShape('rect', {
    x: 0, y: OP2_FOOTER_Y, w: SLIDE_W, h: OP2_FOOTER_H,
    fill: { color: blue }, line: { color: blue, transparency: 100 },
  });
  const logoW = 3.1;
  const logoH = logoW / (594.96 / 141.75);
  slide.addImage({
    data: OP2_LOGO_PNG_DATA_URI,
    x: MARGIN_X, y: OP2_FOOTER_Y + (OP2_FOOTER_H - logoH) / 2,
    w: logoW, h: logoH, altText: 'SPŠE Františka Křižíka',
  });
  slide.addText(subject, {
    x: 4.2, y: OP2_FOOTER_Y + 0.2, w: 6.6, h: OP2_FOOTER_H - 0.4,
    fontSize: 11, fontFace: 'Calibri', color: 'FFFFFF',
    align: 'right', valign: 'middle', fit: 'shrink', margin: 0,
  });
  slide.addText(page, {
    x: 11.05, y: OP2_FOOTER_Y + 0.2, w: 1.58, h: OP2_FOOTER_H - 0.4,
    fontSize: 11, fontFace: 'Calibri', color: 'FFFFFF',
    align: 'right', valign: 'middle', fit: 'shrink', margin: 0,
  });
}

export const PPTX_CONTENT = { MARGIN_X, CONTENT_W, CONTENT_TOP, CONTENT_H };
export type { PptxGenJS };
