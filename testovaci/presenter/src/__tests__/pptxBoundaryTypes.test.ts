import PptxGenJS from 'pptxgenjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addSlideFooter, addSlideTitle, composeSlideContent, LIGHT_THEME } from '../features/publish/exporters/pptxComposer';
import { normalizeDeck } from '../features/ingest/jsonSchema';
import { injectIntoMasterPptxTemplate } from '../features/publish/exporters/pptxMasterInjector';

afterEach(() => vi.restoreAllMocks());

function observedSlide() {
  const pptx = new PptxGenJS();
  const slide = pptx.addSlide();
  return {
    slide,
    text: vi.spyOn(slide, 'addText').mockReturnValue(slide),
    table: vi.spyOn(slide, 'addTable').mockReturnValue(slide),
    image: vi.spyOn(slide, 'addImage').mockReturnValue(slide),
  };
}

describe('PPTX používá oficiální typ Slide bez změny generovaného obsahu', () => {
  it('zachovává nadpis, patičku, geometrii a formátování', () => {
    const out = observedSlide();
    addSlideTitle(out.slide, '<b>Nadpis</b>', LIGHT_THEME);
    addSlideFooter(out.slide, 'Škola', '1 / 2', LIGHT_THEME);
    expect(out.text.mock.calls).toEqual([
      ['Nadpis', {
        x: 0.7, y: 0.42, w: 11.933, h: 0.8, fontSize: 24, bold: true, color: '1E293B',
        fontFace: 'Segoe UI', valign: 'middle', wrap: true, fit: 'shrink',
      }],
      ['Škola', {
        x: 0.7, y: 6.95, w: 11.933 * 0.6, h: 0.35, fontSize: 9, color: '475569',
        fontFace: 'Segoe UI', valign: 'middle',
      }],
      ['1 / 2', {
        x: 0.7 + 11.933 * 0.6, y: 6.95, w: 11.933 * 0.4, h: 0.35, fontSize: 9,
        color: '475569', fontFace: 'Segoe UI', align: 'right', valign: 'middle',
      }],
    ]);
  });

  it('kód má stejnou přednost před terminálem a zachovává štítek i tabulátory', async () => {
    const out = observedSlide();
    const source = normalizeDeck([{ code_block: { language: 'bash', snippet: 'ls\t-a', highlight_lines: '1' },
      terminal: { command: 'pwd', output: '/' } }]).slides[0];
    await composeSlideContent(out.slide, source, { theme: LIGHT_THEME });
    expect(out.text.mock.calls.map(([text]) => text)).toEqual(['BASH  •  řádky 1', 'ls  -a']);
    expect(out.text.mock.calls[1][1]).toMatchObject({ fontFace: 'Consolas', fill: { color: 'F1F5F9' }, valign: 'top', fit: 'shrink' });
    expect(out.table).not.toHaveBeenCalled();
    expect(out.image).not.toHaveBeenCalled();
  });

  it('číselné buňky tabulky se stejně jako dříve exportují jako text', async () => {
    const out = observedSlide();
    const source = normalizeDeck([{ table: { headers: ['Název', 2], rows: [['A', 42], ['B', null]] } }]).slides[0];
    await composeSlideContent(out.slide, source, { theme: LIGHT_THEME });
    expect(out.table).toHaveBeenCalledOnce();
    expect(out.table.mock.calls[0][0]).toMatchObject([
      [{ text: 'Název' }, { text: '2' }],
      [{ text: 'A' }, { text: '42' }],
      [{ text: 'B' }, { text: '' }],
    ]);
    expect(out.table.mock.calls[0][1]).toMatchObject({ autoPage: false, margin: 4, border: { type: 'solid', color: 'CBD5E1', pt: 0.5 } });
  });

  it('režim jen text nemění odrážky a vynechá média', async () => {
    const out = observedSlide();
    const source = normalizeDeck([{ key_points: ['<b>A</b>', ' B '], code_block: { snippet: 'ls' } }]).slides[0];
    await composeSlideContent(out.slide, source, { theme: LIGHT_THEME, textOnly: true });
    expect(out.text).toHaveBeenCalledOnce();
    expect(out.text.mock.calls[0][0]).toMatchObject([{ text: 'A' }, { text: 'B' }]);
    expect(out.text.mock.calls[0][1]).toMatchObject({ valign: 'top', wrap: true, fit: 'shrink' });
    expect(out.image).not.toHaveBeenCalled();
  });

  it('knihovní rect odpovídá původní hodnotě a master vytvoří ZIP s oběma snímky', async () => {
    const pptx = new PptxGenJS();
    expect(pptx.ShapeType.rect).toBe('rect');
    const deck = normalizeDeck({ title: 'Test', slides: [{ title: 'Snímek', key_points: ['Text'] }] });
    const blob = await injectIntoMasterPptxTemplate(new ArrayBuffer(0), deck);
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.presentationml.presentation');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([80, 75, 3, 4]);
    const zipText = new TextDecoder().decode(bytes);
    expect(zipText).toContain('ppt/slides/slide1.xml');
    expect(zipText).toContain('ppt/slides/slide2.xml');
  });
});
