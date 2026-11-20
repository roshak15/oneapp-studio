import { describe, it, expect } from 'vitest';
import * as vm from 'vm';
import {
  generateMoodleGift,
  generateMoodleGIFT,
} from '../features/publish/exporters/moodleGenerator';
import {
  generateGasScript,
  generateGoogleFormsScript,
} from '../features/publish/exporters/gasGenerator';
import {
  generateMoodleGift as exportMoodleGift,
} from '../features/publish/exporters/moodleExport';
import {
  generateGasScript as exportGasScript,
} from '../features/publish/exporters/gasExport';
import { markdownToBundle } from '../features/ingest/markdownImport';
import { extractJson, extractJsonValue } from '../features/ingest/jsonExtract';
import type { QuizQuestion, ReviewQuestion, StudyDocument } from '../core/types/document';

describe('Phase 0 Remediation Regression Tests', () => {
  describe('1. Unified moodleGenerator & gasGenerator parity', () => {
    it('re-exports canonical moodleExport and gasExport functions', () => {
      expect(generateMoodleGift).toBe(exportMoodleGift);
      expect(generateMoodleGIFT).toBe(exportMoodleGift);
      expect(generateGasScript).toBe(exportGasScript);
      expect(generateGoogleFormsScript).toBe(exportGasScript);
    });

    it('sanitizes newlines in doc.title and doc.subject in gasGenerator so vm.Script compiles', () => {
      const questions: QuizQuestion[] = [
        {
          id: 'q1',
          text: 'Testovací otázka',
          type: 'multiple_choice',
          options: ['A', 'B'],
          correct_index: 0,
          points: 1,
        },
      ];

      const fromArray = generateGoogleFormsScript(questions, 'T\nBREAK SYNTAX');
      expect(() => new vm.Script(fromArray)).not.toThrow();
      expect(fromArray).toContain('// Dokument: T BREAK SYNTAX');

      const doc: StudyDocument = {
        id: 'doc-nl',
        title: 'Titul\r\nvar X = 1;',
        subject: 'Předmět\nBREAK_SUBJ;',
        author: 'Autor',
        school: 'SPŠE',
        date: '2026-11-20',
        tags: [],
        summary: '',
        learning_objectives: [],
        sections: [],
        review_questions: [],
        quiz_bank: questions,
      };
      const fromDoc = generateGasScript(doc);
      expect(() => new vm.Script(fromDoc)).not.toThrow();
      expect(fromDoc).toContain('// Dokument: Titul var X = 1;');
      expect(fromDoc).toContain('// Předmět: Předmět BREAK_SUBJ;');
    });

    it('supports case-insensitive and Czech true_false values in moodleGenerator and gasGenerator', () => {
      const tfQuestions: QuizQuestion[] = [
        { id: 'tf-1', text: 'Capital True?', type: 'true_false', correct_answer: 'True', points: 1 },
        { id: 'tf-2', text: 'Czech pravda?', type: 'true_false', correct_answer: 'pravda', points: 1 },
        { id: 'tf-3', text: 'Czech ANO?', type: 'true_false', correct_answer: 'ANO', points: 1 },
        { id: 'tf-4', text: 'Numeric 1?', type: 'true_false', correct_answer: '1', points: 1 },
        { id: 'tf-5', text: 'False value?', type: 'true_false', correct_answer: 'nepravda', correct_index: 1, points: 1 },
      ];

      const gift = generateMoodleGIFT(tfQuestions, 'TF Parity');
      expect(gift).toContain('::Otázka 1:: Capital True? {TRUE}');
      expect(gift).toContain('::Otázka 2:: Czech pravda? {TRUE}');
      expect(gift).toContain('::Otázka 3:: Czech ANO? {TRUE}');
      expect(gift).toContain('::Otázka 4:: Numeric 1? {TRUE}');
      expect(gift).toContain('::Otázka 5:: False value? {FALSE}');

      const gas = generateGoogleFormsScript(tfQuestions, 'TF Parity');
      expect(() => new vm.Script(gas)).not.toThrow();
      const pravdaMatches = gas.match(/q\.createChoice\("Pravda", (true|false)\)/g);
      expect(pravdaMatches).toEqual([
        'q.createChoice("Pravda", true)',
        'q.createChoice("Pravda", true)',
        'q.createChoice("Pravda", true)',
        'q.createChoice("Pravda", true)',
        'q.createChoice("Pravda", false)',
      ]);
    });

    it('emits setHelpText for short_answer when only correct_answer is present in gasGenerator', () => {
      const questions: QuizQuestion[] = [
        {
          id: 'sa-1',
          text: 'Příkaz pro IP?',
          type: 'short_answer',
          correct_answer: 'ip a',
          points: 1,
        },
      ];
      const gas = generateGasScript(questions, 'Short Answer');
      expect(gas).toContain('q.setHelpText("Nápověda / Očekávaná odpověď: ip a");');
    });
  });

  describe('2. markdownImport metadata & *Vysvětlení:* fixes', () => {
    it('parses consecutive Předmět: and Autor: lines without a blank line', () => {
      const md = `# Lekce Bash
Předmět: Operační systémy
Autor: Bc. Adam Ryba

## 1. Úvod
Text lekce.`;

      const res = markdownToBundle(md);
      const meta = res.bundle.meta as { subject: string; author: string };
      const doc = res.bundle.document as StudyDocument;

      expect(meta.subject).toBe('Operační systémy');
      expect(meta.author).toBe('Bc. Adam Ryba');
      expect(doc.subject).toBe('Operační systémy');
      expect(doc.author).toBe('Bc. Adam Ryba');
    });

    it('parses consecutive **bold** Předmět/Autor lines and prevents leaking into summary when opts override', () => {
      const md = `# Lekce Sítě
**Předmět:** Počítačové sítě
**Autor:** Mgr. Novák
Krátké shrnutí lekce.

## 1. Úvod
Text.`;

      const res = markdownToBundle(md, { subject: 'Vlastní předmět' });
      const doc = res.bundle.document as StudyDocument;
      expect(doc.subject).toBe('Vlastní předmět');
      expect(doc.author).toBe('Mgr. Novák');
      expect(doc.summary).toBe('Krátké shrnutí lekce.');
    });

    it('preserves * characters inside *Vysvětlení:* text and does not pollute multiple_choice correct_answer or review_questions[].answer', () => {
      const md = `# Kvíz
## Otázky
1. Kolik je 2 * 3?
   - [ ] 5
   - [x] 6
   *Vysvětlení:* Výpočet 2 * 3 = 6.

2. Co je SSH?
   - [ ] Nezabezpečený telnet
   - [x] Zabezpečený shell
   *Vysvětlení:* SSH šifruje komunikaci na portu 22.
`;

      const res = markdownToBundle(md);
      const questions = res.bundle.quiz_bank as QuizQuestion[];
      const doc = res.bundle.document as { review_questions: ReviewQuestion[] };

      expect(questions).toHaveLength(2);

      expect(questions[0].type).toBe('multiple_choice');
      expect(questions[0].correct_index).toBe(1);
      expect(questions[0].correct_answer).toBeUndefined();
      expect(questions[0].feedback).toBe('Výpočet 2 * 3 = 6.');

      expect(questions[1].type).toBe('multiple_choice');
      expect(questions[1].correct_index).toBe(1);
      expect(questions[1].correct_answer).toBeUndefined();
      expect(questions[1].feedback).toBe('SSH šifruje komunikaci na portu 22.');

      expect(doc.review_questions[0].answer).toBe('6');
      expect(doc.review_questions[1].answer).toBe('Zabezpečený shell');
    });
  });

  describe('3. jsonExtract string-literal preservation', () => {
    it('does not mutate "True or False" inside JSON string literals when trailing comma triggers repair', () => {
      const raw = '```json\n{"title": "True or False", "x": 1,}\n```';
      expect(extractJsonValue(raw)).toBe('{"title":"True or False","x":1}');

      const res = extractJson(raw);
      expect(res.ok).toBe(true);
      expect(res.repairs).toContain('nadbytečné čárky');
      expect(res.repairs).not.toContain('Python literály');
    });

    it('still converts unquoted Python literals outside strings while keeping string values intact', () => {
      const raw = '{"label": "True or False and None", "escaped": "Say \\"True\\"", "flag": True, "empty": None}';
      const res = extractJson(raw);
      expect(res.ok).toBe(true);
      expect(res.parsed).toEqual({
        label: 'True or False and None',
        escaped: 'Say "True"',
        flag: true,
        empty: null,
      });
      expect(res.repairs).toContain('Python literály');
    });
  });
});
