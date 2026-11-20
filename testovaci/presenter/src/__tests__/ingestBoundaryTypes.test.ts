import { describe, expect, it, vi } from 'vitest';
import { ingestRaw, type LoadJson } from '../features/ingest/ingest';
import { markdownToBundle } from '../features/ingest/markdownImport';

describe('typové hranice importu', () => {
  it('nevolá loader pro prázdný a neplatný JSON', () => {
    const loader = vi.fn<LoadJson>(() => ({ ok: true }));
    expect(ingestRaw(' ', loader)).toEqual({ ok: false, msg: 'Vstup je prázdný.' });
    expect(ingestRaw('{"broken": @}', loader).ok).toBe(false);
    expect(loader).not.toHaveBeenCalled();
  });

  it('na JSON hranici předává unknown a zachovává opravy i původní hlášení', () => {
    const loader = vi.fn<LoadJson>(() => ({ ok: true, info: 'Načteno.' }));
    const out = ingestRaw('```json\n{"questions":[]}\n```', loader, 'z ukázky', { skipHistory: true });
    expect(loader).toHaveBeenCalledWith({ questions: [] });
    expect(out).toMatchObject({ ok: true, kind: 'json', msg: 'JSON z ukázky načten.' });
    expect(out.detail).toContain('Načteno.');
    expect(ingestRaw('{"slides":[]}', () => ({ ok: false, error: 'Odmítnuto.' })))
      .toEqual({ ok: false, kind: 'json', msg: 'Odmítnuto.' });
  });

  it.each([new Error('Selhání'), { message: 'Selhání' }, null, 'Selhání', { message: 42 }])(
    'Markdown bezpečně přečte neznámou výjimku %j', (error: unknown) => {
      const out = ingestRaw('# Téma\n\n## Kapitola\n\nText.', () => { throw error; }, undefined, { skipHistory: true });
      expect(out).toMatchObject({ ok: false, kind: 'markdown', msg: 'Markdown se nepodařilo zpracovat.' });
      expect(out.detail).toBe(error instanceof Error || (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string')
        ? 'Selhání' : undefined);
    }
  );

  it('JSON chyby loaderu dál propaguje, nezavádí jinou obsluhu výjimek', () => {
    expect(() => ingestRaw('{"slides":[]}', () => { throw new Error('Loader'); })).toThrow('Loader');
  });

  it('Markdown stále přidává zdroje do kořene balíčku', () => {
    const out = markdownToBundle('# Téma\n\n## Kapitola\n\nText.\n\n## Zdroje\n\n- Skripta\n- https://example.test');
    expect(out.bundle.sources).toEqual([{ title: 'Skripta' }, { title: 'https://example.test', url: 'https://example.test' }]);
    expect(out.stats.sources).toBe(2);
  });
});
