/**
 * HTML export prezentace (Reveal.js) – čistá funkce bez závislosti na Reactu a DOM.
 *
 * Vstup: deck + zvolené téma. Výstup: kompletní samostatný HTML dokument.
 * Díky tomu se dá šablona testovat izolovaně (viz `revealHtml.test.ts`)
 * a stejný výstup používá stažení i publikace na GitHub Pages.
 *
 * Poznámka k layoutu: Reveal (fixní 1200×675, center:true) si každou
 * <section> centruje sám; obsah proto balíme do vnitřního flex divu
 * a nesaháme na `.reveal .slides section` (viz oprava „snímky u spodní hrany“).
 */

import type { ContentBlock } from '../../../core/types/content';
import { LectureDeck, Slide } from '../../../core/types/presentation';
import { escapeHtml } from '../../../core/utils/html';
import { sanitizeInlineHtml } from '../../../core/utils/sanitizer';
import { cleanMermaid } from '../../../shared/ui/mermaid';
import { OP2_BLUE, OP2_LOGO_SVG_DATA_URI } from '../../../shared/theme/op2Brand';
import { HEADING_FONTS, BODY_FONTS, getFontFamily } from '../../../shared/theme/fonts';
import op2Css from '../../../shared/theme/op2.css?raw';
import {
  SUBJECT_THEMES,
  SubjectTheme,
  ColorScheme,
  watermarkSvg as buildWatermarkSvg,
  readSubjectThemeFromDom,
  readColorSchemeFromDom,
} from '../../../shared/theme/subjectTheme';

/** Verze knihoven načítaných z CDN – na jednom místě, aby se daly zvednout společně. */
export const REVEAL_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/reveal.js/4.5.0';
export const HLJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0';
export const MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js';

export interface RevealHtmlOptions {
  subjectTheme: SubjectTheme;
  colorScheme: ColorScheme;
}

/** Aktuální téma aplikace (atributy na <html>), pro použití z UI. */
export function currentRevealHtmlOptions(): RevealHtmlOptions {
  return { subjectTheme: readSubjectThemeFromDom(), colorScheme: readColorSchemeFromDom() };
}

function safeWebUrl(value?: string, image = false): string | undefined {
  if (!value) return undefined;
  if (image && /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
  // SVG in an <img> is an inert image context, never injected as document HTML.
  if (image && /^data:image\/svg\+xml(?:;charset=[\w-]+)?(?:;base64)?,/i.test(value)) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Bullets are independent; specialised media obey exactly the preview's type. */
function renderMedia(s: Slide): string {
  if (s.type === 'code_walkthrough' && s.content.code) {
    const code = s.content.code;
    return `<div class="slide-code" style="text-align:left;margin-top:15px;"><pre style="width:100%;box-sizing:border-box;margin:0;"><code class="language-${escapeHtml(code.language || 'cpp')}"${code.highlight_lines ? ` data-line-numbers="${escapeHtml(code.highlight_lines)}"` : ''} style="padding:16px;border-radius:10px;font-size:0.55em;line-height:1.4;">${escapeHtml(code.snippet)}</code></pre></div>`;
  }
  if (s.type === 'terminal_output' && s.content.terminal) {
    return `<div class="slide-terminal" style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:16px;text-align:left;font-family:monospace;font-size:0.55em;margin-top:15px;box-shadow:0 10px 25px rgba(0,0,0,0.5);"><div class="terminal-command" style="color:#4ade80;font-weight:bold;margin-bottom:8px;display:flex;align-items:center;gap:6px;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#ef4444;"></span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#eab308;"></span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#22c55e;"></span><span style="margin-left:8px;">spse@lab:~$ ${escapeHtml(s.content.terminal.command)}</span></div><pre style="color:#e2e8f0;margin:0;white-space:pre-wrap;line-height:1.4;">${escapeHtml(s.content.terminal.output)}</pre></div>`;
  }
  if (s.type === 'embed' && s.content.embed) {
    const embed = s.content.embed;
    const url = safeWebUrl(embed.url);
    return url
      ? `<div class="slide-embed"><iframe src="${escapeHtml(url)}" title="${escapeHtml(embed.title || 'Vložený obsah')}" allowfullscreen loading="lazy" referrerpolicy="no-referrer"></iframe></div>`
      : `<p class="media-fallback">${escapeHtml(embed.title || 'Vložený obsah')} — chybí platná HTTP(S) adresa.</p>`;
  }
  if (s.type === 'network_topology' && s.content.mermaid_diagram) {
    return `<div class="mermaid" style="margin-top:15px;text-align:center;">${escapeHtml(cleanMermaid(s.content.mermaid_diagram))}</div>`;
  }
  if (s.type === 'table' && s.content.table?.headers.length) {
    const table = s.content.table;
    return `<div class="slide-table"><table><thead><tr>${table.headers.map(h => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${(table.rows || []).map(row => `<tr>${row.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  if (s.type === 'image' && s.content.images?.length) {
    return `<div class="slide-gallery" data-image-count="${s.content.images.length}">${s.content.images.map(image => {
      const url = safeWebUrl(image.url, true);
      return `<figure>${url
        ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(image.caption || 'Obrázek snímku')}" loading="lazy">`
        : '<p class="media-fallback">Chybí platná adresa obrázku.</p>'}${image.caption ? `<figcaption>${escapeHtml(image.caption)}</figcaption>` : ''}</figure>`;
    }).join('')}</div>`;
  }
  if (s.type === 'blocks' && s.content.blocks?.length) {
    const style = s.content.blocks_style || 'grid';
    let blocksHtml: string;

    if (style === 'list') {
      blocksHtml = `<div class="slide-blocks" style="display:flex;flex-direction:column;gap:12px;width:100%;max-width:800px;margin:0 auto;padding:0 10px;overflow-y:auto;min-height:0;">${s.content.blocks.map((b, i) => {
        const iconStr = b.icon || String(i + 1);
        const isLongIcon = iconStr.length > 2;
        const iconStyle = isLongIcon 
          ? 'padding:4px 10px;border-radius:6px;font-size:12px;width:fit-content;' 
          : 'width:36px;height:36px;border-radius:50%;font-size:16px;';
        return `<div class="visual-block" style="display:flex;align-items:center;padding:12px;border-radius:12px;text-align:left;"><div style="${iconStyle}background:#3b82f6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;margin-right:16px;flex-shrink:0;box-shadow:0 2px 4px rgba(0,0,0,0.1);line-height:1;text-align:center;">${escapeHtml(iconStr)}</div><div>${b.title ? `<h4 style="margin:0 0 4px 0;font-size:0.9em;font-weight:bold;">${escapeHtml(b.title)}</h4>` : ''}<p style="margin:0;font-size:0.75em;line-height:1.4;white-space:pre-wrap;opacity:0.9;">${escapeHtml(b.text)}</p></div></div>`;
      }).join('')}</div>`;
    } else if (style === 'timeline') {
      blocksHtml = `<div class="slide-blocks" style="display:flex;flex-direction:column;gap:0;width:100%;max-width:700px;margin:0 auto;padding:0 10px;overflow-y:auto;min-height:0;position:relative;">
        <div style="position:absolute;left:34px;top:10px;bottom:10px;width:2px;background:rgba(128,128,128,0.3);"></div>
        ${s.content.blocks.map((b, i) => {
        const iconStr = b.icon || String(i + 1);
        const isLongIcon = iconStr.length > 2;
        const iconStyle = isLongIcon 
          ? 'padding:2px 8px;border-radius:6px;font-size:11px;width:fit-content;margin-top:4px;' 
          : 'width:28px;height:28px;border-radius:50%;font-size:12px;margin-top:4px;margin-left:11px;';
        return `<div style="display:flex;padding:12px 0;position:relative;"><div style="${iconStyle}background:#3b82f6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;position:relative;z-index:10;box-shadow:0 2px 4px rgba(0,0,0,0.2);line-height:1;text-align:center;">${escapeHtml(iconStr)}</div><div class="visual-block" style="margin-left:20px;flex:1;padding:12px;border-radius:12px;text-align:left;">${b.title ? `<h4 style="margin:0 0 4px 0;font-size:0.9em;font-weight:bold;">${escapeHtml(b.title)}</h4>` : ''}<p style="margin:0;font-size:0.75em;line-height:1.4;white-space:pre-wrap;opacity:0.9;">${escapeHtml(b.text)}</p></div></div>`;
      }).join('')}</div>`;
    } else {
      blocksHtml = `<div class="slide-blocks" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:16px;width:100%;padding:0 10px;overflow-y:auto;min-height:0;">${s.content.blocks.map((b, i) => {
        const iconStr = b.icon || String(i + 1);
        const isLongIcon = iconStr.length > 2;
        const iconStyle = isLongIcon 
          ? 'padding:4px 10px;border-radius:6px;font-size:12px;width:fit-content;' 
          : 'width:32px;height:32px;border-radius:50%;font-size:14px;';
        return `<div class="visual-block"><div style="${iconStyle}background:#3b82f6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;margin-bottom:10px;box-shadow:0 2px 4px rgba(0,0,0,0.1);line-height:1;text-align:center;">${escapeHtml(iconStr)}</div>${b.title ? `<h4 style="margin:0 0 6px 0;font-size:0.9em;font-weight:bold;">${escapeHtml(b.title)}</h4>` : ''}<p style="margin:0;font-size:0.75em;line-height:1.4;white-space:pre-wrap;opacity:0.9;">${escapeHtml(b.text)}</p></div>`;
      }).join('')}</div>`;
    }

    return `<div style="display:flex;flex-direction:column;align-items:center;width:100%;height:100%;">${s.content.bullet_points?.[0] ? `<p style="text-align:center;font-size:0.9em;opacity:0.8;margin-bottom:16px;flex-shrink:0;">${escapeHtml(s.content.bullet_points[0])}</p>` : ''}${blocksHtml}${s.content.bullet_points && s.content.bullet_points.length > 1 ? `<div style="margin-top:20px;background:rgba(234, 179, 8, 0.15);color:#eab308;border:1px solid rgba(234, 179, 8, 0.3);padding:10px 14px;border-radius:8px;display:flex;align-items:center;gap:10px;width:100%;max-width:800px;font-size:0.75em;flex-shrink:0;"><div style="width:20px;height:20px;background:#eab308;color:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;font-size:12px;">⚡</div><p style="margin:0;"><strong>Zapamatuj si:</strong> ${escapeHtml(s.content.bullet_points.slice(1).join('\n'))}</p></div>` : ''}</div>`;
  }
  return '';
}

export function buildRevealHtml(deck: LectureDeck, options: RevealHtmlOptions): string {
  const defaultHeadingFont = getFontFamily(deck.font_heading, HEADING_FONTS);
  const defaultBodyFont = getFontFamily(deck.font_body, BODY_FONTS);
  const { subjectTheme: currentSubjectTheme, colorScheme } = options;
  const palette = SUBJECT_THEMES[currentSubjectTheme].palette;
  const watermarkSvg = buildWatermarkSvg(currentSubjectTheme);
  const isOp2 = deck.template === 'op2';
  const footer = (page: string) => `<footer class="op2-footer"><img class="op2-logo" src="${escapeHtml(OP2_LOGO_SVG_DATA_URI)}" alt="SPŠE Františka Křižíka" width="594.96" height="141.75"><span class="op2-footer-subject">${escapeHtml(deck.subject)}</span><span class="op2-footer-page">${escapeHtml(page)}</span></footer>`;

  const getSlideBgColor = (scheme?: 'white' | 'blue') => {
    if (isOp2) {
      return (scheme ?? deck.op2_color_scheme ?? 'white') === 'blue' ? OP2_BLUE : '#ffffff';
    }
    return colorScheme === 'light' ? '#f8fafc' : '#0b0f19';
  };

  const frame = (title: string, content: string, page: string, kind = 'content', notes?: string, slideHeadingFont?: string, slideWatermark?: boolean, slideOpacity?: number, slideScheme?: 'white' | 'blue', slideTextColor?: string, slideHeadingColor?: string, slideBodyColor?: string) => {
    const note = notes ? `<aside class="notes">${escapeHtml(notes)}</aside>` : '';
    const hFont = slideHeadingFont ?? defaultHeadingFont;
    const effectiveScheme = slideScheme ?? deck.op2_color_scheme ?? 'white';
    const effectiveOpacity = slideOpacity ?? deck.watermark_opacity ?? (effectiveScheme === 'blue' ? 0.06 : 0.035);
    const effectiveTextColor = slideTextColor ?? deck.text_color;
    const effectiveHeadingColor = slideHeadingColor ?? deck.color_heading ?? effectiveTextColor;
    const effectiveBodyColor = slideBodyColor ?? deck.color_body ?? effectiveTextColor;
    const colorStyle = effectiveBodyColor ? `color:${escapeHtml(effectiveBodyColor)} !important;` : '';
    const hStyle = [
      hFont ? `font-family:${escapeHtml(hFont)}` : '',
      effectiveHeadingColor ? `color:${escapeHtml(effectiveHeadingColor)} !important` : '',
    ].filter(Boolean).join(';');
    const hAttr = hStyle ? ` style="${hStyle};"` : '';
    const slideBg = getSlideBgColor(effectiveScheme);

    if (isOp2) {
      const showWm = slideWatermark ?? deck.watermark ?? true;
      const watermarkColor = effectiveScheme === 'blue' ? '#ffffff' : OP2_BLUE;
      const currentOp2WmSvg = (
        `<svg width="260" height="260" viewBox="0 0 24 24" fill="none" stroke="${watermarkColor}" ` +
        'stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" ' +
        `style="position:absolute;right:-20px;bottom:-20px;opacity:${effectiveOpacity};pointer-events:none;z-index:0;">` +
        SUBJECT_THEMES[currentSubjectTheme].watermarkPaths +
        '</svg>'
      );
      return `<section data-page-kind="${kind}" data-background-color="${slideBg}"><div class="op2-slide" data-op2-scheme="${effectiveScheme}" style="--op2-blue:${OP2_BLUE};${colorStyle}">${showWm ? currentOp2WmSvg : ''}<header class="op2-heading"><h2${hAttr}>${escapeHtml(title)}</h2></header><div class="op2-content">${content}</div>${footer(page)}</div>${note}</section>`;
    }
    const titleColor = effectiveHeadingColor ?? palette.titleColor;
    return `<section data-page-kind="${kind}" data-background-color="${slideBg}"><div style="position:relative;overflow:hidden;box-sizing:border-box;padding:30px 40px;text-align:left;width:100%;height:100%;display:flex;flex-direction:column;${colorStyle}">${watermarkSvg}<h2 style="color:${titleColor};border-bottom:2px solid ${palette.border};padding-bottom:12px;margin-bottom:24px;position:relative;z-index:1;font-size:1.4em;line-height:1.2;text-align:left;flex-shrink:0;${hFont ? `font-family:${escapeHtml(hFont)};` : ''}">${escapeHtml(title)}</h2><div style="position:relative;z-index:1;overflow:auto;max-height:500px;">${content}</div></div>${note}</section>`;
  };

function renderCanonicalBlockHtml(block: ContentBlock, showMarkers: boolean, isOp2: boolean): string {
  switch (block.kind) {
    case 'markdown_prose':
      return `<p style="font-size:0.62em;line-height:1.5;margin:0 0 10px 0;">${sanitizeInlineHtml(block.markdown)}</p>`;
    case 'bullets': {
      if (!block.items.length) return '';
      const tag = block.ordered ? 'ol' : 'ul';
      return `<${tag}${!block.ordered && !showMarkers ? ' data-bullet-markers="hidden"' : ''}${isOp2 ? '' : ` style="text-align:left;font-size:0.62em;line-height:1.55;margin:0 0 10px 0;padding-left:${block.ordered || showMarkers ? '1.5em' : '0'};display:flex;flex-direction:column;gap:8px;${!block.ordered && !showMarkers ? 'list-style:none;' : ''}"`}>${block.items.map((b) => `<li style="margin-bottom:3px;">${sanitizeInlineHtml(b)}</li>`).join('')}</${tag}>`;
    }
    case 'code':
      return `<div class="slide-code" style="text-align:left;margin-top:10px;">${block.filename ? `<div style="font-size:0.45em;font-family:monospace;opacity:0.75;margin-bottom:4px;">${escapeHtml(block.filename)}</div>` : ''}<pre style="width:100%;box-sizing:border-box;margin:0;"><code class="language-${escapeHtml(block.language || 'text')}" style="padding:14px;border-radius:10px;font-size:0.52em;line-height:1.38;">${escapeHtml(block.snippet)}</code></pre></div>`;
    case 'terminal':
      return `<div class="slide-terminal" style="background:#020617;border:1px solid #1e293b;border-radius:12px;padding:14px;text-align:left;font-family:monospace;font-size:0.52em;margin-top:10px;"><div class="terminal-command" style="color:#4ade80;font-weight:bold;margin-bottom:6px;"><span>${escapeHtml(block.prompt || 'spse@lab:~$')} ${escapeHtml(block.command)}</span></div>${block.output ? `<pre style="color:#e2e8f0;margin:0;white-space:pre-wrap;line-height:1.38;">${escapeHtml(block.output)}</pre>` : ''}</div>`;
    case 'table':
      if (!block.headers.length) return '';
      return `<div class="slide-table"><table><thead><tr>${block.headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${block.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    case 'callout':
      return `<div style="margin-top:10px;padding:10px 14px;border-left:4px solid #3b82f6;background:rgba(59,130,246,0.08);border-radius:6px;font-size:0.58em;"><strong>${escapeHtml(block.title)}</strong><div>${escapeHtml(block.markdown)}</div></div>`;
    case 'mermaid':
      return `<div class="mermaid" style="margin-top:12px;text-align:center;">${escapeHtml(cleanMermaid(block.code))}</div>`;
    case 'image': {
      const url = safeWebUrl(block.url, true);
      return `<figure style="margin:10px 0;text-align:center;">${url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(block.alt)}" loading="lazy" style="max-height:280px;">` : '<p class="media-fallback">Chybí platná adresa obrázku.</p>'}${block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : ''}</figure>`;
    }
    case 'embed': {
      const url = safeWebUrl(block.url);
      return url
        ? `<div class="slide-embed"><iframe src="${escapeHtml(url)}" title="${escapeHtml(block.title || 'Vložený obsah')}" allowfullscreen loading="lazy" referrerpolicy="no-referrer"></iframe></div>`
        : `<p class="media-fallback">${escapeHtml(block.title || 'Vložený obsah')} — chybí platná HTTP(S) adresa.</p>`;
    }
    default:
      return '';
  }
}

function renderMultiBlockSlideHtml(s: Slide, showMarkers: boolean, isOp2: boolean): string {
  const primary = (s.primaryBlocks || []).map((b) => renderCanonicalBlockHtml(b, showMarkers, isOp2)).join('');
  const secondary = (s.secondaryBlocks || []).map((b) => renderCanonicalBlockHtml(b, showMarkers, isOp2)).join('');
  if ((s.layout === 'split_2col' || secondary) && secondary) {
    return `<div class="slide-split-2col" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:start;"><div>${primary}</div><div>${secondary}</div></div>`;
  }
  return primary + secondary;
}

  const slidesHtml = deck.slides.map((s, index) => {
    const showMarkers = s.show_bullet_markers ?? deck.show_bullet_markers ?? true;
    const hasMulti =
      (Array.isArray(s.primaryBlocks) && s.primaryBlocks.length > 0) ||
      (Array.isArray(s.secondaryBlocks) && s.secondaryBlocks.length > 0);
    const bodyHtml = hasMulti
      ? renderMultiBlockSlideHtml(s, showMarkers, isOp2)
      : (s.content.bullet_points?.length
          ? `<ul${showMarkers ? '' : ' data-bullet-markers="hidden"'}${isOp2 ? '' : ` style="text-align:left;font-size:0.65em;line-height:1.6;margin:0;padding-left:${showMarkers ? '1.5em' : '0'};display:flex;flex-direction:column;gap:10px;${showMarkers ? '' : 'list-style:none;'}"`}>${s.content.bullet_points.map(b => `<li style="margin-bottom:4px;">${sanitizeInlineHtml(b)}</li>`).join('')}</ul>`
          : '') + renderMedia(s);
    const slideHeadingFont = getFontFamily(s.font_heading, HEADING_FONTS);
    return frame(s.title, bodyHtml, `${index + 1} / ${deck.slides.length}`, 'content', s.teacher_notes, slideHeadingFont, s.watermark, s.watermark_opacity, s.op2_color_scheme, s.text_color, s.color_heading, s.color_body);
  }).join('\n');

  const sources = deck.sources ?? [];
  const sourcePages: string[] = [];
  for (let offset = 0; offset < sources.length; offset += 4) {
    const list = sources.slice(offset, offset + 4).map(source => {
      const url = safeWebUrl(source.url);
      const title = url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)}</a>` : escapeHtml(source.title);
      const meta = [source.kind, source.locator].filter(Boolean).join(' · ');
      return `<li><p>${title}</p>${source.url ? `<small>${escapeHtml(source.url)}</small>` : ''}${meta ? `<small>${escapeHtml(meta)}</small>` : ''}</li>`;
    }).join('');
    sourcePages.push(frame('Použité zdroje', `<ol class="presentation-sources" start="${offset + 1}">${list}</ol>`, `Zdroje ${offset / 4 + 1} / ${Math.ceil(sources.length / 4)}`, 'sources'));
  }
  const deckScheme = deck.op2_color_scheme ?? 'white';
  const coverBg = getSlideBgColor(deckScheme);
  const coverHtml = isOp2
    ? `<section data-page-kind="cover" data-background-color="${coverBg}"><div class="op2-slide" data-op2-scheme="${deckScheme}" style="--op2-blue:${OP2_BLUE}"><div class="op2-content"><div class="presentation-cover"><p class="cover-subject">${escapeHtml(deck.subject)}</p><h2>${escapeHtml(deck.title)}</h2><p class="cover-author">${escapeHtml(deck.author)}</p></div></div>${footer('Úvod')}</div></section>`
    : `<section data-page-kind="cover" data-background-color="${coverBg}">
      <div style="position:relative;overflow:hidden;box-sizing:border-box;padding:30px;text-align:center;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;">
        ${watermarkSvg}
        <h1 style="color:${palette.titleColor};font-size:1.7em;line-height:1.2;margin-bottom:0.3em;max-width:900px;position:relative;z-index:1;">${escapeHtml(deck.title)}</h1>
        <h3 style="color:#94a3b8;font-size:0.95em;font-weight:500;margin-bottom:1.5em;position:relative;z-index:1;">${escapeHtml(deck.subject)}</h3>
        <p style="color:#64748b;font-size:0.7em;letter-spacing:0.05em;text-transform:uppercase;position:relative;z-index:1;">${escapeHtml(deck.author || 'SPŠE')}</p>
      </div>
    </section>`;

  const globalBg = isOp2 ? (deckScheme === 'blue' ? OP2_BLUE : '#ffffff') : (colorScheme === 'light' ? '#f8fafc' : '#0b0f19');

  return `<!DOCTYPE html>
<html lang="cs" data-subject-theme="${currentSubjectTheme}" data-theme="${isOp2 ? (deckScheme === 'blue' ? 'dark' : 'light') : colorScheme}" data-template="${isOp2 ? 'op2' : 'default'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>${escapeHtml(deck.title)} - SPŠE</title>
  <link rel="stylesheet" href="${REVEAL_CDN}/reveal.min.css">
  <link rel="stylesheet" href="${REVEAL_CDN}/theme/black.min.css">
  <link rel="stylesheet" href="${HLJS_CDN}/styles/vs2015.min.css">
  <script src="${MERMAID_CDN}"></script>
  <style>
    html, body {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      overflow: hidden;
      background-color: ${globalBg};
    }
    .reveal {
      width: 100vw;
      height: 100vh;
      background-color: ${globalBg};
      color: ${isOp2 ? (deckScheme === 'blue' ? '#ffffff' : '#203246') : '#f1f5f9'};
      font-family: ${defaultBodyFont ? escapeHtml(defaultBodyFont) : (isOp2 ? '"Segoe UI", Calibri, sans-serif' : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif')};
    }
    .reveal .slides {
      text-align: left;
    }
    .reveal h1, .reveal h2, .reveal h3 {
      font-weight: 700;
      letter-spacing: -0.02em;
      text-transform: none;
      ${defaultHeadingFont ? `font-family: ${escapeHtml(defaultHeadingFont)} !important;` : ''}
    }
    .reveal pre {
      box-shadow: none;
      width: 100%;
      margin: 10px 0;
    }
    .reveal .mermaid {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100%;
      margin: 15px auto;
      overflow: visible;
    }
    .reveal .mermaid svg {
      max-width: 100% !important;
      max-height: 420px !important;
      height: auto !important;
      overflow: visible !important;
    }
    ul[data-bullet-markers="hidden"] { list-style: none !important; padding-left: 0 !important; }
    ul[data-bullet-markers="hidden"] > li::marker { color: transparent; }
    .slide-embed { width:100%;height:400px;border:1px solid #64748b;border-radius:10px;overflow:hidden;margin-top:15px; }
    .slide-table { overflow:auto;margin-top:15px;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.15);border:1px solid rgba(128,128,128,0.2); }
    .slide-table table { width:100%;font-size:0.55em;border-collapse:collapse;background:rgba(255,255,255,0.03); }
    html[data-theme="light"] .slide-table table { background:rgba(0,0,0,0.02); }
    .slide-table th, .slide-table td { padding:0.6em 0.9em;text-align:left;overflow-wrap:anywhere;border:none; }
    .slide-table th { font-weight:700;background:#3b82f6;color:#fff;text-transform:uppercase;letter-spacing:0.05em;font-size:0.9em; }
    .slide-table tr:nth-child(even) { background:rgba(255,255,255,0.02); }
    html[data-theme="light"] .slide-table tr:nth-child(even) { background:rgba(0,0,0,0.03); }
    .slide-table tr:hover { background:rgba(255,255,255,0.06); }
    html[data-theme="light"] .slide-table tr:hover { background:rgba(0,0,0,0.06); }
    .visual-block { background:rgba(255,255,255,0.08);padding:14px;border-radius:12px;text-align:left;min-height:100px;display:flex;flex-direction:column; }
    html[data-theme="light"] .visual-block { background:rgba(0,0,0,0.04);border:1px solid rgba(0,0,0,0.05); }
    .slide-gallery { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:15px; }
    .slide-gallery[data-image-count="1"] { grid-template-columns:minmax(0,1fr); }
    .slide-gallery figure { margin:0;text-align:center;min-width:0; }
    .slide-gallery img { max-width:100%;max-height:320px;object-fit:contain;margin:0; }
    @media (max-width: 768px) { .slide-split-2col { grid-template-columns: minmax(0, 1fr) !important; } }
    .slide-gallery figcaption, .media-fallback { font-size:20px;line-height:1.4; }
    .presentation-sources { font-size:25px;line-height:1.4;overflow-wrap:anywhere;padding-left:1.5em; }
    .presentation-sources p { margin:0; }
    .presentation-sources li { margin-bottom:0.7em; }
    .presentation-sources small { display:block;font-size:0.8em; }
    .presentation-sources a { text-decoration:underline; }
    ${isOp2 ? op2Css : ''}
    ${isOp2 ? `
    .reveal .op2-slide .slide-terminal { background:#f2f6fa !important;border-color:#cbd5e1 !important;box-shadow:none !important; }
    .reveal .op2-slide .terminal-command { color:#125c94 !important; }
    .reveal .op2-slide .slide-terminal pre { color:#203246 !important; }
    .reveal .op2-slide .slide-code code { font-size:20px !important;max-height:none; }
    .reveal .op2-slide .slide-embed { height:350px; }
    .reveal .op2-slide .mermaid svg { width:100%;max-width:100% !important;max-height:390px;height:auto !important; }
    .reveal .controls, .reveal .progress { color:${OP2_BLUE}; }
    .reveal .slide-number { bottom:90px; }
    ` : ''}
  </style>
</head>
<body>
  <div class="reveal"><div class="slides">
    ${coverHtml}
    ${slidesHtml}
    ${sourcePages.join('\n')}
  </div></div>
  <script src="${REVEAL_CDN}/reveal.min.js"></script>
  <script src="${REVEAL_CDN}/plugin/highlight/highlight.min.js"></script>
  <script>
      if (window.mermaid) mermaid.initialize({ startOnLoad: false, theme: '${isOp2 ? (deckScheme === 'blue' ? 'dark' : 'default') : 'dark'}', securityLevel: 'strict', suppressErrorRendering: true });
      Reveal.initialize({
        width: 1200,
        height: 675,
        margin: 0.04,
        minScale: 0.2,
        maxScale: 2.0,
        controls: true,
        progress: true,
        center: true,
        hash: true,
        slideNumber: ${isOp2 ? 'false' : "'c/t'"},
        transition: 'none',
        backgroundTransition: 'none',
        plugins: [ RevealHighlight ]
      }).then(function() {
        // An invalid diagram must not stop the presentation or the other media.
        document.querySelectorAll('.mermaid').forEach(function(node, index) {
          if (!window.mermaid) return;
          var raw = node.textContent || '';
          var cleaned = raw.replace(/\\[([^\\]"'*?\\([^\\"'*?\\)]*?\\)[^\\]"'*?]*?)\\]/g, '["$1"]').replace(/;\\s*$/gm, '');
          mermaid.render('export-diagram-' + index, cleaned).then(function(result) {
            node.innerHTML = result.svg;
          }).catch(function() {
            node.setAttribute('role', 'alert');
            node.textContent = 'Diagram se nepodařilo vykreslit. Zdrojový zápis: ' + raw;
          });
        });
      });
  </script>
</body>
</html>`;

}
