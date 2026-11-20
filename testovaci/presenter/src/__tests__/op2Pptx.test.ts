import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDeckPptx, exportDeckIntoTemplate } from '../features/publish/exporters/pptxExport';
import {
  addOp2Footer, composeSlideContent, DARK_THEME, OP2_THEME,
  OP2_CONTENT_BOTTOM, OP2_FOOTER_Y, SLIDE_W, SLIDE_H, rasterizeSvgImage,
} from '../features/publish/exporters/pptxComposer';
import { OP2_LOGO_PNG_DATA_URI } from '../shared/theme/op2Brand';
import type { LectureDeck, Slide, SlideContent, SlideType } from '../core/types/presentation';
import { renderMermaidRaster } from '../shared/ui/mermaid';

vi.mock('../shared/ui/mermaid', async (importOriginal) => {
  const original = await importOriginal<typeof import('../shared/ui/mermaid')>();
  return { ...original, renderMermaidRaster: vi.fn().mockResolvedValue(null) };
});

const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const svgText = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="180"><text x="10" y="90">Český obrázek</text></svg>';
const svgData = `data:image/svg+xml,${encodeURIComponent(svgText)}`;
const deck: LectureDeck = {
  title: 'Výuková prezentace', subject: 'Počítačové sítě', author: 'Vyučující',
  slides: [{ id: 's1', type: 'theory', title: 'Téma', content: { bullet_points: ['První položka', 'Druhá položka'] } }],
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A synchronous load also verifies listeners and CORS are set before src. */
function mockSvgCanvas(failure?: 'load' | 'tainted' | 'context') {
  const drawImage = vi.fn();
  const toDataURL = vi.fn(() => {
    if (failure === 'tainted') throw new Error('SecurityError: tainted canvas');
    return tinyPng;
  });
  const canvas = {
    width: 0, height: 0, toDataURL,
    getContext: vi.fn(() => failure === 'context' ? null : { drawImage }),
  };
  vi.stubGlobal('document', { createElement: vi.fn(() => canvas) });
  vi.stubGlobal('Image', class {
    naturalWidth = 480;
    naturalHeight = 180;
    crossOrigin = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(value: string) {
      expect(value).toBe('blob:op2-test');
      expect(this.crossOrigin).toBe('anonymous');
      expect(this.onload).toBeTypeOf('function');
      expect(this.onerror).toBeTypeOf('function');
      if (failure === 'load') this.onerror!();
      else this.onload!();
    }
  });
  const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:op2-test');
  const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  return { canvas, drawImage, createObjectURL, revokeObjectURL };
}

async function zipDeck(input: LectureDeck) {
  const pptx = await buildDeckPptx(input);
  const data = await pptx.write({ outputType: 'base64' });
  if (typeof data !== 'string') throw new Error('Expected base64 PPTX');
  return JSZip.loadAsync(data, { base64: true });
}
const xml = (zip: JSZip, name: string) => zip.file(name)!.async('string');
const slideNames = (zip: JSZip) => Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));

describe('OP2 native PPTX: actual OOXML, not only drawing spies', () => {
  it('uses the composer-sized canvas with exactly one cover and a branded footer inside every slide', async () => {
    const zip = await zipDeck({ ...deck, template: 'op2' });
    const presentation = await xml(zip, 'ppt/presentation.xml');
    expect(presentation).toContain('<p:sldSz cx="12192000" cy="6858000"');
    expect(slideNames(zip)).toHaveLength(2);
    for (const name of slideNames(zip)) {
      const content = await xml(zip, name);
      expect(content).toContain('<a:srgbClr val="FFFFFF"');
      expect(content).toContain('<a:srgbClr val="1674BB"');
      expect(content).toContain('SPŠE Františka Křižíka');
      const shapes = [...content.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(m => m[0]);
      const bar = shapes.find(shape => shape.includes('<a:prstGeom prst="rect"') && shape.split('</p:spPr>')[0].includes('<a:srgbClr val="1674BB"'));
      expect(bar).toBeDefined();
      const y = Number(bar!.match(/<a:off x="\d+" y="(\d+)"/)![1]);
      const h = Number(bar!.match(/<a:ext cx="\d+" cy="(\d+)"/)![1]);
      expect(y / 914400).toBeCloseTo(OP2_FOOTER_Y, 5);
      expect(y + h).toBeLessThanOrEqual(6858001);
      const image = content.match(/<p:pic>[\s\S]*?<\/p:pic>/)![0];
      const coords = image.match(/<a:off x="(\d+)" y="(\d+)"[\s\S]*?<a:ext cx="(\d+)" cy="(\d+)"/)!;
      const [x, imgY, w, imgH] = coords.slice(1).map(Number);
      expect(w / imgH).toBeCloseTo(594.96 / 141.75, 4);
      expect(imgY).toBeGreaterThanOrEqual(y);
      expect(imgY + imgH).toBeLessThanOrEqual(6858000);
      expect(x + w).toBeLessThanOrEqual(12192000);
    }
    const media = Object.keys(zip.files).filter(name => /^ppt\/media\/.*\.png$/.test(name));
    expect(media.length).toBeGreaterThan(0);
    expect((await zip.file(media[0])!.async('uint8array')).length).toBeGreaterThan(1000);
  });

  it.each([
    [undefined, undefined, true], [true, undefined, true], [false, undefined, false],
    [undefined, false, false], [true, false, false], [false, true, true],
  ] as const)('deck markers %s, slide markers %s → visible %s, preserving OOXML paragraphs', async (deckMarkers, slideMarkers, visible) => {
    const input: LectureDeck = {
      ...deck, template: 'op2', show_bullet_markers: deckMarkers,
      slides: [{ ...deck.slides[0], show_bullet_markers: slideMarkers }],
    };
    const before = structuredClone(input);
    const zip = await zipDeck(input);
    const content = await xml(zip, 'ppt/slides/slide2.xml');
    const paragraphs = [...content.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map(m => m[0]);
    for (const text of ['První položka', 'Druhá položka']) {
      const paragraph = paragraphs.find(p => p.includes(`<a:t>${text}</a:t>`))!;
      expect(paragraph).toContain('marL="342900" indent="-342900"');
      expect(paragraph).toContain(visible ? '<a:buChar char="&#x2022;"/>' : '<a:buChar char="&#x2007;"/>');
    }
    expect(input).toEqual(before);
  });

  it('keeps default dark styling and visible default bullets', async () => {
    const zip = await zipDeck(deck);
    const content = await xml(zip, 'ppt/slides/slide2.xml');
    expect(content).toContain('<a:srgbClr val="0F172A"');
    expect(content).toContain('<a:buChar char="&#x2022;"/>');
    expect(content).not.toContain('SPŠE Františka Křižíka');
    expect(slideNames(zip)).toHaveLength(2);
  });

  it('exports real paginated source text with safe HTTP(S) relationships and preserves notes', async () => {
    const input: LectureDeck = {
      ...deck, template: 'op2',
      slides: [{ ...deck.slides[0], teacher_notes: 'Poznámka vyučujícího' }],
      sources: [
        { title: 'Dokumentace & příklady', url: 'https://example.org/?a=1&b=2', locator: 'kap. 3', kind: 'Web' },
        { title: 'Skripta', locator: 'strana 12' },
        { title: 'Neaktivní URL', url: 'javascript:alert(1)' },
        { title: 'Lokální soubor', url: 'file:///example.pdf' },
        { title: 'Pátý podklad', kind: 'Kniha' },
      ],
    };
    const zip = await zipDeck(input);
    expect(slideNames(zip)).toHaveLength(4);
    const first = await xml(zip, 'ppt/slides/slide3.xml');
    const second = await xml(zip, 'ppt/slides/slide4.xml');
    expect(first).toContain('Dokumentace &amp; příklady');
    expect(first).toContain('https://example.org/?a=1&amp;b=2');
    expect(first).toContain('kap. 3');
    expect(first).toContain('strana 12');
    expect(second).toContain('Pátý podklad');
    const relationships = await xml(zip, 'ppt/slides/_rels/slide3.xml.rels');
    expect(relationships).toContain('Target="https://example.org/?a=1&amp;b=2"');
    expect(relationships).not.toContain('Target="javascript:');
    expect(relationships).not.toContain('Target="file:');
    expect(await xml(zip, 'ppt/notesSlides/notesSlide2.xml')).toContain('Poznámka vyučujícího');
  });

  it('embeds table, raster image and native code without contacting external services', async () => {
    const input: LectureDeck = {
      ...deck, template: 'op2', slides: [
        { id: 'code', type: 'code_walkthrough', title: 'Code', content: { code: { language: 'cpp', snippet: 'int value = 42;' } } },
        { id: 'table', type: 'table', title: 'Table', content: { table: { headers: ['Název', 'Hodnota'], rows: [['A', '42']] } } },
        { id: 'image', type: 'image', title: 'Image', content: { images: [{ url: tinyPng, caption: 'Dodané schéma' }] } },
      ],
    };
    const zip = await zipDeck(input);
    expect(await xml(zip, 'ppt/slides/slide2.xml')).toContain('int value = 42;');
    expect(await xml(zip, 'ppt/slides/slide3.xml')).toContain('<a:tbl>');
    const image = await xml(zip, 'ppt/slides/slide4.xml');
    expect(image.match(/<p:pic>/g)).toHaveLength(2); // content + school logo
    expect(image).toContain('Dodané schéma');
    const table = await xml(zip, 'ppt/slides/slide3.xml');
    const tableY = Number(table.match(/<p:xfrm><a:off x="\d+" y="(\d+)"/)![1]);
    const rowsH = [...table.matchAll(/<a:tr h="(\d+)"/g)].reduce((sum, match) => sum + Number(match[1]), 0);
    expect(tableY + rowsH).toBeLessThanOrEqual(OP2_CONTENT_BOTTOM * 914400);
  });

  it.each(['default', 'op2'] as const)('keeps portable monospace specific to %s native code and terminal', async (template) => {
    const zip = await zipDeck({
      ...deck, template, slides: [
        { id: 'code', type: 'code_walkthrough', title: 'Kód', content: { code: { language: 'python', snippet: 'print("Ahoj")' } } },
        { id: 'term', type: 'terminal_output', title: 'Terminál', content: { terminal: { command: 'echo test', output: 'test' } } },
      ],
    });
    for (const number of [2, 3]) {
      const content = await xml(zip, `ppt/slides/slide${number}.xml`);
      expect(content).toContain(`typeface="${template === 'op2' ? 'Courier New' : 'Consolas'}"`);
      expect(content).not.toContain(`typeface="${template === 'op2' ? 'Consolas' : 'Courier New'}"`);
    }
  });

  it('embeds the supplied percent-encoded SVG as a contained PNG in actual OOXML', async () => {
    mockSvgCanvas();
    const zip = await zipDeck({
      ...deck, template: 'op2', slides: [{
        id: 'svg', type: 'image', title: 'Obrázek',
        content: { images: [{ url: svgData, caption: 'Dodané SVG' }] },
      }],
    });
    const content = await xml(zip, 'ppt/slides/slide2.xml');
    expect(content.match(/<p:pic>/g)).toHaveLength(2);
    expect(content).toContain('Dodané SVG');
    expect(content).not.toContain('nepodařilo');
    const picture = content.match(/<p:pic>[\s\S]*?<\/p:pic>/)![0];
    const dimensions = picture.match(/<a:ext cx="(\d+)" cy="(\d+)"/)!;
    expect(Number(dimensions[1]) / Number(dimensions[2])).toBeCloseTo(480 / 180);
    expect(Object.keys(zip.files).some(name => /^ppt\/media\/.*\.svg$/.test(name))).toBe(false);
  });

  it('reports the legacy-template limitation before any network read', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    await expect(exportDeckIntoTemplate({ ...deck, template: 'op2' }, {
      source: 'clean_spse', customFile: null, textOnlyMode: false,
    })).rejects.toThrow('nativní export');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('SVG raster compatibility without live network requests', () => {
  it.each([
    svgData,
    `data:image/svg+xml;charset=utf-8;base64,${Buffer.from(svgText).toString('base64')}`,
  ])('decodes SVG data and preserves its aspect ratio', async (data) => {
    const out = mockSvgCanvas();
    expect(await rasterizeSvgImage(data)).toEqual({ dataUrl: tinyPng, ratio: 480 / 180 });
    expect(out.canvas.width).toBe(1200);
    expect(out.canvas.height).toBe(450);
    expect(out.drawImage).toHaveBeenCalledOnce();
    expect(out.canvas.toDataURL).toHaveBeenCalledWith('image/png');
    const blob = out.createObjectURL.mock.calls[0][0] as Blob;
    expect(await blob.text()).toBe(svgText);
    expect(out.revokeObjectURL).toHaveBeenCalledWith('blob:op2-test');
  });

  it('reads external SVG only through CORS without credentials', async () => {
    mockSvgCanvas();
    const fetch = vi.fn().mockResolvedValue({ ok: true, text: async () => svgText });
    vi.stubGlobal('fetch', fetch);
    expect(await rasterizeSvgImage('https://example.org/diagram.svg')).toEqual({ dataUrl: tinyPng, ratio: 480 / 180 });
    expect(fetch).toHaveBeenCalledWith('https://example.org/diagram.svg', expect.objectContaining({
      mode: 'cors', credentials: 'omit', signal: expect.any(AbortSignal),
    }));
    expect(await rasterizeSvgImage('javascript:alert(1)')).toBeNull();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each(['load', 'tainted', 'context'] as const)('returns a safe failure when SVG %s fails', async (failure) => {
    const out = mockSvgCanvas(failure);
    expect(await rasterizeSvgImage(svgData)).toBeNull();
    expect(out.revokeObjectURL).toHaveBeenCalledWith('blob:op2-test');
  });

  it('keeps a visible fallback and caption without dumping an unavailable data URI', async () => {
    mockSvgCanvas('tainted');
    const out = observedSlide();
    await composeSlideContent(out.slide, {
      id: 'svg', type: 'image', title: '',
      content: { images: [{ url: svgData, caption: 'Popisek zůstává' }] },
    }, { template: 'op2', theme: OP2_THEME });
    expect(out.image).not.toHaveBeenCalled();
    const text = JSON.stringify(out.text.mock.calls);
    expect(text).toContain('Obrázek se nepodařilo vložit.');
    expect(text).toContain('Popisek zůstává');
    expect(text).not.toContain('data:image');
  });
});

function observedSlide() {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  const slide = pptx.addSlide();
  return {
    slide,
    text: vi.spyOn(slide, 'addText').mockReturnValue(slide),
    table: vi.spyOn(slide, 'addTable').mockReturnValue(slide),
    image: vi.spyOn(slide, 'addImage').mockReturnValue(slide),
    shape: vi.spyOn(slide, 'addShape').mockReturnValue(slide),
  };
}

describe('OP2 composer layout and media predicates', () => {
  it('reserves the footer for bullets and native code', async () => {
    const out = observedSlide();
    await composeSlideContent(out.slide, {
      ...deck.slides[0], type: 'code_walkthrough',
      content: { ...deck.slides[0].content, code: { language: 'bash', snippet: 'echo hello' } },
    }, { theme: OP2_THEME, template: 'op2', showBulletMarkers: false });
    for (const [, props] of out.text.mock.calls) {
      expect(Number(props!.y) + Number(props!.h)).toBeLessThanOrEqual(OP2_CONTENT_BOTTOM + 0.00001);
    }
    const textProps = out.text.mock.calls[0][0] as PptxGenJS.TextProps[];
    expect(textProps[0].options?.bullet).toEqual({ characterCode: '2007' });
    addOp2Footer(out.slide, deck.subject, '1 / 1');
    expect(out.shape.mock.calls[0][1]).toMatchObject({ x: 0, y: OP2_FOOTER_Y, w: SLIDE_W });
    expect(out.image.mock.calls[0][0]).toMatchObject({ data: OP2_LOGO_PNG_DATA_URI });
    const image = out.image.mock.calls[0][0];
    expect(Number(image.w) / Number(image.h)).toBeCloseTo(594.96 / 141.75);
    expect(Number(image.y) + Number(image.h)).toBeLessThan(SLIDE_H);
  });

  const mixed: SlideContent = {
    bullet_points: ['BULLET'],
    code: { language: 'bash', snippet: 'CODE' },
    terminal: { command: 'TERMINAL', output: 'OUTPUT' },
    table: { headers: ['TABLE'], rows: [['CELL']] },
    images: [{ url: tinyPng, caption: 'IMAGE' }],
    embed: { title: 'EMBED', url: 'https://example.org/' },
  };
  it.each(['theory', 'code_walkthrough', 'terminal_output', 'table', 'image', 'embed'] as const)(
    'respects the %s specialised predicate without destroying other fields',
    async (type: SlideType) => {
      const out = observedSlide();
      const slide: Slide = { id: 'mixed', type, title: 'Mixed', content: structuredClone(mixed) };
      const before = structuredClone(slide);
      await composeSlideContent(out.slide, slide, { theme: DARK_THEME });
      const text = JSON.stringify(out.text.mock.calls);
      expect(text).toContain('BULLET');
      expect(text.includes('"CODE"')).toBe(type === 'code_walkthrough');
      expect(text.includes('TERMINAL')).toBe(type === 'terminal_output');
      expect(out.table.mock.calls.length).toBe(type === 'table' ? 1 : 0);
      expect(out.image.mock.calls.length).toBe(type === 'image' ? 1 : 0);
      expect(text.includes('EMBED')).toBe(type === 'embed');
      expect(slide).toEqual(before);
    },
  );

  it('does not silently omit gallery images beyond the fourth', async () => {
    const out = observedSlide();
    await composeSlideContent(out.slide, {
      id: 'images', title: '', type: 'image',
      content: { images: Array.from({ length: 6 }, (_, i) => ({ url: tinyPng, caption: `Obrázek ${i}` })) },
    }, { theme: OP2_THEME, template: 'op2' });
    expect(out.image).toHaveBeenCalledTimes(6);
    for (const [image] of out.image.mock.calls) {
      expect(Number(image.y) + Number(image.h)).toBeLessThanOrEqual(OP2_CONTENT_BOTTOM);
      expect(Number(image.w) / Number(image.h)).toBe(1);
    }
  });

  it('preserves the actual wide-image ratio rather than assuming square input', async () => {
    const out = observedSlide();
    await composeSlideContent(out.slide, {
      id: 'wide', title: '', type: 'image',
      content: { images: [{ url: OP2_LOGO_PNG_DATA_URI, caption: 'Wide image' }] },
    }, { theme: OP2_THEME, template: 'op2' });
    const image = out.image.mock.calls[0][0];
    // Embedded PNG pixels are 1190 × 283; the branded footer separately uses
    // the exact vector aspect ratio, not this rounded raster ratio.
    expect(Number(image.w) / Number(image.h)).toBeCloseTo(1190 / 283);
  });

  it('renders Mermaid in a light theme, contains the raster, and falls back safely on failure', async () => {
    const out = observedSlide();
    const slide: Slide = {
      id: 'diagram', type: 'network_topology', title: '',
      content: { mermaid_diagram: 'graph LR\n A --> B' },
    };
    vi.mocked(renderMermaidRaster).mockResolvedValueOnce({ dataUrl: tinyPng, ratio: 2 });
    await composeSlideContent(out.slide, slide, { theme: OP2_THEME, template: 'op2' });
    expect(renderMermaidRaster).toHaveBeenLastCalledWith('graph LR\n A --> B', { bgColor: '#ffffff', theme: 'default' });
    const image = out.image.mock.calls[0][0];
    expect(Number(image.w) / Number(image.h)).toBe(2);
    expect(Number(image.y) + Number(image.h)).toBeLessThanOrEqual(OP2_CONTENT_BOTTOM);
    const fallback = observedSlide();
    vi.mocked(renderMermaidRaster).mockResolvedValueOnce(null);
    await composeSlideContent(fallback.slide, slide, { theme: OP2_THEME, template: 'op2' });
    expect(fallback.text.mock.calls[0][0]).toBe('graph LR\n A --> B');
    expect(fallback.image).not.toHaveBeenCalled();
  });
});
