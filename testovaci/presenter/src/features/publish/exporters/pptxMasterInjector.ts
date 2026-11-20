import { LectureDeck } from '../../../core/types/presentation';
import {
  LIGHT_THEME,
  SLIDE_W,
  addSlideTitle,
  addSlideFooter,
  composeSlideContent,
} from './pptxComposer';

/**
 * Generátor čisté školní šablony (světlé, s akcentní linkou školy).
 *
 * - 100 % nativní PowerPointové prvky → žádné hlášení o poškozeném souboru
 * - kód, terminál, tabulky, obrázky a diagramy vkládá pptxComposer,
 *   který hlídá autofit i poměr stran, takže nic nepřetéká
 * - režim „jen text“ vynechá veškerá média a nechá čisté odrážky
 */
export const injectIntoMasterPptxTemplate = async (
  _templateInput: File | ArrayBuffer,
  deck: LectureDeck,
  textOnlyMode: boolean = false
): Promise<Blob> => {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  // Composer coordinates use 13.333 × 7.5 inches; LAYOUT_16x9 is only 10 × 5.625.
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = deck.title;
  pptx.author = deck.author;

  const theme = LIGHT_THEME;
  const greenAccent = '00A86B';
  const orangeAccent = 'FF5722';
  const SCHOOL = 'VOŠ a SPŠE Františka Křižíka';

  /* ------------------------- titulní snímek ------------------------- */
  const titleSlide = pptx.addSlide();
  titleSlide.background = { color: theme.bg };

  titleSlide.addShape(pptx.ShapeType.rect, {
    x: 0.8, y: 1.5, w: 0.5, h: 0.08,
    fill: { color: greenAccent }, line: { color: greenAccent },
  });
  titleSlide.addShape(pptx.ShapeType.rect, {
    x: 1.3, y: 1.5, w: 0.5, h: 0.08,
    fill: { color: orangeAccent }, line: { color: orangeAccent },
  });

  titleSlide.addText(deck.title, {
    x: 0.8, y: 1.8, w: SLIDE_W - 1.6, h: 1.8,
    fontSize: deck.title.length > 60 ? 26 : 32,
    bold: true, color: theme.title, fontFace: 'Segoe UI',
    valign: 'top', wrap: true, fit: 'shrink',
  });

  titleSlide.addText(`${deck.author}\n${SCHOOL}`, {
    x: 0.8, y: 4.4, w: SLIDE_W - 1.6, h: 1.2,
    fontSize: 18, color: theme.muted, fontFace: 'Segoe UI',
    valign: 'top', wrap: true,
  });

  /* ------------------------- obsahové snímky ------------------------ */
  for (let idx = 0; idx < deck.slides.length; idx++) {
    const s = deck.slides[idx];
    const slide = pptx.addSlide();
    slide.background = { color: theme.bg };

    // Akcentní linka školy
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.7, y: 0.32, w: 0.4, h: 0.06,
      fill: { color: greenAccent }, line: { color: greenAccent },
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: 1.1, y: 0.32, w: 0.4, h: 0.06,
      fill: { color: orangeAccent }, line: { color: orangeAccent },
    });

    addSlideTitle(slide, s.title, theme);
    await composeSlideContent(slide, s, { theme, textOnly: textOnlyMode, showBulletMarkers: deck.show_bullet_markers });

    if (s.teacher_notes) slide.addNotes(s.teacher_notes);

    addSlideFooter(slide, SCHOOL, `Snímek ${idx + 1} z ${deck.slides.length}`, theme);
  }

  const base64 = await pptx.write({ outputType: 'base64' });
  // Knihovna vrací union pro všechny formáty; zvolený outputType zaručuje řetězec.
  const binaryString = atob(base64 as string);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
};
