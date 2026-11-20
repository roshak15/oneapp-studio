import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeneratorModal } from '../features/ai/GeneratorModal';
import { NotificationContext } from '../shared/ui/notifications/useNotifications';
import { createNotificationStore } from '../shared/ui/notifications/store';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';
import type { DocumentSection, QuizQuestion } from '../core/types/document';
import type { Slide, SlideContent, SlideType } from '../core/types/presentation';
import { detectJsonKind, normalizeDeck, normalizeDocument, normalizeQuestions } from '../features/ingest/jsonSchema';
import { validateJson } from '../features/ingest/jsonValidate';
import {
  UNIVERSAL_NOTEBOOKLM_PROMPT,
  UNIVERSAL_NOTEBOOKLM_PROMPT_V2,
  buildBundlePrompt,
  buildCompactPrompt,
  buildDeckPrompt,
  buildDocumentPrompt,
  buildQuestionsPrompt,
} from '../features/ai/prompts';

const TOPIC = 'Základy počítačových sítí';
const SUBJECT = 'Informační technologie';
const KINDS = ['deck', 'document', 'questions', 'bundle'] as const;
const DETAILED = {
  deck: buildDeckPrompt,
  document: buildDocumentPrompt,
  questions: buildQuestionsPrompt,
  bundle: buildBundlePrompt,
};

const SLIDE_FIELDS = {
  theory: 'bullet_points',
  code_walkthrough: 'code',
  terminal_output: 'terminal',
  network_topology: 'mermaid_diagram',
  table: 'table',
  embed: 'embed',
  image: 'images',
  blocks: 'blocks',
} as const satisfies Record<SlideType, keyof SlideContent>;

interface PromptExample {
  schema: string;
  meta?: { topic: string; subject?: string };
  slides?: Pick<Slide, 'title' | 'type' | 'content'>[];
  document?: {
    title: string;
    subject?: string;
    sections: Pick<DocumentSection, 'title' | 'level' | 'content'>[];
    review_questions?: unknown[];
  };
  quiz_bank?: Omit<QuizQuestion, 'id'>[];
}

function readExample(prompt: string): PromptExample {
  const exampleLine = prompt.split('PŘÍKLAD TVARU:\n')[1]?.split('\n')[0];
  expect(exampleLine, 'Prompt musí obsahovat konkrétní platný příklad, ne prázdnou šablonu').toBeTruthy();
  return JSON.parse(exampleLine) as PromptExample;
}

const JSON_PROMPTS = [
  ...KINDS.map((kind) => ({ name: `compact ${kind}`, kind, text: buildCompactPrompt(TOPIC, SUBJECT, kind) })),
  ...KINDS.map((kind) => ({ name: `detailed ${kind}`, kind, text: DETAILED[kind](TOPIC, SUBJECT) })),
  { name: 'universal', kind: 'bundle', text: UNIVERSAL_NOTEBOOKLM_PROMPT },
];

afterEach(() => { vi.unstubAllGlobals(); });

describe('NotebookLM – platné a neprázdné příklady', () => {
  it.each(JSON_PROMPTS)('$name se načte jako očekávaný druh JSONu', ({ text, kind }) => {
    const example = readExample(text);
    expect(example.schema).toBe('spse-studio/v1');
    expect(detectJsonKind(example)).toBe(kind);
    const report = validateJson(example);
    expect(report.issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(report.ok).toBe(true);
    expect(JSON.stringify(example)).not.toContain('"id":');

    if (example.slides) {
      expect(Object.keys(example.slides[0]).sort()).toEqual(['content', 'title', 'type']);
      expect(example.slides[0].type).toBe('theory');
      expect(example.slides[0].content.bullet_points?.[0]).toMatch(/\S/);
      const deck = normalizeDeck(example);
      expect(deck.title).toBe(example.meta?.topic);
      expect(deck.slides).toHaveLength(example.slides.length);
      expect(deck.slides[0].id).toBeTruthy();
    }
    if (example.document) {
      expect(Object.keys(example.document.sections[0]).sort()).toEqual(['content', 'level', 'title']);
      expect(example.document.sections[0].content).toMatch(/\S/);
      const doc = normalizeDocument(example, Object.values(SAMPLE_DOCUMENTS)[0]);
      expect(doc.title).toBe(example.document.title);
      expect(doc.sections).toHaveLength(1);
      expect(doc.sections[0].id).toBeTruthy();
    }
    if (example.quiz_bank) {
      const quiz = normalizeQuestions(example);
      expect(quiz).toHaveLength(1);
      expect(quiz[0].correct_index).toBe(0);
      expect(quiz[0].options).toHaveLength(3);
    }
  });

  it('univerzální struktura dodává jen slides a document, nikdy nevyžaduje kvíz', () => {
    const example = readExample(UNIVERSAL_NOTEBOOKLM_PROMPT);
    expect(Object.keys(example).sort()).toEqual(['document', 'meta', 'schema', 'slides']);
    expect(example.document).not.toHaveProperty('review_questions');
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).toContain('Bez kvízu a kontrolních otázek.');
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).not.toContain('quiz_bank');
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).not.toContain('review_questions');
  });

  it('univerzální zadání má jediné místo ke změně: první řádek TÉMA', () => {
    const lines = UNIVERSAL_NOTEBOOKLM_PROMPT.split('\n');
    expect(lines[0]).toBe('TÉMA: [ZMĚŇ TÉMA]');
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT.match(/\[ZMĚŇ TÉMA\]/g)).toHaveLength(1);
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).not.toContain('PŘEDMĚT:');
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).toContain('názvy i obsah nahraď podle TÉMA');
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).not.toMatch(/https?:\/\//);
  });

  it('univerzální zadání zakazuje inline citace stránek u odrážek/kapitol', () => {
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).toMatch(/nevkládej citace ani odkazy na stránku\/zdroj/);
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT).toContain('locator patří jen do sources');
  });

  it.each(KINDS)('předmět i speciální znaky v tématu zachová u %s', (kind) => {
    const topic = 'Cesty "C:\\temp"\na česká síť';
    const subject = 'OS "A" / sítě';
    for (const prompt of [buildCompactPrompt(topic, subject, kind), DETAILED[kind](topic, subject)]) {
      const example = readExample(prompt);
      expect(prompt).toContain(`TÉMA: ${topic}`);
      expect(prompt).toContain(`PŘEDMĚT: ${subject}`);
      if (example.meta) expect(example.meta).toEqual({ topic, subject });
      if (example.document) {
        expect(example.document.title).toBe(topic);
        expect(example.document.subject).toBe(subject);
      }
    }
  });
});

describe('NotebookLM – média a struktura typovaného obsahu', () => {
  it.each(JSON_PROMPTS.filter(({ kind }) => kind === 'deck' || kind === 'bundle'))(
    '$name popisuje všech sedm typů snímků a odpovídající content',
    ({ text }) => {
      for (const [type, field] of Object.entries(SLIDE_FIELDS)) {
        expect(text).toContain(`${type}→${field}`);
      }
      expect(text).toContain('images:[{url,caption?}]');
      expect(text).toContain('template="default" nebo "op2"');
      expect(text).toContain('show_bullet_markers=boolean');
      expect(text).toContain('přepínač na snímku má přednost');
      expect(text).toContain('Titulní snímek je automatický z title/meta.topic');
      expect(text).toContain('neduplikuj jej v slides');
      expect(text).toContain('max. 4 krátké odrážky');
    },
  );

  it.each(JSON_PROMPTS.filter(({ kind }) => kind !== 'questions'))(
    '$name zachovává přesné klíče bloků i v krátké variantě',
    ({ text }) => {
      expect(text).toContain('bullet_points:string[]');
      expect(text).toContain('code:{language,snippet,highlight_lines?}');
      expect(text).toContain('terminal:{command,output}');
      expect(text).toContain('mermaid_diagram:string (Mermaid)');
      expect(text).toContain('table:{headers:string[],rows:string[][]}');
      expect(text).toContain('embed:{url,title?,height?}');
      expect(text).toContain('URL ze zdrojů, ne HTML');
    },
  );

  it.each(JSON_PROMPTS.filter(({ kind }) => kind === 'document' || kind === 'bundle'))(
    '$name umisťuje média výpisků vedle textového content a nevymýšlí images',
    ({ text, kind }) => {
      expect(text).toContain('code/terminal/mermaid_diagram/table/embed patří vedle content');
      expect(text).toContain('content:Markdown');
      expect(text).toContain('Žádné images; obrázek jako ![popis](URL) v content nebo embed ze zdroje');
      expect(text).toContain('krátká definice, vysvětlení a příklad');
      if (kind === 'document') expect(text).not.toContain('images:');
    },
  );

  it.each(JSON_PROMPTS)('$name používá skutečné zdroje bez vymyšlených URL', ({ text }) => {
    expect(text).toContain('Nevymýšlej fakta, zdroje, URL ani obrázky');
    expect(text).toContain('sources v kořeni i document: [{title,url?,locator?,kind?}]');
    expect(text).toContain('skutečné názvy podkladů a doložené URL/stránky, jinak vynech');
    expect(text).not.toMatch(/https?:\/\//);
    expect(readExample(text)).not.toHaveProperty('sources');
  });

  it.each(JSON_PROMPTS.filter(({ kind }) => kind === 'questions' || kind === 'bundle').filter(({ name }) => name !== 'universal'))(
    '$name nadále podporuje všech pět typů otázek',
    ({ text }) => {
      for (const type of ['multiple_choice', 'multiple_select', 'true_false', 'short_answer', 'open_ended']) {
        expect(text).toContain(type);
      }
      expect(text).toContain('correct_index (číslo od 0)');
      expect(text).toContain('correct_indices (pole čísel od 0)');
      expect(text).toContain('correct_answer jako text "true"/"false"');
    },
  );

  it('podrobné příklady bloků jsou platný JSON a fungují pro snímky i výpisky', () => {
    const detailed = buildBundlePrompt(TOPIC, SUBJECT);
    const rawBlocks = detailed.match(/Příklady bloků: (\{.*\})\./)?.[1];
    expect(rawBlocks).toBeTruthy();
    const blocks = JSON.parse(rawBlocks!) as Pick<SlideContent, 'code' | 'terminal' | 'mermaid_diagram' | 'table'>;
    expect(Object.keys(blocks).sort()).toEqual(['code', 'mermaid_diagram', 'table', 'terminal']);
    const slides = Object.entries(blocks).map(([key, value]) => ({
      title: key,
      type: Object.entries(SLIDE_FIELDS).find(([, field]) => field === key)?.[0],
      content: { [key]: value },
    }));
    expect(normalizeDeck({ slides }).slides.map((slide) => slide.type)).toEqual([
      'code_walkthrough', 'terminal_output', 'network_topology', 'table',
    ]);
    const doc = normalizeDocument({
      document: { title: TOPIC, sections: [{ title: 'Příklad', level: 1, content: 'Vysvětlení', ...blocks }] },
    }, Object.values(SAMPLE_DOCUMENTS)[0]);
    expect(doc.sections[0].code?.snippet).toBe('print(1)');
    expect(doc.sections[0].terminal?.output).toBe('1');
    expect(doc.sections[0].mermaid_diagram).toContain('A-->B');
    expect(doc.sections[0].table?.rows).toEqual([['1', '1']]);
  });
});

describe('NotebookLM – vlastní regresní rozpočet délky, nikoli limit služby', () => {
  it('univerzální zadání zůstává do 2 000 znaků', () => {
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT.length).toBeLessThanOrEqual(2000);
    expect(UNIVERSAL_NOTEBOOKLM_PROMPT_V2.length).toBeLessThanOrEqual(2000);
  });

  it.each(KINDS)('krátký %s je kratší než podrobný a nepřekročí projektový rozpočet', (kind) => {
    const compact = buildCompactPrompt(TOPIC, SUBJECT, kind);
    const detailed = DETAILED[kind](TOPIC, SUBJECT);
    // Balíček navíc obsahuje pravidla pro testy a kontrolní otázky.
    expect(compact.length).toBeLessThanOrEqual(kind === 'bundle' ? 3000 : 2000);
    expect(compact.length).toBeLessThan(detailed.length);
    expect(detailed.startsWith(compact)).toBe(true);
  });
});

describe('Generátor – univerzální zadání je ihned dostupné', () => {
  it('otevře krátké zadání s tlačítky kopírování pro variantu I i II, počtem znaků a volbou nastavení', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const notifications = createNotificationStore();
    const html = renderToStaticMarkup(createElement(
      NotificationContext.Provider,
      { value: notifications },
      createElement(GeneratorModal, { isOpen: true, onClose: vi.fn(), onLoadJson: vi.fn() }),
    ));
    expect(html).toContain('Jen krátké zadání');
    expect(html).toContain('Vlastní nastavení');
    expect(html).toContain('Změň pouze řádek');
    expect(html).toContain('TÉMA: [ZMĚŇ TÉMA]');
    expect(html).toContain('Kopírovat krátké zadání');
    expect(html.match(/data-testid="button-copy-prompt"/g)).toHaveLength(1);
    expect(html).toContain('Kopírovat krátké zadání II');
    expect(html.match(/data-testid="button-copy-prompt-v2"/g)).toHaveLength(1);
    expect(html).toContain('Univerzální krátké zadání pro NotebookLM');
    expect(html).toContain(`${UNIVERSAL_NOTEBOOKLM_PROMPT_V2.length.toLocaleString('cs-CZ')} znaků`);
    expect(html).not.toContain('limit NotebookLM');
    expect(html).not.toContain('Vygenerovat přímo');
    expect(html).not.toContain('Co má model vrátit');
    expect(fetchMock).not.toHaveBeenCalled();
    notifications.dispose();
  });
});
