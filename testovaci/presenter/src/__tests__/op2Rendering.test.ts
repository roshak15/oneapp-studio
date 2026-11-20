import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PresentationSupplement, PresentationViewer } from '../features/presenter/PresentationViewer';
import { SlideContentBlocks } from '../features/presenter/SlideContentBlocks';
import { buildRevealHtml } from '../features/publish/exporters/revealHtml';
import { normalizeDeck } from '../features/ingest/jsonSchema';
import { OP2_BLUE, OP2_LOGO_PNG_DATA_URI, OP2_LOGO_SVG_DATA_URI } from '../shared/theme/op2Brand';
import type { LectureDeck, Slide, SlideContent, SlideType } from '../core/types/presentation';
import op2Css from '../shared/theme/op2.css?raw';

// Vitest's node environment otherwise stubs all CSS imports, including ?raw.
vi.mock('../shared/theme/op2.css?raw', async () => {
  const { readFileSync } = await import('node:fs');
  return { default: readFileSync(new URL('../shared/theme/op2.css', import.meta.url), 'utf8') };
});

const sample: LectureDeck = {
  title: 'Architektura sítí', subject: 'Počítačové sítě', author: 'Vyučující',
  slides: [{ id: 's1', title: 'Principy', type: 'theory', content: { bullet_points: ['<strong>První bod</strong>', 'Druhý bod'] } }],
};
const options = { subjectTheme: 'net', colorScheme: 'dark' } as const;
const renderViewer = (deck: LectureDeck, onSlideChange = vi.fn()) => renderToStaticMarkup(createElement(PresentationViewer, {
  deck, activeSlideIndex: 0, onSlideChange, isFullscreen: false, onToggleFullscreen: vi.fn(),
}));
const renderSupplement = (deck: LectureDeck, mode: 'cover' | 'sources') =>
  renderToStaticMarkup(createElement(PresentationSupplement, { deck, mode }));

describe('OP2 rendering and marker inheritance', () => {
  it.each([
    [undefined, undefined, true],
    [true, undefined, true],
    [false, undefined, false],
    [undefined, false, false],
    [true, false, false],
    [false, true, true],
  ] as const)('deck markers %s, slide markers %s → visible %s', (deckMarkers, slideMarkers, visible) => {
    for (const template of [undefined, 'default', 'op2'] as const) {
      const deck: LectureDeck = {
        ...sample, template, show_bullet_markers: deckMarkers,
        slides: [{ ...sample.slides[0], show_bullet_markers: slideMarkers }],
      };
      const before = structuredClone(deck);
      const preview = renderViewer(deck);
      const exported = buildRevealHtml(deck, options);
      expect(preview.includes('data-bullet-markers="hidden"')).toBe(!visible);
      expect(exported.includes('<ul data-bullet-markers="hidden"')).toBe(!visible);
      for (const html of [preview, exported]) {
        expect(html).toContain('<strong>První bod</strong>');
        expect(html).toContain('Druhý bod');
        expect(html.match(/<li(?:\s|>)/g)).toHaveLength(2);
        expect(html).toContain('</ul>');
      }
      expect(deck).toEqual(before);
    }
  });

  it('retains exactly the original default list markup and does not mutate defaults', () => {
    const slide: Slide = { id: 's', title: '', type: 'theory', content: { bullet_points: ['Text'] } };
    expect(renderToStaticMarkup(createElement(SlideContentBlocks, { slide }))).toBe(
      '<ul class="space-y-2 text-sm leading-relaxed list-disc list-inside"><li>Text</li></ul>',
    );
    expect(slide).not.toHaveProperty('show_bullet_markers');
  });

  it('hides the marker and removes indentation when markers are hidden', () => {
    expect(op2Css).toContain('ul[data-bullet-markers="hidden"] > li::marker');
    expect(op2Css).toContain('color: transparent;');
    expect(op2Css).toContain('list-style: none');
    expect(op2Css).toContain('padding-left: 0');
  });

  it('keeps the original theme/watermark for default and adds isolated light OP2 with subtle watermark', () => {
    const original = renderViewer(sample);
    const op2 = renderViewer({ ...sample, template: 'op2' });
    const op2NoWatermark = renderViewer({ ...sample, template: 'op2', watermark: false });
    expect(original).toContain('KrizikPrez Engine');
    expect(original).toContain('<circle cx="12" cy="12" r="10"');
    expect(original).not.toContain('class="op2-footer"');
    // OP2 podporuje jemný vodotisk (snížená opacity, op2 modrá) a lze jej vypnout
    expect(op2).toContain('<circle cx="12" cy="12" r="10"');
    expect(op2).toContain('opacity:0.035');
    expect(op2NoWatermark).not.toContain('<circle cx="12" cy="12" r="10"');
    expect(op2).toContain('data-template="op2"');
    expect(op2).toContain('class="op2-footer"');
    expect(op2).toContain('class="op2-logo"');
    expect(op2).toContain('data:image/svg+xml;');
    expect(op2).toContain('--op2-blue:#1674bb');
    expect(op2Css).toContain('color-scheme: light;');
    expect(op2Css).toContain('--bg-surface: #fff;');
    expect(op2Css).toContain('aspect-ratio: 594.96 / 141.75;');
    expect(OP2_BLUE).toBe('#1674bb');
    expect(OP2_LOGO_SVG_DATA_URI).toMatch(/^data:image\/svg\+xml/);
    expect(OP2_LOGO_PNG_DATA_URI).toMatch(/^data:image\/png;base64,/);
  });

  it('provides accessible local cover/content/sources buttons without changing the callback contract', () => {
    const onSlideChange = vi.fn();
    const deck = { ...sample, sources: [{ title: 'Dodané podklady' }] };
    const html = renderViewer(deck, onSlideChange);
    expect(html).toContain('aria-label="Zobrazení náhledu"');
    expect(html).toContain('aria-pressed="false">Úvodní snímek</button>');
    expect(html).toContain('aria-pressed="true">Obsah snímku</button>');
    expect(html).toContain('Zdroje (1)');
    expect(html).toContain('data-preview-mode="slide"');
    expect(html).toContain('aria-label="Přejít na snímek 1"');
    expect(onSlideChange).not.toHaveBeenCalled();
    expect(deck.slides).toHaveLength(1);
    expect(renderSupplement(deck, 'cover')).toContain('<h2>Architektura sítí</h2>');
    expect(renderSupplement(deck, 'sources')).toContain('Dodané podklady');
  });

  it('does not invent sources or duplicate the automatically exported cover', () => {
    for (const template of ['default', 'op2'] as const) {
      const deck = { ...sample, template };
      const html = buildRevealHtml(deck, options);
      expect(html.match(/<section[\s>]/g)).toHaveLength(2);
      expect(html.match(/data-page-kind="cover"/g)).toHaveLength(1);
      expect(html).not.toContain('data-page-kind="sources"');
      expect(renderViewer(deck)).toMatch(/disabled=""[^>]*title="Prezentace nemá doplněné zdroje"/);
      expect(renderSupplement(deck, 'sources')).toBe('<p>Žádné zdroje nebyly doplněny.</p>');
    }
  });

  it('escapes actual source fields, retains locators and paginates exported sources', () => {
    const deck: LectureDeck = {
      ...sample, template: 'op2',
      sources: [
        { title: '<script>bad()</script>', url: 'javascript:alert(1)', locator: 's. 42', kind: 'Kniha' },
        { title: 'Dokumentace', url: 'https://example.org/?a=1&b=2', locator: 'Kapitola <2>' },
        { title: 'Soubor', url: 'file:///etc/passwd' },
        { title: 'Data', url: 'data:text/html,<script>x</script>' },
        { title: 'Pátý skutečný podklad', kind: 'Skripta' },
      ],
    };
    const preview = renderSupplement(deck, 'sources');
    const html = buildRevealHtml(deck, options);
    for (const output of [preview, html]) {
      expect(output).not.toContain('href="javascript:');
      expect(output).not.toContain('href="file:');
      expect(output).not.toContain('href="data:');
      expect(output).not.toContain('<script>bad()</script>');
      expect(output).toContain('&lt;script&gt;bad()&lt;/script&gt;');
      expect(output).toContain('href="https://example.org/?a=1&amp;b=2"');
      expect(output).toContain('s. 42');
      expect(output).toContain('Kapitola &lt;2&gt;');
      expect(output).toContain('Pátý skutečný podklad');
      expect(output).toContain('rel="noopener noreferrer"');
    }
    expect(html.match(/data-page-kind="sources"/g)).toHaveLength(2);
    expect(html.match(/<section[\s>]/g)).toHaveLength(4);
    expect(html.match(/class="op2-footer"/g)).toHaveLength(4);
    expect(html).toContain('start="5"');
  });

  it('preserves all presentation settings through normalization and rendering', () => {
    const input: LectureDeck = {
      ...sample, template: 'op2', show_bullet_markers: false,
      slides: [{ ...sample.slides[0], show_bullet_markers: true }],
      sources: [{ title: 'RFC', url: 'https://example.org/rfc', locator: '§ 3', kind: 'Specifikace' }],
    };
    const normalized = normalizeDeck(JSON.parse(JSON.stringify(input)));
    expect(normalized.template).toBe('op2');
    expect(normalized.show_bullet_markers).toBe(false);
    expect(normalized.slides[0].show_bullet_markers).toBe(true);
    expect(normalized.sources).toEqual(input.sources);
    const before = structuredClone(normalized);
    renderViewer(normalized);
    buildRevealHtml(normalized, options);
    expect(normalized).toEqual(before);
  });
});

const mixed: SlideContent = {
  bullet_points: ['BULLET_TOKEN'],
  code: { language: 'js', snippet: 'CODE_TOKEN' },
  terminal: { command: 'TERMINAL_TOKEN', output: 'OUTPUT_TOKEN' },
  mermaid_diagram: 'graph LR\n A[DIAGRAM_TOKEN] --> B',
  table: { headers: ['TABLE_TOKEN'], rows: [['CELL_TOKEN']] },
  images: [{ url: 'https://example.org/image.png', caption: 'IMAGE_TOKEN' }],
  embed: { url: 'https://example.org/embed', title: 'EMBED_TOKEN' },
};

describe('Reveal multimedia and safe OP2 content', () => {
  it.each([
    ['theory', null], ['code_walkthrough', 'CODE_TOKEN'], ['terminal_output', 'TERMINAL_TOKEN'],
    ['network_topology', 'DIAGRAM_TOKEN'], ['table', 'TABLE_TOKEN'], ['image', 'IMAGE_TOKEN'], ['embed', 'EMBED_TOKEN'],
  ] as const)('exports bullets and only the specialised %s content', (type: SlideType, visible) => {
    const deck: LectureDeck = { ...sample, template: 'op2', slides: [{ id: 'mixed', title: 'Mixed', type, content: mixed }] };
    const before = structuredClone(deck);
    const html = buildRevealHtml(deck, options);
    expect(html).toContain('BULLET_TOKEN');
    for (const token of ['CODE_TOKEN', 'TERMINAL_TOKEN', 'DIAGRAM_TOKEN', 'TABLE_TOKEN', 'IMAGE_TOKEN', 'EMBED_TOKEN']) {
      expect(html.includes(token), token).toBe(token === visible);
    }
    expect(deck).toEqual(before);
  });

  it('escapes image/table text, exports all images and blocks executable media URLs', () => {
    const deck: LectureDeck = {
      ...sample, template: 'op2', slides: [
        { id: 'img', title: 'Images', type: 'image', content: { images: [
          { url: 'https://example.org/x.png?a=1&b=2', caption: 'A "< B' },
          { url: 'javascript:alert(1)', caption: 'Second' },
          ...Array.from({ length: 4 }, (_, i) => ({ url: `https://example.org/${i}.png`, caption: `Caption ${i}` })),
        ] } },
        { id: 'table', title: 'Table', type: 'table', content: { table: { headers: ['<b>Head</b>'], rows: [['<script>cell</script>']] } } },
        { id: 'embed', title: 'Embed', type: 'embed', content: { embed: { url: 'data:text/html,<script>x</script>' } } },
      ],
    };
    const html = buildRevealHtml(deck, options);
    expect(html.match(/<figure>/g)).toHaveLength(6);
    expect(html).toContain('alt="A &quot;&lt; B"');
    expect(html).toContain('src="https://example.org/x.png?a=1&amp;b=2"');
    expect(html).not.toContain('src="javascript:');
    expect(html).not.toContain('src="data:text/html');
    expect(html).toContain('<th scope="col">&lt;b&gt;Head&lt;/b&gt;</th>');
    expect(html).toContain('<td>&lt;script&gt;cell&lt;/script&gt;</td>');
  });

  it('uses a light Mermaid theme with strict text handling and independent error recovery', () => {
    const deck: LectureDeck = { ...sample, template: 'op2', slides: [{
      id: 'mermaid', title: 'Mermaid', type: 'network_topology', content: { mermaid_diagram: 'graph LR\n A["<script>evil</script>"] --> B' },
    }] };
    const html = buildRevealHtml(deck, options);
    expect(html).toContain("theme: 'default', securityLevel: 'strict'");
    expect(html).toContain('&lt;script&gt;evil&lt;/script&gt;');
    expect(html).not.toContain('<script>evil</script>');
    expect(html).toContain(".catch(function()");
    expect(html).toContain('data-theme="light" data-template="op2"');
    expect(buildRevealHtml(sample, options)).toContain("theme: 'dark'");
  });

  it('preserves SVG data images as escaped inert images, not inline document markup', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>OP2</text></svg>';
    const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    const html = buildRevealHtml({
      ...sample, slides: [{
        id: 'svg', title: 'SVG', type: 'image', content: { images: [{ url: uri, caption: 'Dodané SVG' }] },
      }],
    }, options);
    expect(html).toContain(`src="${uri}"`);
    expect(html).toContain('alt="Dodané SVG"');
    expect(html).not.toContain(svg);
  });

  it('supports separating heading color from body text color', () => {
    const customized: LectureDeck = {
      ...sample,
      template: 'op2',
      color_heading: '#e11d48',
      color_body: '#4c6277',
      slides: [
        {
          ...sample.slides[0],
          color_heading: '#1674bb',
          color_body: '#203246',
        },
      ],
    };
    const viewerHtml = renderViewer(customized);
    expect(viewerHtml).toContain('color:#1674bb');
    expect(viewerHtml).toContain('color:#203246');

    const revealHtml = buildRevealHtml(customized, options);
    expect(revealHtml).toContain('color:#1674bb !important');
    expect(revealHtml).toContain('color:#203246 !important');
  });
});
