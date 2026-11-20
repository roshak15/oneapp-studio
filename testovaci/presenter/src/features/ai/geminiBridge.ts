/**
 * Přímé propojení na Gemini API (Google AI Studio).
 *
 * Proč Gemini a ne NotebookLM: NotebookLM v konzumní verzi (zdarma i Pro)
 * žádné veřejné API nemá — programově se dá ovládat jen edice Enterprise
 * přes Google Cloud. Gemini API naopak umí „structured output“: pošleme mu
 * náš prompt i JSON schéma a on vrátí JSON, který schématu odpovídá.
 * Díky tomu se nemusí nic kopírovat a tvar JSONu je zaručený.
 *
 * Klíč se ukládá jen do localStorage tohoto prohlížeče a posílá se výhradně
 * na generativelanguage.googleapis.com.
 */

import { JsonKind } from '../ingest/jsonSchema';
import { STORAGE_KEYS } from '../../services/storage/storage';
import { isUnknownArray, objectValue, optionalString, stringValue } from '../ingest/jsonGuards';
import { useSettingsStore } from '../../core/store/useSettingsStore';

const SETTINGS_KEY = STORAGE_KEYS.gemini;
const GENERATE_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiSettings {
  apiKey: string;
  model: string;
}

export const GEMINI_MODELS: { id: string; label: string; hint: string }[] = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', hint: 'Nejnovější výkonný Flash model.' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', hint: 'Špičkový model pro komplexní uvažování.' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', hint: 'Rychlý stabilní model.' },
  { id: 'gemini-2.0-flash-lite', label: 'Gemini 2.0 Flash Lite', hint: 'Ultrarychlý úsporný model.' },
];

export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0].id;

export function loadGeminiSettings(): GeminiSettings {
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    const gemini = storeState.settings.ai.providers.gemini;
    return {
      apiKey: typeof gemini.apiKey === 'string' ? gemini.apiKey : '',
      model: typeof gemini.model === 'string' && gemini.model ? gemini.model : DEFAULT_GEMINI_MODEL,
    };
  }

  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const data: unknown = JSON.parse(raw);
      const parsed = objectValue(data);
      return {
        apiKey: typeof parsed?.apiKey === 'string' && parsed.apiKey ? parsed.apiKey : '',
        model: typeof parsed?.model === 'string' && parsed.model ? parsed.model : DEFAULT_GEMINI_MODEL,
      };
    }
  } catch {
    /* ignore */
  }
  return { apiKey: '', model: DEFAULT_GEMINI_MODEL };
}

export function saveGeminiSettings(s: GeminiSettings) {
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    void storeState.updateAiProviderConfig('gemini', {
      apiKey: s.apiKey,
      model: s.model || DEFAULT_GEMINI_MODEL,
    });
    return;
  }

  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function clearGeminiSettings() {
  const storeState = useSettingsStore.getState();
  if (storeState.isHydrated) {
    void storeState.clearAiKey('gemini');
  }
  try {
    window.localStorage.removeItem(SETTINGS_KEY);
  } catch {
    /* ignore */
  }
}

export interface GeminiResult {
  ok: boolean;
  /** Vygenerovaný text — u JSON druhů je to čistý JSON. */
  text?: string;
  error?: string;
  /** Který model odpověděl (může se lišit při záložním volání). */
  model?: string;
  /** @internal HTTP status kód pro fallback logiku */
  _status?: number;
  /** @internal Raw response text pro fallback logiku */
  _raw?: string;
}

/**
 * Zavolá Gemini s naším promptem. U JSON druhů přidá schéma, takže odpověď
 * je strukturovaná; u Markdownu nechá volný text.
 *
 * Volá přímo `v1beta/models/{model}:generateContent`. Modely se zkouší
 * postupně od nejnovějšího (2.5 Flash → 2.5 Pro → 2.0 Flash → 2.0 Flash Lite).
 * Přeskočí se při: 404 (model nenalezen), 429 (quota), 503 (přetížení).
 */
export async function generateWithGemini(opts: {
  apiKey: string;
  model?: string;
  prompt: string;
  kind?: JsonKind | 'markdown';
  schemaOverride?: unknown;
  systemInstruction?: string;
  inlineData?: { data: string; mimeType: string };
  signal?: AbortSignal;
}): Promise<GeminiResult> {
  const apiKey = opts.apiKey.trim();
  if (!apiKey) return { ok: false, error: 'Chybí API klíč pro Gemini.' };
  if (!opts.prompt.trim()) return { ok: false, error: 'Prompt je prázdný.' };

  const modelName = opts.model || DEFAULT_GEMINI_MODEL;
  const schema = opts.schemaOverride !== undefined
    ? opts.schemaOverride
    : (opts.kind && opts.kind !== 'markdown' ? RESPONSE_SCHEMAS[opts.kind] : null);

  const allModels = GEMINI_MODELS.map(m => m.id);
  const modelsToTry = [modelName, ...allModels.filter(m => m !== modelName)];

  let lastErrText = '';
  let lastStatus = 0;

  for (const m of modelsToTry) {
    try {
      const result = await callGenerateContent({
        apiKey,
        model: m,
        prompt: opts.prompt,
        schema,
        systemInstruction: opts.systemInstruction,
        inlineData: opts.inlineData,
        signal: opts.signal,
      });
      if (result.ok) return result;

      // Strukturovaná chyba z callGenerateContent
      const status = result._status ?? 0;
      const errText = result._raw ?? result.error ?? '';

      lastStatus = status || lastStatus;
      lastErrText = errText || lastErrText;

      if (status === 404 || status === 400) {
        // Model neexistuje nebo bad request — zkus další
        console.warn(`Model ${m} not found (${status}), trying next...`);
        continue;
      }
      if (status === 429 || status === 503 || errText.includes('Quota')) {
        console.warn(`Model ${m} quota/overload (${status}), trying next...`);
        continue;
      }

      // Jiná chyba (401, 403, 500 …) — okamžitě vrátit
      return { ok: false, error: result.error };
    } catch (err: unknown) {
      if (objectValue(err).name === 'AbortError') return { ok: false, error: 'Generování bylo zrušeno.' };
      lastErrText = String(err);
    }
  }

  return {
    ok: false,
    error: lastStatus ? describeHttpError(lastStatus, lastErrText) : 'Chyba připojení',
  };
}


/** Volá standardní Gemini generateContent endpoint. Vrací _status a _raw pro fallback logiku. */
async function callGenerateContent(o: {
  apiKey: string;
  model: string;
  prompt: string;
  schema: unknown;
  systemInstruction?: string;
  inlineData?: { data: string; mimeType: string };
  signal?: AbortSignal;
}): Promise<GeminiResult> {
  try {
    const generationConfig: Record<string, unknown> = {};
    if (o.schema) {
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseSchema = o.schema;
    }

    const parts: Array<Record<string, unknown>> = [];
    if (o.inlineData) {
      parts.push({
        inlineData: {
          mimeType: o.inlineData.mimeType,
          data: o.inlineData.data,
        },
      });
    }
    parts.push({ text: o.prompt });

    const requestBody: Record<string, unknown> = {
      contents: [{ role: 'user', parts }],
      ...(Object.keys(generationConfig).length ? { generationConfig } : {}),
    };

    if (o.systemInstruction) {
      requestBody.systemInstruction = {
        parts: [{ text: o.systemInstruction }],
      };
    }

    const res = await fetch(`${GENERATE_ENDPOINT}/${encodeURIComponent(o.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.apiKey },
      body: JSON.stringify(requestBody),
      signal: o.signal,
    });
    if (!res.ok) {
      const t = await res.text();
      return { ok: false, error: describeHttpError(res.status, t), _status: res.status, _raw: t };
    }
    const data: unknown = await res.json();
    const candidates = objectValue(data).candidates;
    const first = isUnknownArray(candidates) ? objectValue(candidates[0]) : {};
    const candidateParts = objectValue(first.content).parts;
    const text = isUnknownArray(candidateParts)
      ? candidateParts.map((part) => stringValue(objectValue(part).text)).join('').trim()
      : '';
    if (text) return { ok: true, text, model: o.model };
    return { ok: false, error: 'Gemini vrátil prázdnou odpověď.', _status: 200 };
  } catch (err: unknown) {
    // AbortError musí propadnout ven — zachytí ho generateWithGemini
    if (objectValue(err).name === 'AbortError') throw err;
    return { ok: false, error: optionalString(objectValue(err).message) || 'Volání Gemini selhalo.' };
  }
}


function describeHttpError(status: number, raw: string): string {
  let detail: string;
  try {
    const parsed: unknown = JSON.parse(raw);
    detail = String(objectValue(objectValue(parsed).error).message || '');
  } catch {
    detail = raw.slice(0, 200);
  }
  if (status === 401 || status === 403)
    return `API klíč Gemini nebyl přijat (${status}). Zkontroluj, že je zkopírovaný celý a že má povolené Generative Language API. ${detail}`;
  if (status === 429)
    return `Vyčerpaný limit Gemini (429). Zkus to za chvíli, nebo přepni na Flash model. ${detail}`;
  if (status === 404)
    return `Model nebyl nalezen (404) — vyber v nastavení jiný. ${detail}`;
  return `Gemini vrátil chybu ${status}. ${detail}`;
}

/* ------------------------------------------------------------------ *
 * JSON schémata — díky nim je odpověď zaručeně ve tvaru, který Studio
 * umí načíst. Odpovídají typům v src/types.
 * ------------------------------------------------------------------ */

const str = { type: 'string' } as const;
const strArray = { type: 'array', items: { type: 'string' } } as const;

const SLIDE_SCHEMA = {
  type: 'object',
  properties: {
    id: str,
    title: str,
    type: {
      type: 'string',
      enum: ['theory', 'code_walkthrough', 'terminal_output', 'network_topology', 'table', 'embed', 'image'],
    },
    content: {
      type: 'object',
      properties: {
        bullet_points: strArray,
        code: {
          type: 'object',
          properties: {
            language: str,
            snippet: str,
            highlight_lines: { type: 'array', items: { type: 'integer' } },
          },
          required: ['language', 'snippet'],
        },
        mermaid_diagram: str,
        terminal: {
          type: 'object',
          properties: { command: str, output: str },
          required: ['command', 'output'],
        },
        table: {
          type: 'object',
          properties: {
            headers: strArray,
            rows: { type: 'array', items: strArray },
          },
          required: ['headers', 'rows'],
        },
        embed: {
          type: 'object',
          properties: { url: str, title: str, height: { type: 'integer' } },
          required: ['url'],
        },
        images: {
          type: 'array',
          items: {
            type: 'object',
            properties: { url: str, caption: str },
            required: ['url'],
          },
        },
      },
    },
    teacher_notes: str,
  },
  required: ['title', 'type', 'content'],
} as const;

const SECTION_SCHEMA = {
  type: 'object',
  properties: {
    id: str,
    title: str,
    level: { type: 'integer' },
    content: str,
    bullet_points: strArray,
    callout: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['info', 'warning', 'tip', 'exam', 'success'] },
        title: str,
        content: str,
      },
      required: ['type', 'title', 'content'],
    },
    code: {
      type: 'object',
      properties: { language: str, snippet: str },
      required: ['language', 'snippet'],
    },
    terminal: {
      type: 'object',
      properties: { command: str, output: str },
      required: ['command', 'output'],
    },
    mermaid_diagram: str,
    table: {
      type: 'object',
      properties: { headers: strArray, rows: { type: 'array', items: strArray } },
      required: ['headers', 'rows'],
    },
  },
  required: ['title', 'level', 'content'],
} as const;

const QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    id: str,
    text: str,
    type: {
      type: 'string',
      enum: ['multiple_choice', 'multiple_select', 'true_false', 'short_answer', 'open_ended'],
    },
    options: strArray,
    correct_index: { type: 'integer' },
    correct_indices: { type: 'array', items: { type: 'integer' } },
    correct_answer: str,
    points: { type: 'integer' },
    feedback: str,
  },
  required: ['text', 'type', 'points'],
} as const;

const SOURCE_SCHEMA = {
  type: 'object',
  properties: {
    title: str,
    url: str,
    locator: str,
    kind: { type: 'string' },
  },
  required: ['title'],
} as const;

const DECK_SCHEMA = {
  type: 'object',
  properties: {
    title: str,
    subject: str,
    author: str,
    slides: { type: 'array', items: SLIDE_SCHEMA },
  },
  required: ['title', 'subject', 'slides'],
} as const;

const DOCUMENT_SCHEMA = {
  type: 'object',
  properties: {
    title: str,
    subtitle: str,
    subject: str,
    author: str,
    school: str,
    targetClass: str,
    date: str,
    tags: strArray,
    summary: str,
    learning_objectives: strArray,
    sections: { type: 'array', items: SECTION_SCHEMA },
    review_questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: str,
          question: str,
          answer: str,
          difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
          category: str,
        },
        required: ['question', 'difficulty'],
      },
    },
    quiz_bank: { type: 'array', items: QUESTION_SCHEMA },
    sources: { type: 'array', items: SOURCE_SCHEMA },
  },
  required: ['title', 'subject', 'summary', 'learning_objectives', 'sections'],
} as const;

const BUNDLE_SCHEMA = {
  type: 'object',
  properties: {
    schema: str,
    deck: DECK_SCHEMA,
    document: DOCUMENT_SCHEMA,
    quiz_bank: { type: 'array', items: QUESTION_SCHEMA },
    sources: { type: 'array', items: SOURCE_SCHEMA },
  },
  required: ['deck', 'document'],
} as const;

const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    title: str,
    subject: str,
    quiz_bank: { type: 'array', items: QUESTION_SCHEMA },
  },
  required: ['quiz_bank'],
} as const;

export const RESPONSE_SCHEMAS: Record<JsonKind, unknown> = {
  deck: DECK_SCHEMA,
  document: DOCUMENT_SCHEMA,
  questions: QUESTIONS_SCHEMA,
  bundle: BUNDLE_SCHEMA,
  unknown: BUNDLE_SCHEMA,
};
