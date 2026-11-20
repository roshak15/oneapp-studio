/**
 * Export prezentace do PowerPointu.
 *
 *  - `exportDeckToPptx`         – nativní snímky (výchozí KřižíkPrez nebo světlá OP2)
 *  - `exportDeckIntoTemplate`   – vložení obsahu do master šablony školy (.pptx)
 *
 * `pptxgenjs` a `jszip` jsou velké knihovny, proto se načítají až při exportu.
 */

import { LectureDeck } from '../../../core/types/presentation';
import {
  DARK_THEME, OP2_THEME, OP2_CONTENT_BOTTOM, PPTX_CONTENT, SLIDE_W,
  addSlideTitle, addSlideFooter, addOp2Footer, composeSlideContent, safePptxUrl,
} from './pptxComposer';
import { downloadBlob, fileStem } from '../../../core/utils/download';
import type PptxGenJS from 'pptxgenjs';

export const CLEAN_TEMPLATE_URL = '/templates/spse_clean_master.pptx';

/** Build separately from downloading so the actual OOXML can be tested offline. */
export async function buildDeckPptx(deck: LectureDeck): Promise<PptxGenJS> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  // Composer uses 13.333 × 7.5 in; PptxGenJS's LAYOUT_16x9 is only 10 × 5.625.
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = deck.title;
  pptx.author = deck.author;

  const isOp2 = deck.template === 'op2';
  const theme = isOp2 ? OP2_THEME : DARK_THEME;
  const fontFace = isOp2 ? 'Calibri' : 'Segoe UI';
  const footer = (slide: PptxGenJS.Slide, page: string) => {
    if (isOp2) addOp2Footer(slide, deck.subject, page);
    else addSlideFooter(slide, deck.subject, page, theme);
  };

  // Titulní snímek
  const titleSlide = pptx.addSlide();
  titleSlide.background = { color: theme.bg };
  titleSlide.addText(deck.title, {
    x: 0.8, y: 2.1, w: SLIDE_W - 1.6, h: 1.6,
    fontSize: deck.title.length > 60 ? 26 : isOp2 ? 38 : 34,
    bold: true, color: theme.title, align: isOp2 ? 'left' : 'center', fontFace,
    valign: 'middle', wrap: true, fit: 'shrink',
  });
  if (isOp2) {
    titleSlide.addText(deck.subject, {
      x: 0.8, y: 1.55, w: SLIDE_W - 1.6, h: 0.45,
      fontSize: 18, color: theme.accent, bold: true, fontFace,
      valign: 'middle', wrap: true, fit: 'shrink',
    });
    titleSlide.addText(deck.author, {
      x: 0.8, y: 4.05, w: SLIDE_W - 1.6, h: 0.65,
      fontSize: 18, color: theme.muted, fontFace, valign: 'middle', fit: 'shrink',
    });
    footer(titleSlide, 'Úvod');
  } else {
    titleSlide.addText(`${deck.subject}\n${deck.author}`, {
      x: 0.8, y: 3.8, w: SLIDE_W - 1.6, h: 1.1,
      fontSize: 18, color: theme.muted, align: 'center', fontFace: 'Segoe UI',
      valign: 'top', wrap: true,
    });
  }

  for (let idx = 0; idx < deck.slides.length; idx++) {
    const s = deck.slides[idx];
    const slide = pptx.addSlide();
    slide.background = { color: theme.bg };

    addSlideTitle(slide, s.title, theme, fontFace);
    await composeSlideContent(slide, s, {
      theme, template: deck.template, showBulletMarkers: deck.show_bullet_markers, fontFace,
      // Portable monospace metrics in PowerPoint and LibreOffice; keep the
      // original default template's Consolas unchanged.
      monoFace: isOp2 ? 'Courier New' : undefined,
    });

    if (s.teacher_notes) slide.addNotes(s.teacher_notes);
    footer(slide, `${idx + 1} / ${deck.slides.length}`);
  }

  // Only explicitly provided sources, paginated like the Reveal export.
  const sources = deck.sources ?? [];
  for (let offset = 0; offset < sources.length; offset += 4) {
    const slide = pptx.addSlide();
    slide.background = { color: theme.bg };
    addSlideTitle(slide, 'Použité zdroje', theme, fontFace);
    const contentBottom = isOp2 ? OP2_CONTENT_BOTTOM : PPTX_CONTENT.CONTENT_TOP + PPTX_CONTENT.CONTENT_H;
    const rowH = (contentBottom - PPTX_CONTENT.CONTENT_TOP) / 4;
    for (const [index, source] of sources.slice(offset, offset + 4).entries()) {
      const url = safePptxUrl(source.url);
      const meta = [source.kind, source.locator].filter(Boolean).join(' · ');
      const text: PptxGenJS.TextProps[] = [
        {
          text: `${offset + index + 1}. ${source.title}`,
          options: { bold: true, color: theme.title, ...(url ? { hyperlink: { url } } : {}) },
        },
      ];
      if (source.url) text.push({ text: `\n${source.url}`, options: { fontSize: 12, ...(url ? { hyperlink: { url } } : {}) } });
      if (meta) text.push({ text: `\n${meta}`, options: { fontSize: 12, color: theme.muted } });
      slide.addText(text, {
        x: PPTX_CONTENT.MARGIN_X,
        y: PPTX_CONTENT.CONTENT_TOP + index * rowH,
        w: PPTX_CONTENT.CONTENT_W, h: rowH - 0.12,
        fontSize: 17, fontFace, color: theme.text, valign: 'top',
        wrap: true, fit: 'shrink', margin: 0, breakLine: false,
      });
    }
    footer(slide, `Zdroje ${offset / 4 + 1} / ${Math.ceil(sources.length / 4)}`);
  }
  return pptx;
}

export async function exportDeckToPptx(deck: LectureDeck): Promise<void> {
  const pptx = await buildDeckPptx(deck);
  await pptx.writeFile({ fileName: `${fileStem(deck.title)}_krizikprez.pptx` });
}

export type TemplateSource = 'clean_spse' | 'custom';

export interface TemplateExportOptions {
  source: TemplateSource;
  customFile: File | null;
  textOnlyMode: boolean;
}

export async function exportDeckIntoTemplate(deck: LectureDeck, options: TemplateExportOptions): Promise<void> {
  if (deck.template === 'op2' || deck.sources?.length || deck.show_bullet_markers === false || deck.slides.some(s => s.show_bullet_markers === false)) {
    throw new Error('Export do vlastní/starší školní šablony nepodporuje OP2, seznam zdrojů ani skryté značky odrážek. Pro zachování těchto voleb použijte nativní export PowerPoint (.pptx).');
  }
  let templateInput: ArrayBuffer | File;
  if (options.source === 'clean_spse') {
    const response = await fetch(CLEAN_TEMPLATE_URL);
    if (!response.ok) throw new Error('Nelze načíst čistou šablonu OP_old.pptx.');
    templateInput = await response.arrayBuffer();
  } else {
    if (!options.customFile) throw new Error('Vyberte prosím soubor šablony.');
    templateInput = options.customFile;
  }

  const { injectIntoMasterPptxTemplate } = await import('./pptxMasterInjector');
  const blob = await injectIntoMasterPptxTemplate(templateInput, deck, options.textOnlyMode);
  const suffix = options.textOnlyMode ? 'clean_text_only' : 'clean_op_old';
  downloadBlob(blob, `${fileStem(deck.title)}_${suffix}.pptx`);
}
