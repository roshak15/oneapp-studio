import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LectureDeck, Slide, SlideContent, SlideType } from '../core/types/presentation';
import { SlideEditor } from '../features/studio/SlideEditor';
import { SingleSlideJsonEditor } from '../features/studio/SingleSlideJsonEditor';
import { parseSingleSlideJson, replaceSingleSlide } from '../features/studio/singleSlideJson';

const mixedContent: SlideContent = {
  bullet_points: ['První bod', '<strong>Druhý bod</strong>'],
  code: { language: 'python', snippet: 'print("A")', highlight_lines: '1' },
  terminal: { command: 'pwd', output: '/home' },
  mermaid_diagram: 'graph LR\n A --> B',
  table: { headers: ['Sloupec'], rows: [['Hodnota']] },
  embed: { url: 'https://example.com/demo', title: 'Ukázka', height: '400' },
  images: [{ url: 'https://example.com/image.png', caption: 'Obrázek' }],
};
const original: Slide = {
  id: 'original-slot',
  title: 'Původní snímek',
  type: 'theory',
  content: mixedContent,
  teacher_notes: 'Původní poznámka',
};
const slideTypes: SlideType[] = [
  'theory', 'code_walkthrough', 'terminal_output', 'network_topology', 'table', 'embed', 'image',
];

function makeDeck(): LectureDeck {
  return {
    title: 'Název celé prezentace',
    author: 'Autorka',
    subject: 'Předmět',
    template: 'op2',
    show_bullet_markers: false,
    sources: [{ title: 'Učebnice', url: 'https://example.com/book', locator: 'str. 42', kind: 'kniha' }],
    slides: [
      { id: 'first', title: 'První', type: 'theory', content: { bullet_points: ['A'] } },
      structuredClone(original),
      { id: 'last', title: 'Poslední', type: 'image', content: { images: [{ url: 'https://example.com/last.png' }] } },
    ],
  };
}

function parse(value: unknown) {
  return parseSingleSlideJson(JSON.stringify(value), original);
}

describe('JSON jednoho snímku – striktní hranice', () => {
  it.each(slideTypes)('zachovává explicitní typ %s i všechna přítomná média', (type) => {
    const slide: Slide = { ...original, type, show_bullet_markers: false };
    expect(parse(slide)).toEqual({ ok: true, slide });
  });

  it('po změně kódu na teorii neodvozuje typ z ponechaného kódu', () => {
    const result = parse({
      title: 'Nyní teorie',
      type: 'theory',
      content: { code: mixedContent.code, bullet_points: ['Výklad'] },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.slide.type).toBe('theory');
    expect(result.slide.content.code).toEqual(mixedContent.code);
  });

  it('přijímá i prázdný objekt obsahu a nevyžaduje id', () => {
    expect(parse({ title: 'Prázdný koncept', type: 'theory', content: {} })).toEqual({
      ok: true,
      slide: { id: original.id, title: 'Prázdný koncept', type: 'theory', content: {} },
    });
  });

  it.each(['different-id', 'first', 'last', ''])('vstupní id "%s" nemění identitu vybraného snímku', (id) => {
    const result = parse({ ...original, id });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.slide.id).toBe(original.id);
  });

  it.each(['', '{', '{"title":"Neuzavřený}', '{"a":1,}', '```json\n{}\n```'])('odmítá neplatný zápis %j', (text) => {
    const result = parseSingleSlideJson(text, original);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('Neplatný JSON byl přijat.');
    expect(result.message).toContain('Neplatný JSON');
    expect(result).not.toHaveProperty('slide');
  });

  it.each([
    null, false, true, 12, 'samotný text', [], [original],
    {}, { slides: [original] }, { deck: { slides: [original] } }, { presentation: { slides: [original] } },
    { ...original, slides: [] },
    { ...original, title: '' }, { ...original, title: ' \n\t' }, { ...original, title: 42 },
    { ...original, title: null }, { ...original, type: 'video' }, { ...original, type: null },
    { title: 'Chybí typ', content: {} }, { title: 'Chybí obsah', type: 'theory' },
    { ...original, content: null }, { ...original, content: [] }, { ...original, content: 42 },
    { ...original, content: 'text' }, { ...original, id: 123 },
    { ...original, teacher_notes: [] }, { ...original, show_bullet_markers: 'false' },
    { ...original, show_bullet_markers: null }, { ...original, template: 'op2' },
    { ...original, sources: [] }, { ...original, author: 'Celá prezentace' },
  ])('neaplikuje chybný tvar %#', (input) => {
    const before = structuredClone(original);
    const result = parse(input);
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty('slide');
    expect(original).toEqual(before);
  });

  it.each([
    { bullet_points: 'text' }, { bullet_points: [{ text: 'Text' }] }, { bullet_points: [['Text']] },
    { code: 'print(1)' }, { code: null }, { code: [] }, { code: { snippet: {} } },
    { code: { language: 42 } }, { code: { snippet: 'a', highlight_lines: {} } },
    { terminal: 'pwd' }, { terminal: { output: {} } }, { terminal: { command: [] } },
    { mermaid_diagram: ['graph LR'] }, { mermaid_diagram: null },
    { embed: [] }, { embed: { url: {} } }, { embed: { height: {} } },
    { table: 'a|b' }, { table: { headers: 'a' } }, { table: { rows: ['a'] } },
    { table: { rows: [[{}]] } }, { table: { headers: [{}] } },
    { images: 'https://example.com/a.png' }, { images: [null] }, { images: ['https://example.com/a.png'] },
    { images: [{ caption: {} }] }, { images: [{ url: [] }] },
    { unknown_block: 'Nesmí tiše zmizet' },
  ])('odmítá chybný blok místo tichého vymazání obsahu %#', (content) => {
    const result = parse({ ...original, content });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('Chybný obsah byl přijat.');
    expect(result.message).toContain('content.');
  });

  it('ověřené historické číselné buňky a neúplná média zachovává bez změny', () => {
    const content = {
      bullet_points: ['Text', 42, false, null],
      table: { headers: ['Hodnota', 2026], rows: [[42, true], [null, 1.5]] },
      code: { snippet: 'print(42)', highlight_lines: [1, 2] },
      terminal: { output: 'výsledek' },
      embed: { url: 'https://example.com', height: 400 },
      images: [{ caption: 'Koncept obrázku' }],
    };
    const result = parse({ ...original, content });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.slide.content).toEqual(content);
  });
});

describe('JSON jednoho snímku – izolace od celé prezentace', () => {
  it('nahrazuje jen prostřední snímek, bez změn referencí, metadat, zdrojů a pořadí', () => {
    const deck = makeDeck();
    const before = structuredClone(deck);
    Object.freeze(deck.slides);
    Object.freeze(deck);
    const result = parseSingleSlideJson(JSON.stringify({
      id: 'first',
      title: 'Nový obrázkový snímek',
      type: 'image',
      content: { images: [{ url: 'https://example.com/new.png', caption: 'Nová ilustrace' }] },
      teacher_notes: 'Nové poznámky',
      show_bullet_markers: true,
    }), deck.slides[1]);
    if (!result.ok) throw new Error(result.message);
    const updated = replaceSingleSlide(deck, 1, result.slide);

    expect(updated).not.toBe(deck);
    expect(updated.slides).not.toBe(deck.slides);
    expect(updated.slides).toHaveLength(3);
    expect(updated.slides.map((slide) => slide.id)).toEqual(before.slides.map((slide) => slide.id));
    expect(new Set(updated.slides.map((slide) => slide.id)).size).toBe(3);
    expect(updated.slides[0]).toBe(deck.slides[0]);
    expect(updated.slides[2]).toBe(deck.slides[2]);
    expect(updated.slides[1]).toEqual(result.slide);
    expect(updated.slides[1].content).not.toHaveProperty('code');
    expect(updated.slides[1].show_bullet_markers).toBe(true);
    expect(updated.sources).toBe(deck.sources);
    const { slides: _oldSlides, ...oldMeta } = deck;
    const { slides: _newSlides, ...newMeta } = updated;
    expect(newMeta).toEqual(oldMeta);
    expect(deck).toEqual(before);
  });

  it('chrání ID pozice i při přímém volání náhrady', () => {
    const deck = makeDeck();
    const updated = replaceSingleSlide(deck, 1, deck.slides[0]);
    expect(updated.slides[1].id).toBe('original-slot');
    expect(updated.slides[0]).toBe(deck.slides[0]);
    expect(new Set(updated.slides.map((slide) => slide.id)).size).toBe(3);
  });

  it.each([-1, 3, 1.5, NaN, Infinity])('odmítá neexistující pozici %s místo rozšíření pole', (index) => {
    const deck = makeDeck();
    expect(() => replaceSingleSlide(deck, index, original)).toThrow('Vybraný snímek');
    expect(deck.slides).toHaveLength(3);
  });

  it('vynechané nastavení puntíků obnovuje dědění, nevnáší předchozí lokální override', () => {
    const result = parseSingleSlideJson(JSON.stringify({
      title: 'Bez override', type: 'theory', content: { bullet_points: ['A'] },
    }), { ...original, show_bullet_markers: false });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.slide).not.toHaveProperty('show_bullet_markers');
  });
});

describe('editor snímku – SSR a nastavení', () => {
  const renderEditor = (deck: LectureDeck, index = 1) => renderToStaticMarkup(createElement(SlideEditor, {
    deck, activeSlideIndex: index, onSelectSlide: vi.fn(), onUpdateDeck: vi.fn(), defaultShowSettings: true,
  }));

  it('funguje bez NotificationProvider a zobrazuje titul, šablonu i samostatné tlačítko JSON', () => {
    const html = renderEditor(makeDeck());
    expect(html).toContain('value="Název celé prezentace"');
    expect(html).toContain('aria-label="Šablona prezentace"');
    expect(html).toContain('value="default">Stávající motiv');
    expect(html).toContain('value="op2" selected="">OP2');
    expect(html).toContain('Zobrazit puntíky');
    expect(html).toContain('Puntíky na snímku:');
    expect(html).toContain('aria-label="Font nadpisů prezentace"');
    expect(html).toContain('aria-label="Font textu prezentace"');
    expect(html).toContain('data-testid="button-toggle-single-slide-json"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('data-testid="input-single-slide-json"');
    expect(html).not.toContain('Titulní snímek se v náhledu a exportu vytváří automaticky');
  });

  it.each(slideTypes)('picker správně zobrazuje aktivní typ %s, tabulku nabízí jen pro tabulkový snímek', (type) => {
    const deck = makeDeck();
    deck.slides[1].type = type;
    const html = renderEditor(deck);
    const picker = html.match(/<select[^>]*aria-label="Typ snímku"[^>]*>(.*?)<\/select>/)?.[1];
    expect(picker).toBeDefined();
    expect(picker?.match(/<option /g)).toHaveLength(type === 'table' ? 8 : 7);
    expect(picker).toContain(`value="${type}" selected=""`);
    if (type === 'table') {
      expect(picker).toContain('value="table" selected="">Tabulka (JSON)');
      expect(html).toContain('Obsah tabulky upravíte přes „JSON snímku“ v poli „content.table“');
    } else {
      expect(picker).not.toContain('value="table"');
      expect(html).not.toContain('Obsah tabulky upravíte');
    }
  });

  it.each([
    [undefined, undefined, 'inherit', true],
    [false, undefined, 'inherit', false],
    [true, undefined, 'inherit', true],
    [false, true, 'show', true],
    [true, false, 'hide', false],
    [undefined, false, 'hide', false],
  ] as const)('puntíky prezentace %s / snímku %s mají správný výchozí stav i dědění', (deckSetting, slideSetting, option, effective) => {
    const deck = makeDeck();
    delete deck.template;
    deck.show_bullet_markers = deckSetting;
    deck.slides[1].show_bullet_markers = slideSetting;
    const before = structuredClone(deck.slides[1].content);
    const html = renderEditor(deck);
    const checkbox = html.match(/<input[^>]*data-testid="checkbox-deck-bullet-markers"[^>]*>/)?.[0];
    expect(checkbox).toBeDefined();
    expect(checkbox?.includes('checked=""')).toBe(deckSetting ?? true);
    expect(html).toContain(`value="${option}" selected=""`);
    expect(html).toContain(`Aktuálně: ${effective ? 'zobrazené' : 'skryté'}`);
    expect(html).toContain('value="default" selected="">Stávající motiv');
    expect(deck.slides[1].content).toEqual(before);
  });

  it('samostatný panel obsahuje pouze JSON předaného snímku, nikoliv data prezentace', () => {
    const deck = makeDeck();
    const html = renderToStaticMarkup(createElement(SingleSlideJsonEditor, {
      id: 'panel', slide: deck.slides[1], slideIndex: 1, onApply: vi.fn(),
    }));
    const textarea = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)?.[1];
    expect(textarea).toBeDefined();
    expect(textarea).toContain('&quot;id&quot;: &quot;original-slot&quot;');
    expect(textarea).not.toContain('&quot;slides&quot;');
    expect(textarea).not.toContain('&quot;sources&quot;');
    expect(textarea).not.toContain('Název celé prezentace');
    expect(textarea).not.toContain('Autorka');
    expect(textarea).not.toContain('https://example.com/last.png');
    expect(html).toContain('JSON snímku 2');
    expect(html).toContain('nikoli ostatní snímky, jejich pořadí ani metadata');
    expect(html).toContain('Použít JSON snímku');
    expect(html).toContain('Kopírovat JSON snímku');
    expect(html).toContain('Načíst aktuální snímek');
  });
});
