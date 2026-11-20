import { describe, expect, it } from 'vitest';
import { extractJson, stripCodeFences, looksLikeMarkdown } from '../features/ingest/jsonExtract';

describe('stripCodeFences', () => {
  it('odstraní kompletní obal ```json', () => {
    expect(stripCodeFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it('nechá čistý JSON beze změny', () => {
    expect(stripCodeFences('{"a":1}')).toBe('{"a":1}');
  });

  it('vezme nejdelší blok, když je fence víc', () => {
    const text = 'Tady je JSON:\n```\n{"x":1}\n```\na tady delší:\n```json\n{"x":1,"y":[1,2,3]}\n```';
    expect(stripCodeFences(text)).toBe('{"x":1,"y":[1,2,3]}');
  });

  it('poradí si s neuzavřeným fence', () => {
    expect(stripCodeFences('```json\n{"a":1}')).toBe('{"a":1}');
  });
});

describe('extractJson', () => {
  it('načte JSON i s textem okolo', () => {
    const r = extractJson('Zde je výstup: {"slides":[]} Hotovo.');
    expect(r.ok).toBe(true);
    expect(r.parsed).toEqual({ slides: [] });
  });

  it('opraví typografické uvozovky a čárku navíc', () => {
    const r = extractJson('{“title”: "X", "items": [1,2,],}');
    expect(r.ok).toBe(true);
    expect((r.parsed as { title: string }).title).toBe('X');
    expect(r.repairs.length).toBeGreaterThan(0);
  });

  it('hlásí chybu pro prázdný vstup', () => {
    expect(extractJson('').ok).toBe(false);
  });
});

describe('looksLikeMarkdown', () => {
  it('rozpozná Markdown s nadpisy', () => {
    expect(looksLikeMarkdown('# Nadpis\n\n## Sekce\n- bod')).toBe(true);
  });
  it('JSON nepovažuje za Markdown', () => {
    expect(looksLikeMarkdown('{"a":1}')).toBe(false);
  });
});
