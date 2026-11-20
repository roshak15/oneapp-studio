import { describe, it, expect } from 'vitest';
import { generateMoodleGift } from '../features/publish/exporters/moodleGenerator';
import { generateGasScript } from '../features/publish/exporters/gasGenerator';
import { StudyDocument } from '../core/types/document';

describe('Export testů do Moodle GIFT a Google Apps Script (všech 5 typů otázek)', () => {
  const sampleDoc: StudyDocument = {
    id: 'doc-quiz',
    title: 'Testování sítí',
    subject: 'PS',
    author: 'Učitel',
    school: 'SPŠE',
    date: '2026',
    tags: ['PS'],
    summary: 'Souhrn',
    learning_objectives: [],
    review_questions: [],
    sections: [],
    quiz_bank: [
      {
        id: 'q1',
        text: 'Jaký port používá HTTPS?',
        type: 'multiple_choice',
        options: ['80', '443', '22', '53'],
        correct_index: 1,
        points: 1,
        feedback: 'HTTPS běží standardně na portu 443.',
      },
      {
        id: 'q2',
        text: 'Vyberte privátní IP rozsahy:',
        type: 'multiple_select',
        options: ['10.0.0.0/8', '172.16.0.0/12', '8.8.8.8/32', '192.168.0.0/16'],
        correct_indices: [0, 1, 3],
        points: 2,
      },
      {
        id: 'q3',
        text: 'Protokol UDP je spojovaný.',
        type: 'true_false',
        correct_answer: 'false',
        points: 1,
        feedback: 'UDP je nespojovaný protokol.',
      },
      {
        id: 'q4',
        text: 'Napište název příkazu pro zjištění IP adresy v Linuxu:',
        type: 'short_answer',
        correct_answer: 'ip a',
        points: 1,
      },
      {
        id: 'q5',
        text: 'Popište rozdíl mezi směrovačem a přepínačem.',
        type: 'open_ended',
        correct_answer: 'Router pracuje na L3, switch na L2.',
        points: 3,
      },
    ],
  };

  it('generateMoodleGift vygeneruje všech 5 typů otázek do GIFT formátu', () => {
    const gift = generateMoodleGift(sampleDoc);

    // Otázka 1: multiple_choice
    expect(gift).toContain('::Otázka 1:: Jaký port používá HTTPS?');
    expect(gift).toContain('=443 #HTTPS běží standardně na portu 443.');
    expect(gift).toContain('~80');

    // Otázka 2: multiple_select
    expect(gift).toContain('::Otázka 2:: Vyberte privátní IP rozsahy\\:');
    expect(gift).toContain('%33%10.0.0.0/8');
    expect(gift).toContain('%33%172.16.0.0/12');
    expect(gift).toContain('%33%192.168.0.0/16');

    // Otázka 3: true_false
    expect(gift).toContain('::Otázka 3:: Protokol UDP je spojovaný. {FALSE #UDP je nespojovaný protokol.}');

    // Otázka 4: short_answer
    expect(gift).toContain('::Otázka 4:: Napište název příkazu pro zjištění IP adresy v Linuxu\\: { =ip a }');

    // Otázka 5: open_ended (essay)
    expect(gift).toContain('::Otázka 5:: Popište rozdíl mezi směrovačem a přepínačem. {}');
  });

  it('generateGasScript vygeneruje odpovídající položky FormApp pro všech 5 typů', () => {
    const gas = generateGasScript(sampleDoc);

    expect(gas).toContain('form.addMultipleChoiceItem()');
    expect(gas).toContain('form.addCheckboxItem()');
    expect(gas).toContain('form.addTextItem()');
    expect(gas).toContain('form.addParagraphTextItem()');
    expect(gas).toContain('Jaký port používá HTTPS?');
    expect(gas).toContain('Vyberte privátní IP rozsahy:');
  });
});
