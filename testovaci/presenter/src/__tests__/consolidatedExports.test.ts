import { describe, it, expect } from 'vitest';
import { StudyDocument, QuizQuestion } from '../core/types/document';
import { generateMoodleGift, escapeGift } from '../features/publish/exporters/moodleExport';
import { generateGasScript } from '../features/publish/exporters/gasExport';
import { buildTestPrintHtml } from '../features/publish/exporters/testPrintExport';
import { exportRegistry } from '../features/publish/exporters/registry';

describe('Consolidated Export Modules (M1)', () => {
  const sampleQuestions: QuizQuestion[] = [
    {
      id: 'q1',
      text: 'Co je default gateway?',
      type: 'multiple_choice',
      options: ['Směrovač pro odchozí provoz', 'DNS server', 'MAC adresa switche', 'Klientská IP'],
      correct_index: 0,
      points: 2,
      feedback: 'Výchozí brána směruje pakety mimo lokální síť.',
    },
    {
      id: 'q2',
      text: 'Vyberte privátní adresní rozsahy dle RFC 1918:',
      type: 'multiple_select',
      options: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '8.8.8.0/24'],
      correct_indices: [0, 1, 2],
      points: 3,
      feedback: '8.8.8.0 je veřejný rozsah Google.',
    },
    {
      id: 'q3',
      text: 'Protokol UDP garantuje doručení packetů.',
      type: 'true_false',
      correct_answer: 'false',
      correct_index: 1,
      points: 1,
      feedback: 'UDP je bezstavový a nespolehlivý transportní protokol.',
    },
    {
      id: 'q4',
      text: 'Který příkaz v Linuxu zobrazí IP adresy na síťových rozhraních?',
      type: 'short_answer',
      correct_answer: 'ip a',
      points: 2,
      feedback: 'Použijte ip a nebo ip addr.',
    },
    {
      id: 'q5',
      text: 'Popište princip fungování NAT (Network Address Translation).',
      type: 'open_ended',
      correct_answer: 'Překlad privátních adres na veřejné a mapování portů (PAT/NAPT).',
      points: 5,
      feedback: 'Odpověď musí zmínit překladovou tabulku a porty.',
    },
  ];

  const sampleDoc: StudyDocument = {
    id: 'doc-net-01',
    title: 'Počítačové sítě – L3 Směrování a IP adresace',
    subject: 'Počítačové sítě',
    author: 'Mgr. Filip Hanel',
    school: 'SPŠE Františka Křižíka',
    targetClass: '2.Op',
    date: '2026-11-14',
    tags: ['sítě', 'ip', 'nat', 'routing'],
    summary: 'Kompletní přehled adresace IPv4 a principů směrování.',
    learning_objectives: ['Student rozumí adresaci RFC 1918', 'Student zná funkci NAT'],
    sections: [],
    review_questions: [],
    quiz_bank: sampleQuestions,
  };

  describe('moodleExport', () => {
    it('escapes GIFT special characters', () => {
      expect(escapeGift('Test ~ = # { } : normal')).toBe('Test \\~ \\= \\# \\{ \\} \\: normal');
    });

    it('generates GIFT format for all 5 question types', () => {
      const gift = generateMoodleGift(sampleDoc);

      expect(gift).toContain('// Moodle GIFT formát pro import');
      expect(gift).toContain('::Otázka 1:: Co je default gateway?');
      expect(gift).toContain('=Směrovač pro odchozí provoz');
      expect(gift).toContain('~DNS server');

      // multiple_select weights
      expect(gift).toContain('%33%10.0.0.0/8');
      expect(gift).toContain('%-100%8.8.8.0/24');

      // true_false
      expect(gift).toContain('{FALSE #UDP je bezstavový a nespolehlivý transportní protokol.}');

      // short_answer
      expect(gift).toContain('{ =ip a #Použijte ip a nebo ip addr. }');

      // open_ended
      expect(gift).toContain('{} // Odpověď musí zmínit překladovou tabulku a porty.');
    });

    it('handles document without quiz bank gracefully', () => {
      const emptyDoc: StudyDocument = { ...sampleDoc, quiz_bank: [] };
      expect(generateMoodleGift(emptyDoc)).toBe('// Žádné otázky nebyly nalezeny.');
    });
  });

  describe('gasExport', () => {
    it('generates Google Apps Script for all 5 question types', () => {
      const script = generateGasScript(sampleDoc);

      expect(script).toContain('function createSPSEQuiz()');
      expect(script).toContain('form.setIsQuiz(true)');
      expect(script).toContain('addMultipleChoiceItem');
      expect(script).toContain('addCheckboxItem');
      expect(script).toContain('addTextItem');
      expect(script).toContain('addParagraphTextItem');
      expect(script).toContain('Co je default gateway?');
      expect(script).toContain('Logger.log');
    });

    it('handles empty quiz bank in GAS generator', () => {
      const emptyDoc: StudyDocument = { ...sampleDoc, quiz_bank: [] };
      expect(generateGasScript(emptyDoc)).toContain('Tento dokument nemá žádné otázky');
    });
  });

  describe('testPrintExport', () => {
    it('generates print-ready HTML for student tests', () => {
      const html = buildTestPrintHtml(sampleDoc);

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('Písemný test: Počítačové sítě – L3 Směrování a IP adresace');
      expect(html).toContain('SPŠE Františka Křižíka');
      expect(html).toContain('Celkem bodů:</strong> 13 b.');
      expect(html).toContain('Co je default gateway?');
      expect(html).toContain('answer-line');
      // Should not have answer keys highlighted by default
      expect(html).not.toContain('[UČITELSKÝ KLÍČ]');
    });

    it('generates teacher answer key when showKey is true', () => {
      const html = buildTestPrintHtml(sampleDoc, { showKey: true });

      expect(html).toContain('[UČITELSKÝ KLÍČ]');
      expect(html).toContain('Klíč:');
      expect(html).toContain('Očekávaný klíč / rubrika:');
      expect(html).toContain('correct-text');
    });
  });

  describe('registry integration', () => {
    it('contains testsGas, testsPrint, and testsPrintKey commands', () => {
      expect(exportRegistry.testsGas).toBeDefined();
      expect(exportRegistry.testsPrint).toBeDefined();
      expect(exportRegistry.testsPrintKey).toBeDefined();
    });
  });
});
