import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GEMINI_MODEL, generateWithGemini, loadGeminiSettings } from '../features/ai/geminiBridge';

beforeEach(() => {
  vi.stubEnv('VITE_GEMINI_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const opts = { apiKey: ' key ', prompt: 'Téma', kind: 'deck' } as const;
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Platná generateContent odpověď s jedním textem */
const okResponse = (text: string) => jsonResponse({
  candidates: [{ content: { parts: [{ text }] } }],
});

describe('typové hranice Gemini', () => {
  it.each([null, [], 42, 'text', { apiKey: false, model: [] }])(
    'poškozené uložené nastavení %j vrací bezpečné výchozí hodnoty', (input: unknown) => {
      vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(input) } });
      expect(loadGeminiSettings()).toEqual({ apiKey: '', model: DEFAULT_GEMINI_MODEL });
    }
  );

  it('platné nastavení a prázdný model zachovávají původní pravidla', () => {
    const getItem = vi.fn().mockReturnValue(JSON.stringify({ apiKey: ' key ', model: 'custom-model' }));
    vi.stubGlobal('window', { localStorage: { getItem } });
    expect(loadGeminiSettings()).toEqual({ apiKey: ' key ', model: 'custom-model' });
    getItem.mockReturnValue(JSON.stringify({ apiKey: 'key', model: '' }));
    expect(loadGeminiSettings()).toEqual({ apiKey: 'key', model: DEFAULT_GEMINI_MODEL });
  });

  it('úspěšná candidates odpověď vrátí text a správný model', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(okResponse('{"slides": []}'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await generateWithGemini(opts)).toEqual({ ok: true, text: '{"slides": []}', model: DEFAULT_GEMINI_MODEL });
    // Volá přímo generateContent endpoint
    expect(fetchMock).toHaveBeenCalledWith(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent`,
      expect.objectContaining({
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': 'key' },
      })
    );
    const body: unknown = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'Téma' }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'object' } },
    });
  });

  it('čte více parts, neznámé typy ignoruje a spojuje text', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({
      candidates: [
        { content: { parts: [{ text: ' A' }, { text: 'B ' }] } },
        { content: { parts: [{ text: 'Nečíst' }] } },
      ],
    })));
    expect(await generateWithGemini({ ...opts, kind: 'markdown', model: 'custom' }))
      .toEqual({ ok: true, text: 'AB', model: 'custom' });
  });

  it.each([null, 4, [], {}, { candidates: [] }, { candidates: [null] }, { candidates: [{ content: { parts: {} } }] }])(
    'poškozená candidates odpověď %j vrátí prázdnou odpověď', async (body: unknown) => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(body));
      vi.stubGlobal('fetch', fetchMock);
      expect(await generateWithGemini(opts)).toEqual({ ok: false, error: 'Gemini vrátil prázdnou odpověď.' });
      // 200 s prázdnou odpovědí nepokračuje na další model
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  );

  it('při 404 přeskočí na další model a použije správný endpoint', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'Nenalezeno' } }, 404))
      .mockResolvedValueOnce(okResponse('{"slides":[]}'));
    vi.stubGlobal('fetch', fetchMock);
    const result = await generateWithGemini({ ...opts, model: 'model/version' });
    expect(result.ok).toBe(true);
    expect(result.text).toBe('{"slides":[]}');
    // První volání bylo na zadaný model
    expect(fetchMock.mock.calls[0][0])
      .toBe('https://generativelanguage.googleapis.com/v1beta/models/model%2Fversion:generateContent');
    // Druhé volání bylo na první fallback model
    expect(String(fetchMock.mock.calls[1][0])).toContain('generativelanguage.googleapis.com');
    const body: unknown = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'Téma' }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'object' } },
    });
  });

  it.each([null, { candidates: false }, { candidates: [null] }, { candidates: [{ content: { parts: {} } }] }])(
    'poškozená odpověď %j po 400 vrátí prázdnou odpověď dalšího modelu', async (body: unknown) => {
      const fetchMock = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ error: { message: 'Původní chyba' } }, 400))
        .mockResolvedValueOnce(jsonResponse(body));
      vi.stubGlobal('fetch', fetchMock);
      const result = await generateWithGemini(opts);
      // 400 → přeskočí, druhý model vrátí prázdnou odpověď
      expect(result).toEqual({ ok: false, error: 'Gemini vrátil prázdnou odpověď.' });
    }
  );

  it('bez klíče nevolá síť a rozpozná i objektovou chybu přerušení', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue({ name: 'AbortError' });
    vi.stubGlobal('fetch', fetchMock);
    expect(await generateWithGemini({ ...opts, apiKey: ' ' }))
      .toEqual({ ok: false, error: 'Chybí API klíč pro Gemini.' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await generateWithGemini(opts)).toEqual({ ok: false, error: 'Generování bylo zrušeno.' });
  });

  it('HTTP 429 přeskočí na další model', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: null }, 429))
      .mockResolvedValue(okResponse('{"slides":[]}'));
    vi.stubGlobal('fetch', fetchMock);
    const out = await generateWithGemini(opts);
    expect(out.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('HTTP 429 na všech modelech vrátí chybu posledního', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(() => Promise.resolve(jsonResponse({ error: null }, 429))));
    const out = await generateWithGemini(opts);
    expect(out.ok).toBe(false);
    expect(out.error).toBe('Vyčerpaný limit Gemini (429). Zkus to za chvíli, nebo přepni na Flash model. ');
  });
});
