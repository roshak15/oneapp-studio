import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Code2, FileText, Image, MonitorPlay, Network, Terminal } from 'lucide-react';
import type { LectureDeck, Slide, SlideContent, SlideType } from '../core/types/presentation';
import { SlideEditor } from '../features/studio/SlideEditor';
import { PresentationViewer } from '../features/presenter/PresentationViewer';
import { SlideContentBlocks } from '../features/presenter/SlideContentBlocks';
import {
  createDefaultSlideContent,
  getSlideDefinition,
  isSlideType,
  quickAddSlideTypes,
  slideRegistry,
  slideTypeOptions,
} from '../features/presenter/registry';

const slideTypes: SlideType[] = [
  'theory', 'code_walkthrough', 'terminal_output', 'network_topology', 'table', 'embed', 'image', 'blocks',
];
const bullets = ['Klíčové poznatky pro studenty SPŠE.'];
const expectedDefaults: Record<SlideType, SlideContent> = {
  theory: { bullet_points: bullets },
  code_walkthrough: {
    bullet_points: bullets,
    code: { language: 'cpp', snippet: '#include <stdio.h>\n...' },
  },
  terminal_output: {
    bullet_points: bullets,
    terminal: { command: 'ps -ef', output: 'root 1 0 ...' },
  },
  network_topology: {
    bullet_points: bullets,
    mermaid_diagram: 'graph LR\n  PC1[Klient] --> SW[Switch]',
  },
  table: { bullet_points: bullets },
  embed: {
    bullet_points: bullets,
    embed: { url: 'https://', title: 'Interaktivní simulace' },
  },
  image: {
    bullet_points: bullets,
    images: [{ url: '', caption: 'Popisek obrázku' }],
  },
  blocks: {
    bullet_points: bullets,
    blocks: [{ title: 'Blok 1', text: 'Obsah' }, { title: 'Blok 2', text: 'Obsah' }],
  },
};

// Pořadí klíčů vstupu je obrácené, aby test nezávisel na pořadí v JSONu.
const mixedContent: SlideContent = {
  blocks: [{ text: 'BLOCK_TOKEN' }],
  mermaid_diagram: 'graph LR\n  A --> B',
  images: [{ url: '', caption: 'IMAGE_TOKEN' }],
  table: { headers: ['TABLE_TOKEN'], rows: [['CELL_TOKEN']] },
  embed: { url: 'https://example.com/simulation', title: 'EMBED_TOKEN' },
  terminal: { command: 'TERMINAL_TOKEN', output: 'OUTPUT_TOKEN' },
  code: { language: 'python', snippet: 'CODE_TOKEN', highlight_lines: '2,4-5' },
  bullet_points: ['<strong>BULLET_TOKEN</strong>', 'SECOND_BULLET'],
};
// Očekávání podle predikátů fe1fac9, nikoli podle nového registru.
const typeContentMarkers: Record<SlideType, string | null> = {
  theory: null,
  code_walkthrough: 'CODE_TOKEN',
  terminal_output: 'TERMINAL_TOKEN',
  network_topology: 'Vykresluji síťový diagram Mermaid',
  table: 'TABLE_TOKEN',
  embed: 'EMBED_TOKEN',
  image: 'IMAGE_TOKEN',
  blocks: 'BLOCK_TOKEN',
};

function makeSlide(type: SlideType, content: SlideContent): Slide {
  return { id: 's1', title: 'Testovací snímek', type, content };
}

function makeDeck(slide: Slide): LectureDeck {
  return { title: 'Testovací prezentace', subject: 'Počítačové sítě', author: 'SPŠE', slides: [slide] };
}

function renderBlocks(type: SlideType, content: SlideContent): string {
  return renderToStaticMarkup(createElement(SlideContentBlocks, { slide: makeSlide(type, content) }));
}

function expectOriginalVisibleBlocks(type: SlideType, html: string) {
  expect(html).toContain('<strong>BULLET_TOKEN</strong>');
  const lastBullet = html.indexOf('SECOND_BULLET');
  expect(lastBullet).toBeGreaterThan(html.indexOf('BULLET_TOKEN'));
  for (const [blockType, marker] of Object.entries(typeContentMarkers)) {
    if (!marker) continue;
    if (blockType !== type) {
      expect(html).not.toContain(marker);
      continue;
    }
    const position = html.indexOf(marker);
    expect(position, marker).toBeGreaterThan(lastBullet);
    // Some markers (e.g. embed title, mermaid diagram) may appear multiple times
    // (as text node AND as html attribute), so we only check the first occurrence is present.
  }
}

describe('registr typů snímků', () => {
  it('obsahuje přesně všech sedm podporovaných typů', () => {
    expect(Object.keys(slideRegistry)).toEqual(slideTypes);
    for (const type of slideTypes) {
      expect(isSlideType(type)).toBe(true);
      expect(getSlideDefinition(type).type).toBe(type);
    }
  });

  it.each(slideTypes)('zachovává přesný výchozí obsah typu %s', (type) => {
    expect(createDefaultSlideContent(type)).toEqual(expectedDefaults[type]);
    expect(getSlideDefinition(type).createContent()).toEqual(expectedDefaults[type]);
  });

  it.each(slideTypes)('vytváří nezávislé vnořené objekty a pole typu %s', (type) => {
    const first = createDefaultSlideContent(type);
    const second = createDefaultSlideContent(type);
    expect(first).not.toBe(second);
    expect(first.bullet_points).not.toBe(second.bullet_points);
    first.bullet_points?.push('Změna prvního snímku');
    if (first.code) first.code.snippet = 'jiný kód';
    if (first.terminal) first.terminal.command = 'jiný příkaz';
    if (first.embed) first.embed.title = 'jiný název';
    if (first.images) {
      first.images[0].caption = 'jiný obrázek';
      first.images.push({ url: 'https://example.com/new.png' });
    }
    expect(second).toEqual(expectedDefaults[type]);
    expect(createDefaultSlideContent(type)).toEqual(expectedDefaults[type]);
  });

  it('zachovává stávající ikony a jejich barvy včetně obecné ikony tabulky', () => {
    const icons = [FileText, Code2, Terminal, Network, FileText, MonitorPlay, Image, FileText];
    const colors = [
      'text-blue-400', 'text-cyan-400', 'text-emerald-400', 'text-amber-400',
      'text-blue-400', 'text-fuchsia-400', 'text-pink-400', 'text-indigo-400',
    ];
    slideTypes.forEach((type, index) => {
      expect(slideRegistry[type].icon).toBe(icons[index]);
      expect(slideRegistry[type].iconClassName).toBe(colors[index]);
    });
  });

  it('nemění pořadí, popisky ani nabídku stávajících ovládacích prvků', () => {
    expect(slideTypeOptions.map(({ type, label }) => [type, label])).toEqual([
      ['theory', 'Teorie (odrážky)'],
      ['code_walkthrough', 'C/C++ kód'],
      ['terminal_output', 'Bash terminál'],
      ['network_topology', 'Mermaid topologie'],
      ['embed', 'Simulace (iframe)'],
      ['image', 'Obrázek / Galerie (URL)'],
      ['blocks', 'Vizuální bloky'],
    ]);
    expect(quickAddSlideTypes.map(({ type, quickAdd }) => [type, quickAdd])).toEqual([
      ['code_walkthrough', { label: 'Kód' }],
      ['terminal_output', { label: 'Terminál' }],
      ['network_topology', { label: 'Mermaid topologie', fullWidth: true }],
      ['embed', { label: 'Embed (iframe)' }],
      ['image', { label: 'Obrázek' }],
      ['blocks', { label: 'Vizuální bloky' }],
    ]);
    expect(slideRegistry.table.label).toBe('Tabulka');
  });

  it.each(['', 'future_type', 'THEORY', '__proto__', 'constructor', 'toString'])(
    'bezpečně použije obecnou definici pro neznámý typ %s',
    (type) => {
      expect(isSlideType(type)).toBe(false);
      expect(getSlideDefinition(type)).toBe(slideRegistry.theory);
    },
  );
});

describe('registr bloků zachovává podmínky původního náhledu', () => {
  it.each(slideTypes)('vykreslí výchozí obsah typu %s včetně odrážek', (type) => {
    const html = renderBlocks(type, createDefaultSlideContent(type));
    expect(html).toContain('<li>Klíčové poznatky pro studenty SPŠE.</li>');
    const extra: Record<SlideType, string> = {
      theory: '</ul>',
      code_walkthrough: 'language-cpp',
      terminal_output: 'ps -ef',
      network_topology: 'Vykresluji síťový diagram Mermaid...',
      table: '</ul>',
      embed: '<iframe',
      image: 'Zadejte URL obrázku',
      blocks: 'Blok 1',
    };
    expect(html).toContain(extra[type]);
  });

  it.each(slideTypes)('na snímku %s zobrazí odrážky a jen původně povolený blok', (type) => {
    const before = structuredClone(mixedContent);
    const html = renderBlocks(type, mixedContent);
    expectOriginalVisibleBlocks(type, html);
    expect(mixedContent).toEqual(before);
  });

  it.each(slideTypes)('změna typu %s na teorii skryje specializovaný blok bez smazání dat', (type) => {
    const slide = makeSlide(type, structuredClone(mixedContent));
    const before = structuredClone(slide.content);
    const render = () => renderToStaticMarkup(createElement(SlideContentBlocks, { slide }));
    const initial = render();
    expectOriginalVisibleBlocks(type, initial);
    slide.type = 'theory';
    expectOriginalVisibleBlocks('theory', render());
    expect(slide.content).toEqual(before);
    slide.type = type;
    expect(render()).toBe(initial);
  });

  it('pro samostatné odrážky nepřidává obalový element', () => {
    expect(renderBlocks('theory', { bullet_points: ['Text'] })).toBe(
      '<ul class="space-y-2 text-sm leading-relaxed list-disc list-inside"><li>Text</li></ul>',
    );
  });

  it('prázdný snímek ani prázdná pole nevytvářejí zbytečné bloky', () => {
    expect(renderToStaticMarkup(createElement(SlideContentBlocks))).toBe('');
    expect(renderBlocks('theory', {})).toBe('');
    expect(renderBlocks('theory', {
      bullet_points: [], images: [], table: { headers: [], rows: [['skrytý řádek']] },
      mermaid_diagram: '',
    })).toBe('');
    expect(renderBlocks('code_walkthrough', {})).toBe('');
    expect(renderBlocks('terminal_output', {})).toBe('');
    expect(renderBlocks('image', {})).toBe('');
    expect(renderBlocks('table', {})).toBe('');
    expect(renderBlocks('table', { table: { headers: [], rows: [['skrytý řádek']] } })).toBe('');
    expect(renderBlocks('image', { images: [] })).toBe('');
  });

  it('zachovává prázdné stavy iframe a Mermaid pouze u příslušného typu', () => {
    expect(renderBlocks('embed', {})).toContain('Zadejte URL simulace v editoru snímku');
    expect(renderBlocks('embed', {})).not.toContain('<iframe');
    expect(renderBlocks('network_topology', {})).toContain('Vykresluji síťový diagram Mermaid...');
    expect(renderBlocks('theory', { embed: { url: '', title: 'Prázdná simulace' } }))
      .toBe('');
    expect(renderBlocks('theory', { mermaid_diagram: 'graph LR\n A --> B' })).toBe('');
  });

  it('zachovává výchozí jazyk a název iframe i prázdné textové bloky', () => {
    const content: SlideContent = {
      code: { language: '', snippet: '' },
      terminal: { command: '', output: '' },
      embed: { url: 'https://example.com' },
    };
    expect(renderBlocks('code_walkthrough', content)).toContain('language-cpp');
    expect(renderBlocks('terminal_output', content)).toContain('bash — spse@linux-lab:~');
    const html = renderBlocks('embed', content);
    expect(html).toContain('title="Vložený obsah"');
    expect(html).toContain('class="absolute inset-0 w-full h-full border-none"');
    expect(html).toContain('allowFullScreen=""');
  });

  it.each([
    ['code_walkthrough', 1],
    ['terminal_output', 2],
    ['table', 2],
  ] as const)('ponechává HTML v odrážkách, ale escapuje obsah typu %s', (type, count) => {
    const text = '<script>alert("x")</script>';
    const html = renderBlocks(type, {
      bullet_points: ['<b>Tučný text</b>'],
      code: { language: 'html', snippet: text },
      terminal: { command: text, output: text },
      table: { headers: [text], rows: [[text]] },
    });
    expect(html).toContain('<li><b>Tučný text</b></li>');
    expect(html).not.toContain('<script>');
    expect(html.match(/&lt;script&gt;/g)).toHaveLength(count);
  });

  it('zachovává tabulku s prázdnými řádky, pořadí buněk i krátké řádky', () => {
    const html = renderBlocks('table', {
      table: { headers: ['První sloupec', 'Druhý sloupec'], rows: [['Buňka A', 'Buňka B'], ['Buňka C']] },
    });
    expect(html.indexOf('První sloupec')).toBeLessThan(html.indexOf('Druhý sloupec'));
    expect(html.indexOf('Buňka A')).toBeLessThan(html.indexOf('Buňka B'));
    expect(html.indexOf('Buňka B')).toBeLessThan(html.indexOf('Buňka C'));
    expect(html.match(/<td /g)).toHaveLength(3);
    const emptyTableHtml = renderBlocks('table', { table: { headers: ['Pouze záhlaví'], rows: [] } });
    expect(emptyTableHtml).toContain('<tbody');
  });

  it('zachovává jednosloupcovou a dvousloupcovou galerii i textové fallbacky', () => {
    const single = renderBlocks('image', { images: [{ url: '', caption: 'První obrázek' }] });
    expect(single).toContain('grid-cols-1 max-w-lg mx-auto');
    expect(single).toContain('Zadejte URL obrázku');
    const multiple = renderBlocks('image', {
      images: [
        { url: 'https://example.com/a.png', caption: 'První obrázek' },
        { url: 'https://example.com/b.png' },
      ],
    });
    expect(multiple).toContain('grid-cols-2 max-w-2xl mx-auto');
    expect(multiple).toContain('alt="První obrázek"');
    expect(multiple).toContain('alt="Slide image"');
    expect(multiple.indexOf('alt="První obrázek"')).toBeLessThan(multiple.indexOf('alt="Slide image"'));
  });
});

describe('napojení editoru a náhledu', () => {
  it.each(slideTypes)('náhled typu %s používá původní predikáty i pro smíšený obsah', (type) => {
    const html = renderToStaticMarkup(createElement(PresentationViewer, {
      deck: makeDeck(makeSlide(type, mixedContent)),
      activeSlideIndex: 0,
      onSlideChange: () => {},
      isFullscreen: false,
      onToggleFullscreen: () => {},
    }));
    expectOriginalVisibleBlocks(type, html);
    expect(html).toContain('Testovací snímek');
  });

  it('náhled zachovává fallback na první snímek a prázdnou prezentaci', () => {
    const renderViewer = (slides: Slide[], activeSlideIndex: number) => renderToStaticMarkup(
      createElement(PresentationViewer, {
        deck: { ...makeDeck(makeSlide('theory', {})), slides },
        activeSlideIndex,
        onSlideChange: () => {},
        isFullscreen: false,
        onToggleFullscreen: () => {},
      }),
    );
    expect(renderViewer([makeSlide('theory', { bullet_points: ['První snímek'] })], 99))
      .toContain('<li>První snímek</li>');
    expect(renderViewer([], 0)).toContain('KrizikPrez Engine');
  });

  it.each(slideTypes)('editor typu %s ukazuje jen původní formulář a zachovává picker', (type) => {
    const html = renderToStaticMarkup(createElement(SlideEditor, {
      deck: makeDeck(makeSlide(type, mixedContent)),
      activeSlideIndex: 0,
      onSelectSlide: () => {},
      onUpdateDeck: () => {},
    }));
    expect(html).toContain('Výkladové odrážky pro studenty');
    const editorTitles: Partial<Record<SlideType, string>> = {
      code_walkthrough: 'C/C++ Zdrojový Kód',
      terminal_output: 'Příkaz a Výstup Linux Terminálu',
      network_topology: 'Mermaid.js Síťová Topologie',
      embed: 'Embed Interaktivní Simulace (iframe)',
      image: 'Obrázky na snímku',
    };
    for (const [editorType, text] of Object.entries(editorTitles)) {
      if (editorType === type) expect(html).toContain(text);
      else expect(html).not.toContain(text);
    }
    const picker = html.match(/<select[^>]*aria-label="Typ snímku"[^>]*>(.*?)<\/select>/)?.[1];
    expect(picker).toBeDefined();
    expect(picker?.match(/<option /g)).toHaveLength(type === 'table' ? 8 : 7);
    if (type === 'table') expect(picker).toContain('value="table"');
    else expect(picker).not.toContain('value="table"');
    for (const { type: optionType, label } of slideTypeOptions) {
      expect(picker).toContain(`value="${optionType}"`);
      expect(picker).toContain(label);
    }
  });

  it('editor při změně kódu na teorii formulář skryje a při návratu obnoví původní data', () => {
    const slide = makeSlide('code_walkthrough', structuredClone(mixedContent));
    const before = structuredClone(slide.content);
    const render = () => renderToStaticMarkup(createElement(SlideEditor, {
      deck: makeDeck(slide),
      activeSlideIndex: 0,
      onSelectSlide: () => {},
      onUpdateDeck: () => {},
    }));
    const original = render();
    expect(original).toContain('C/C++ Zdrojový Kód');
    expect(original).toContain('CODE_TOKEN');
    slide.type = 'theory';
    const theory = render();
    expect(theory).not.toContain('C/C++ Zdrojový Kód');
    expect(theory).not.toContain('CODE_TOKEN');
    expect(theory).toContain('SECOND_BULLET');
    expect(slide.content).toEqual(before);
    slide.type = 'code_walkthrough';
    expect(render()).toBe(original);
  });

  it.each([
    ['Operační systémy', '<rect x="4" y="4" width="16" height="16"'],
    ['Počítačové sítě', '<circle cx="12" cy="12" r="10"'],
    ['Kyberbezpečnost', 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  ])('před připojením DOM odvozuje vodoznak z předmětu %s', (subject, watermark) => {
    const html = renderToStaticMarkup(createElement(PresentationViewer, {
      deck: { ...makeDeck(makeSlide('theory', {})), subject },
      activeSlideIndex: 0,
      onSlideChange: () => {},
      isFullscreen: false,
      onToggleFullscreen: () => {},
    }));
    expect(html).toContain(watermark);
  });
});
