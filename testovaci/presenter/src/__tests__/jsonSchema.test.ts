import { describe, expect, it } from 'vitest';
import { detectJsonKind, normalizeDeck, normalizeQuestions, normalizeDocument } from '../features/ingest/jsonSchema';
import { SAMPLE_DECKS } from '../services/storage/sampleDecks';
import { SAMPLE_DOCUMENTS } from '../services/storage/sampleDocuments';

const sampleDeck = Object.values(SAMPLE_DECKS)[0];
const sampleDoc = Object.values(SAMPLE_DOCUMENTS)[0];

describe('detectJsonKind', () => {
  it('prezentace podle slides', () => {
    expect(detectJsonKind({ slides: [] })).toBe('deck');
    expect(detectJsonKind({ presentation: { slides: [] } })).toBe('deck');
  });
  it('výpisky podle sections', () => {
    expect(detectJsonKind({ sections: [] })).toBe('document');
  });
  it('otázky – holé pole i obálky', () => {
    expect(detectJsonKind([{ question: 'Q', options: [] }])).toBe('questions');
    expect(detectJsonKind({ quiz_bank: [] })).toBe('questions');
    expect(detectJsonKind({ test: { questions: [] } })).toBe('questions');
  });
  it('balíček = dva druhy obsahu vedle sebe', () => {
    expect(detectJsonKind({ slides: [], sections: [] })).toBe('bundle');
    expect(detectJsonKind({ sections: [], quiz_bank: [] })).toBe('bundle');
  });
  it('otázky uvnitř výpisků z nich nedělají balíček', () => {
    expect(detectJsonKind({ sections: [], review_questions: [] })).toBe('document');
  });
  it('nesmysl → unknown', () => {
    expect(detectJsonKind(null)).toBe('unknown');
    expect(detectJsonKind('text')).toBe('unknown');
    expect(detectJsonKind({ foo: 1 })).toBe('unknown');
  });
});

describe('normalizeDeck', () => {
  it('ukázková prezentace projde normalizací beze ztráty snímků', () => {
    const out = normalizeDeck(JSON.parse(JSON.stringify(sampleDeck)), sampleDeck);
    expect(out.slides.length).toBe(sampleDeck.slides.length);
    expect(out.title).toBe(sampleDeck.title);
    out.slides.forEach((s) => {
      expect(typeof s.id).toBe('string');
      expect(s.id.length).toBeGreaterThan(0);
    });
  });

  it('přijme obálku presentation a odvodí typ snímku', () => {
    const out = normalizeDeck({
      presentation: {
        title: 'T',
        slides: [
          { title: 'Kód', code_block: { language: 'bash', code: 'ls' } },
          { title: 'Síť', mermaid_diagram: 'graph TD; A-->B' },
          { title: 'Teorie', bullet_points: ['a', 'b'] },
        ],
      },
    });
    expect(out.slides.map((s) => s.type)).toEqual(['code_walkthrough', 'network_topology', 'theory']);
    expect(out.slides[1].content.mermaid_diagram).toContain('graph TD');
  });

  it('id snímků jsou unikátní', () => {
    const out = normalizeDeck({ slides: [{ title: 'a' }, { title: 'b' }, { title: 'c' }] });
    expect(new Set(out.slides.map((s) => s.id)).size).toBe(3);
  });
});

describe('normalizeQuestions', () => {
  it('doplní typ a body podle tvaru otázky', () => {
    const qs = normalizeQuestions([
      { question: 'Co je DNS?', options: ['a', 'b', 'c'], correct_index: 1 },
      { question: 'Vysvětli NAT.' },
    ]);
    expect(qs).toHaveLength(2);
    expect(qs[0].type).toBe('multiple_choice');
    expect(qs[0].points).toBeGreaterThan(0);
    expect(qs[1].type).not.toBe('multiple_choice');
  });

  it('vyhrabe otázky z různých obálek', () => {
    expect(normalizeQuestions({ quiz_bank: [{ question: 'Q' }] })).toHaveLength(1);
    expect(normalizeQuestions({ test: { questions: [{ question: 'Q' }] } })).toHaveLength(1);
  });
});

describe('normalizeDocument', () => {
  it('ukázkové výpisky projdou normalizací', () => {
    const out = normalizeDocument(JSON.parse(JSON.stringify(sampleDoc)), sampleDoc);
    expect(out.sections.length).toBe(sampleDoc.sections.length);
    expect(out.title).toBe(sampleDoc.title);
  });
});
