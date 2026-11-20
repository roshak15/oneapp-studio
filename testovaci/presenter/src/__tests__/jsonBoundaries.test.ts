import { describe, expect, it } from 'vitest';
import type { StudyDocument } from '../core/types/document';
import type { LectureDeck } from '../core/types/presentation';
import {
  detectJsonKind, normalizeDeck, normalizeDocument, normalizeQuestions,
  normalizeReviewQuestions, normalizeSources, reviewToQuiz,
} from '../features/ingest/jsonSchema';
import { validateJson } from '../features/ingest/jsonValidate';

const fallbackDeck: LectureDeck = { title: 'Původní', subject: 'PS', author: 'Autor', slides: [] };
const fallbackDoc: StudyDocument = {
  id: 'original', title: 'Původní', subtitle: 'Podnadpis', subject: 'PS', author: 'Autor',
  school: 'Škola', targetClass: '4.A', date: '1. 9. 2026', tags: ['síť'], summary: 'Shrnutí',
  learning_objectives: ['Cíl'], sections: [{ id: 's', title: 'Stará kapitola', level: 1, content: 'Text' }],
  review_questions: [{ id: 'r', question: 'Proč?', difficulty: 'medium' }],
  quiz_bank: [{ id: 'q', text: 'Co?', type: 'open_ended', points: 1 }],
  sources: [{ title: 'Původní zdroj' }], maturitaTopic: 3,
};

describe('hranice JSON: detekce a priorita obálek', () => {
  it.each([null, undefined, false, 4, '', 'text', [], [null], [4], {}])(
    'neznámý kořen %j zůstává nerozpoznaný', (input: unknown) => {
      expect(detectJsonKind(input)).toBe('unknown');
    }
  );

  it('nemění dosavadní tolerantní detekci ani nesjednocuje rozdílné aliasy', () => {
    expect(detectJsonKind({ deck: true })).toBe('deck');
    expect(detectJsonKind({ notes: 'poznámky' })).toBe('document');
    expect(detectJsonKind({ test: { quiz_bank: [] } })).toBe('unknown');
    expect(detectJsonKind([{}])).toBe('questions');
    expect(detectJsonKind([[]])).toBe('questions');
    expect(detectJsonKind([{ slides: [] }])).toBe('unknown');
    expect(detectJsonKind([{ title: 'A', key_points: [] }])).toBe('deck');
    expect(detectJsonKind({ slides: [], document: {}, quiz_bank: [] })).toBe('bundle');
    expect(detectJsonKind({ document: { review_questions: [] } })).toBe('document');
  });
});

describe('hranice JSON: prezentace', () => {
  it.each(['presentation', 'deck'])('zachovává obálku %s a metadata', (wrapper) => {
    const out = normalizeDeck({
      [wrapper]: { meta: { topic: 'Téma', subject: 'NET', author: 'AI' }, slides: [{ key_points: ['A'] }] },
    }, fallbackDeck);
    expect(out).toEqual({
      title: 'Téma', subject: 'Pocitacove Site', author: 'AI',
      slides: [{
        id: 'slide-1', title: 'Snímek 1', type: 'theory', teacher_notes: '',
        content: { bullet_points: ['A'], code: undefined, mermaid_diagram: undefined,
          terminal: undefined, table: undefined, embed: undefined, images: undefined },
      }],
    });
  });

  it.each([
    ['OS', 'Operacni Systemy'], ['PS', 'Pocitacove Site'], ['NET', 'Pocitacove Site'],
    ['', ''], [0, '0'], ['Vlastní', 'Vlastní'],
  ])('ponechává mapování předmětu %j', (input, expected) => {
    expect(normalizeDeck({ subject: input }).subject).toBe(expected);
  });

  it('zachovává prioritu obálek i pravdivost prázdných polí', () => {
    const out = normalizeDeck({
      presentation: { slides: [{ key_points: [], bullet_points: ['B'], content: { bullet_points: ['C'] } }] },
      deck: { title: 'Ignorovat', slides: [{ title: 'Ignorovat' }] },
    }, fallbackDeck);
    expect(out.title).toBe('Původní');
    expect(out.slides[0].content.bullet_points).toEqual([]);
    expect(normalizeDeck({ slides: [] }, fallbackDeck).slides).toEqual([]);
  });

  it('odvozuje typ ve stejném pořadí a skládá jednotlivá pole kódu', () => {
    const out = normalizeDeck([
      { slide_number: 7, title: 'Kód', code_block: { language: '', snippet: 'nový', code: 'nepoužitý' },
        content: { code: { language: 'bash', snippet: 'původní', highlight_lines: '2' } }, notes: 'Poznámka' },
      { type: 'code_demo', terminal: { command: 'ls', output: 'ok' } },
      { code_block: { language: 'bash', code: 'ls' } },
      { type: 'terminal_output' },
      { type: 'topology_diagram', mermaid_diagram: '```mermaid\ngraph TD; A-->B\n```' },
      { type: 'table' }, { type: 'embed' }, { type: 'image' }, { type: 'network_topology' },
    ]);
    expect(out.slides.map((s) => s.type)).toEqual([
      'code_walkthrough', 'code_walkthrough', 'code_walkthrough', 'terminal_output',
      'network_topology', 'table', 'embed', 'image', 'theory',
    ]);
    expect(out.slides[0]).toMatchObject({
      id: 'slide-7', teacher_notes: 'Poznámka',
      content: { code: { language: 'bash', snippet: 'nový', highlight_lines: '2' } },
    });
    expect(out.slides[2].content.code).toEqual({ language: 'bash', snippet: '', highlight_lines: '' });
    expect(out.slides[4].content.mermaid_diagram).toBe('```mermaid\ngraph TD; A-->B\n```');
  });

  it('platná média se předají beze změny a zachovají i dodatečná pole', () => {
    const terminal = { command: 'ls', output: 'soubor', custom: true };
    const table = { headers: ['A'], rows: [['B']] };
    const embed = { url: 'https://example.test', title: 'Ukázka', height: '300px' };
    const images = [{ url: 'https://example.test/a.png', caption: 'Popis' }];
    const out = normalizeDeck({ slides: [{ terminal, table, embed, images }] });
    expect(out.slides[0].content.terminal).toBe(terminal);
    expect(out.slides[0].content.table).toBe(table);
    expect(out.slides[0].content.embed).toBe(embed);
    expect(out.slides[0].content.images).toBe(images);
  });

  it('primitivní a poškozené hodnoty nevydává za text ani strukturované médium', () => {
    expect(normalizeDeck(null, fallbackDeck)).toEqual({ ...fallbackDeck, subject: 'Pocitacove Site' });
    const out = normalizeDeck({ title: {}, slides: [
      null, false, { id: {}, title: [], key_points: [1, null], teacher_notes: 3, content: {
        code: { language: {}, snippet: [] }, terminal: false, table: { headers: [], rows: [null] },
        images: [null], embed: { url: false },
      } },
    ] }, fallbackDeck);
    expect(out.title).toBe(fallbackDeck.title);
    expect(out.slides).toHaveLength(3);
    expect(out.slides[2]).toMatchObject({
      id: 'slide-3', title: 'Snímek 3', teacher_notes: 3,
      content: { bullet_points: [1, null], code: { language: 'cpp', snippet: '', highlight_lines: '' } },
    });
    expect(out.slides[2].content.table).toBeUndefined();
    expect(out.slides[2].content.images).toBeUndefined();
    expect(out.slides[2].content.embed).toBeUndefined();
  });
});

describe('hranice JSON: otázky', () => {
  it.each([
    ['single_choice', 'multiple_choice'], ['mc', 'multiple_choice'], ['abcd', 'multiple_choice'],
    ['choice', 'multiple_choice'], ['multi_select', 'multiple_select'], ['multiple_answer', 'multiple_select'],
    ['checkbox', 'multiple_select'], ['truefalse', 'true_false'], ['boolean', 'true_false'],
    ['ano_ne', 'true_false'], ['short', 'short_answer'], ['fill_in', 'short_answer'],
    ['open', 'open_ended'], ['essay', 'open_ended'], ['long_answer', 'open_ended'],
  ])('ponechává alias typu %s', (alias, expected) => {
    expect(normalizeQuestions([{ id: 'q', question: 'Q', type: alias.toUpperCase() }])[0].type).toBe(expected);
  });

  it.each(['quiz_bank', 'questions', 'quiz', 'items', 'review_questions'])(
    'přijímá obálku %s', (wrapper) => {
      expect(normalizeQuestions({ [wrapper]: [{ id: 'q', zadani: 'Zadání' }] })[0].text).toBe('Zadání');
    }
  );

  it('zachovává vnořené obálky, prioritu a odvození typu', () => {
    expect(normalizeQuestions({ test: { quiz_bank: [{ id: 'q', title: 'T' }] } })).toHaveLength(1);
    expect(normalizeQuestions({ quiz_bank: [], questions: [{ text: 'Q' }] })).toEqual([]);
    expect(normalizeQuestions({ quiz_bank: true, questions: [{ text: 'Q' }] })).toEqual([]);
    const out = normalizeQuestions([
      { text: 'Q', correct: true }, { text: 'Q', correct_answers: [] },
      { text: 'Q', options: ['A', 'B'] }, { text: 'Q' },
    ]);
    expect(out.map((q) => q.type)).toEqual(['true_false', 'multiple_select', 'multiple_choice', 'open_ended']);
  });

  it('zachovává převody možností a správných odpovědí', () => {
    const out = normalizeQuestions([
      { id: 'a', prompt: 'A', answers: { A: 'první', B: 2 }, answer: 'B', body: '2', explanation: 'Proč' },
      { id: 'b', text: 'B', type: 'checkbox', options: [
        'první', { text: 'druhý' }, { label: 'třetí' }, { value: 4 }, null, 4,
      ], correct_answers: ['A', 'třetí', '3', null, -1], score: '0' },
      { id: 'c', text: 'C', type: 'short', expected: 42 },
      { id: 'd', text: 'D', options: ['ano', 'ne'], correct_answer: 'ne' },
    ]);
    expect(out[0]).toEqual({
      id: 'a', text: 'A', type: 'multiple_choice', options: ['první', '2'],
      correct_index: 1, correct_indices: undefined, correct_answer: undefined, points: 2, feedback: 'Proč',
    });
    expect(out[1].options).toEqual(['první', 'druhý', 'třetí', '4', '', '']);
    expect(out[1].correct_indices).toEqual([0, 2, 3]);
    expect(out[1].points).toBe(1);
    expect(out[2].correct_answer).toBe('42');
    expect(out[3].correct_index).toBe(1);
  });

  it('ponechává pravidla pravda/nepravda i náhradní počet bodů', () => {
    const out = normalizeQuestions([
      { text: 'A', type: 'ano_ne', answer: 'pravda', options: ['A'], points: 'NaN' },
      { text: 'B', type: 'boolean', correct: false, correct_index: 0, points: -4 },
      { text: 'C', type: 'true_false', correct_answer: 'nepravda', points: Infinity },
    ]);
    expect(out.map((q) => q.correct_index)).toEqual([0, 0, 1]);
    expect(out.map((q) => q.options)).toEqual([undefined, undefined, undefined]);
    expect(out.map((q) => q.points)).toEqual([1, 1, 1]);
  });

  it('poškozené kořeny vynechá, textové možnosti zachová jako jednotlivé znaky', () => {
    expect(normalizeQuestions(null)).toEqual([]);
    expect(normalizeQuestions({ questions: 'text' })).toEqual([]);
    expect(normalizeQuestions([null, false, 2, [], {}, { text: '' }])).toEqual([]);
    expect(normalizeQuestions([{ id: 'q', text: 'Q', options: 'AB' }])[0].options).toEqual(['A', 'B']);
    expect(normalizeQuestions([{ text: 'Q', id: {}, feedback: {} }])[0].feedback).toBeUndefined();
  });
});

describe('hranice JSON: výpisky a zdroje', () => {
  it('ponechává fallbacky a rozdíl mezi prázdným polem a chybějící hodnotou', () => {
    expect(normalizeDocument(null, fallbackDoc)).toEqual(fallbackDoc);
    const out = normalizeDocument({ document: {
      title: '', meta: { topic: 'Nové téma' }, subtitle: '', targetClass: '',
      tags: [], learning_objectives: [], sections: [], review_questions: [], quiz_bank: [], sources: [],
    } }, fallbackDoc);
    expect(out).toEqual({
      ...fallbackDoc, title: 'Nové téma', subtitle: '', targetClass: '',
      tags: [], learning_objectives: [], review_questions: [], quiz_bank: [],
    });
    expect(out.sections).toBe(fallbackDoc.sections);
    expect(out.sources).toBe(fallbackDoc.sources);
    expect(normalizeDocument({ notes: { title: 'Neodbalovat' } }, fallbackDoc)).toEqual(fallbackDoc);
  });

  it('přijímá study_document, aliasy kapitol a číslo tématu v původním pořadí', () => {
    const out = normalizeDocument({
      meta: { maturita_topic: 9 }, study_document: {
        maturita_topic: 8, sections: [{ text: 'Obsah', key_points: ['B'], level: 0 }],
      },
    }, fallbackDoc);
    expect(out.maturitaTopic).toBe(8);
    expect(out.sections[0]).toMatchObject({
      id: 'sec-1', title: '1. Kapitola', level: 1, content: 'Obsah', bullet_points: ['B'],
    });
    expect(normalizeDocument({ meta: { maturita_topic: 9 } }, fallbackDoc).maturitaTopic).toBe(9);
    expect(normalizeDocument({ maturitaTopic: 0, maturita_topic: 8 }, fallbackDoc).maturitaTopic).toBe(0);
  });

  it('platné bloky i vnořené kapitoly předává dál bez další normalizace', () => {
    const callout = { type: 'tip', title: 'Tip', content: 'Text' } as const;
    const code = { language: 'bash', snippet: 'ls' };
    const terminal = { command: 'pwd', output: '/' };
    const table = { headers: ['A'], rows: [['B']] };
    const embed = { url: 'https://example.test' };
    const chart = { type: 'bar', title: 'Graf', data: [{ label: 'A', value: 3 }] } as const;
    const subsections = [{
      id: 'nested', title: 'Podkapitola', level: 2, content: 'Text',
      mermaid_diagram: '```mermaid\ngraph TD; A-->B\n```', custom: 'zachovat',
    }];
    const out = normalizeDocument({ sections: [{
      title: 'Kapitola', callout, code_block: code, terminal, table, embed, chart, subsections,
    }] }, fallbackDoc);
    expect(out.sections[0].callout).toBe(callout);
    expect(out.sections[0].code).toBe(code);
    expect(out.sections[0].terminal).toBe(terminal);
    expect(out.sections[0].table).toBe(table);
    expect(out.sections[0].embed).toBe(embed);
    expect(out.sections[0].chart).toBe(chart);
    expect(out.sections[0].subsections).toBe(subsections);
  });

  it('ponechává historické skalární výjimky namísto oprav doménových dat', () => {
    expect(normalizeDocument({ sections: [{ level: '2' }, { level: 4 }] }, fallbackDoc)
      .sections.map((s) => s.level)).toEqual(['2', 4]);
    expect(normalizeReviewQuestions([{ question: 'Q', category: 'vlastní', difficulty: 'HARD' }])[0])
      .toMatchObject({ category: 'vlastní', difficulty: 'hard', answer: '' });
    expect(normalizeSources([{ name: 'Skripta', page: 42, type: 'kniha' }]))
      .toEqual([{ title: 'Skripta', url: undefined, locator: 42, kind: 'kniha' }]);
  });

  it('nezahazuje neúplné bloky od modelu, číselné buňky ani podkapitoly bez id/level', () => {
    const code = { snippet: 'ls', source: 'model' };
    const terminal = { output: 'hotovo' };
    const table = { headers: ['Název', 2], rows: [['A', 42], ['B', null], ['C', false]] };
    const subsections = [{ title: 'Podkapitola', content: 'Text', subsections: [{ text: 'Alias bez normalizace' }] }];
    const callout = { content: 'Poznámka' };
    const chart = { data: [{ label: 'A', value: '3' }] };
    const embed = { title: 'Doplnit odkaz' };
    const images = [{ caption: 'Doplnit obrázek' }];
    const out = normalizeDocument({ sections: [{ code, terminal, table, subsections, callout, chart, embed }] }, fallbackDoc);
    expect(out.sections[0].code).toBe(code);
    expect(out.sections[0].terminal).toBe(terminal);
    expect(out.sections[0].table).toBe(table);
    expect(out.sections[0].subsections).toBe(subsections);
    expect(out.sections[0].callout).toBe(callout);
    expect(out.sections[0].chart).toBe(chart);
    expect(out.sections[0].embed).toBe(embed);
    const deck = normalizeDeck({ slides: [{ table, terminal, images }] });
    expect(deck.slides[0].content.table).toBe(table);
    expect(deck.slides[0].content.terminal).toBe(terminal);
    expect(deck.slides[0].content.images).toBe(images);
  });

  it('zachovává číselné odrážky, odpovědi, výšku iframe a zvýraznění řádku', () => {
    const bullets = ['Důležitý obsah', 443];
    const embed = { url: 'https://example.org', height: 400 };
    const code = { language: 'bash', snippet: 'echo test', highlight_lines: 1 };
    const input = { title: 'T', summary: 'S', learning_objectives: ['C'],
      sections: [{ title: 'K', content: 'Obsah', bullet_points: bullets, embed, code }],
      review_questions: [{ question: 'Kolik?', answer: 8 }] };
    expect(validateJson(input).errors).toBe(0);
    const doc = normalizeDocument(input, fallbackDoc);
    expect(doc.sections[0].bullet_points).toBe(bullets);
    expect(doc.sections[0].embed).toBe(embed);
    expect(doc.sections[0].code).toBe(code);
    expect(doc.review_questions[0].answer).toBe(8);
    expect(reviewToQuiz(doc.review_questions)[0].correct_answer).toBe(8);
    const deck = normalizeDeck({ slides: [{ bullet_points: bullets, embed, code_block: code }] });
    expect(deck.slides[0].content.bullet_points).toBe(bullets);
    expect(deck.slides[0].content.embed).toBe(embed);
    expect(deck.slides[0].content.code?.highlight_lines).toBe(1);
  });

  it('zdroje umí řetězce, odkazy i aliasy objektů a zachová jejich prioritu', () => {
    expect(normalizeSources([
      '', null, false, {}, 'Skripta https://example.test/a', { label: 'Web', href: 'https://example.test/b', section: '2' },
      { source: 'PDF', link: 'https://example.test/c', locator: 's. 4', pages: '5' },
    ])).toEqual([
      { title: 'Skripta', url: 'https://example.test/a' },
      { title: 'Web', url: 'https://example.test/b', locator: '2', kind: undefined },
      { title: 'PDF', url: 'https://example.test/c', locator: 's. 4', kind: undefined },
    ]);
    expect(normalizeSources('Zdroj')).toBeUndefined();
    const sources = [{ title: 'Kořen' }];
    expect(normalizeDocument({ sources, document: {} }, fallbackDoc).sources?.[0].title).toBe('Kořen');
    expect(normalizeDocument({ sources, document: { sources: [] } }, fallbackDoc).sources).toBe(fallbackDoc.sources);
  });

  it('kontrolní otázky vynechají neobjekty a zachovají aliasy, text a výchozí obtížnost', () => {
    expect(normalizeReviewQuestions([null, 'Q', false, {}])).toEqual([]);
    expect(normalizeReviewQuestions({ review_questions: true, questions: [{ text: 'Q' }] })).toEqual([]);
    const out = normalizeReviewQuestions({ test: { questions: [{ id: 'r', prompt: 'Q', correct_answer: 'A', difficulty: 'x' }] } });
    expect(out).toEqual([{ id: 'r', question: 'Q', answer: 'A', difficulty: 'medium', category: 'teorie' }]);
  });

  it('poškozené kapitoly a seznamy nepřetypuje na doménové bloky', () => {
    const out = normalizeDocument({ tags: [{}], learning_objectives: {}, sections: [
      null, { title: [], content: {}, callout: true, code: [], chart: { data: [null] },
        subsections: [null], bullet_points: false },
    ] }, fallbackDoc);
    expect(out.tags).toBe(fallbackDoc.tags);
    expect(out.learning_objectives).toBe(fallbackDoc.learning_objectives);
    expect(out.sections[0]).toMatchObject({ id: 'sec-1', title: '1. Kapitola', level: 1, content: '' });
    expect(out.sections[1]).toMatchObject({ title: '2. Kapitola', content: '', bullet_points: [] });
    expect(out.sections[1].callout).toBeUndefined();
    expect(out.sections[1].code).toBeUndefined();
    expect(out.sections[1].chart).toBeUndefined();
    expect(out.sections[1].subsections).toBeUndefined();
  });
});

describe('hranice JSON: validátor nic neopravuje', () => {
  it('zachovává platný report balíčku, počty a metadata', () => {
    const input = {
      meta: { topic: 'Téma', subject: 'OS' },
      slides: [{ title: 'Snímek', type: 'table', content: { table: { headers: ['A'], rows: [['B']] } } }],
      document: {
        title: 'Výpisky', summary: 'Shrnutí', learning_objectives: ['Cíl'],
        sections: [{ title: 'Kapitola', content: 'Text' }], review_questions: [{ question: 'Q' }],
      },
      quiz_bank: [{ text: 'Q', type: 'multiple_choice', options: ['A', 'B'], correct_index: 0, points: 1 }],
      sources: [{ title: 'Zdroj' }],
    };
    const before = JSON.stringify(input);
    expect(validateJson(input)).toEqual({
      kind: 'bundle', ok: true, accepted: true, errors: 0, warnings: 0, issues: [],
      counts: { slides: 1, sections: 1, questions: 1, review: 1, sources: 1 },
      summary: 'Kompletní balíček (vše najednou) · 1 snímek, 1 kapitola, 1 úloha, 1 kontrolní otázka, 1 zdroj — schéma je platné.',
    });
    expect(JSON.stringify(input)).toBe(before);
    expect(validateJson(input, ['deck']).accepted).toBe(false);
  });

  it('zachovává chyby i pořadí hlášení pro chybné vnořené objekty', () => {
    const out = validateJson({
      title: 'Téma', subject: 'OS', slides: [
        null, { title: 'Kód', type: 'code_walkthrough', content: { code: 4 } },
        { title: 'Tabulka', type: 'table', content: { table: { headers: ['A'], rows: [null, []] } } },
        { title: 'Obrázek', type: 'image', content: { images: [null, 2, { url: '' }] } },
      ],
      sources: [null, 'Skripta', { title: 'Zdroj' }],
    });
    expect(out.counts).toEqual({ slides: 4, sources: 3 });
    expect(out.issues).toEqual([
      { level: 'error', path: 'slides[0]', msg: 'Snímek není objekt.' },
      { level: 'error', path: 'slides[1]', msg: 'Typ code_walkthrough vyžaduje content.code.snippet.' },
      { level: 'warn', path: 'slides[2]', msg: 'Některý řádek tabulky má jiný počet buněk než hlaviček.' },
      { level: 'error', path: 'slides[3]', msg: 'Typ image vyžaduje content.images s platnou url.' },
      { level: 'warn', path: 'sources[0]', msg: 'Zdroj bez názvu (title).' },
      { level: 'warn', path: 'sources[1]', msg: 'Zdroj bez názvu (title).' },
    ]);
  });

  it('zachovává rozdíly aliasů normalizátoru a validátoru bez dodatečných oprav', () => {
    expect(validateJson({ study_document: { sections: [{ title: 'Kapitola', content: 'Text' }] } }).issues)
      .toEqual([{ level: 'error', path: 'sections', msg: 'Chybí objekt výpisků s polem sections.' }]);
    expect(validateJson({ questions: [{ question: 'Q', type: 'mc' }] }).errors).toBe(1);
    expect(validateJson({ review_questions: [{ question: 'Q' }] }).issues)
      .toEqual([{ level: 'error', path: 'questions', msg: 'Pole s otázkami je prázdné.' }]);
    expect(validateJson({ quiz_bank: [] }).errors).toBe(1);
  });

  it('rekurzivně hlásí vadné kapitoly a omezuje počet zpráv na čtrnáct', () => {
    const out = validateJson({
      title: 'T', summary: 'S', learning_objectives: ['C'],
      sections: [{ title: 'K', content: 'T', callout: true, subsections: [null] }],
      review_questions: [null],
    });
    expect(out.issues.map((issue) => issue.path)).toEqual(['sections[0]', 'sections[0].subsections[0]', 'review_questions[0]']);
    const many = validateJson({ questions: Array.from({ length: 20 }, () => null) });
    expect(many.counts.questions).toBe(20);
    expect(many.issues).toHaveLength(14);
    expect(many.errors).toBe(14);
  });
});
