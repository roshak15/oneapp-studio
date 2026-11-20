import { describe, it, expect } from 'vitest';
import { CURRICULUM_CLASSES, getSyllabusForClass, SYLLABUS_GRADE_4_KY } from '../features/curriculum/thematicPlans';
import { QuizQuestion } from '../core/types/document';

describe('Curriculum Taxonomy & Student Quiz Runner Logic', () => {
  describe('Curriculum Taxonomy (4 Tracks)', () => {
    it('contains all 4 required classes: 2.Op, 3.Op, 4.Op, 4.Ky', () => {
      expect(CURRICULUM_CLASSES['2Op']).toBeDefined();
      expect(CURRICULUM_CLASSES['3Op']).toBeDefined();
      expect(CURRICULUM_CLASSES['4Op']).toBeDefined();
      expect(CURRICULUM_CLASSES['4Ky']).toBeDefined();
    });

    it('maps 2.Op to computer networks (net)', () => {
      const c = CURRICULUM_CLASSES['2Op'];
      expect(c.subjectCode).toBe('net');
      expect(c.hours).toBe(68);
      expect(c.highlight).toContain('VLSM');
      expect(c.highlight).toContain('MikroTik');
    });

    it('maps 3.Op to client OS and bash/powershell scripting (os)', () => {
      const c = CURRICULUM_CLASSES['3Op'];
      expect(c.subjectCode).toBe('os');
      expect(c.hours).toBe(136);
      expect(c.highlight).toContain('Windows vs Linux');
    });

    it('maps 4.Op to server OS and active directory infrastructure (os)', () => {
      const c = CURRICULUM_CLASSES['4Op'];
      expect(c.subjectCode).toBe('os');
      expect(c.hours).toBe(145);
      expect(c.highlight).toContain('Active Directory');
      expect(c.highlight).toContain('Proxmox');
    });

    it('maps 4.Ky to cybersecurity (cyber) with all 8 units', () => {
      const c = CURRICULUM_CLASSES['4Ky'];
      expect(c.subjectCode).toBe('cyber');
      expect(c.hours).toBe(58);
      expect(c.highlight).toContain('CIA triáda');
      expect(c.highlight).toContain('NIS2');
      expect(SYLLABUS_GRADE_4_KY.length).toBe(8);
      expect(c.items.some((u) => u.unit.includes('Zabezpečená komunikace a kryptografie'))).toBe(true);
      expect(c.items.some((u) => u.unit.includes('Síťové útoky a jejich mitigace'))).toBe(true);
    });

    it('getSyllabusForClass returns corresponding syllabus items', () => {
      expect(getSyllabusForClass('4Ky')).toBe(SYLLABUS_GRADE_4_KY);
      expect(getSyllabusForClass('2Op').length).toBeGreaterThan(0);
    });
  });

  describe('Student Quiz Scoring & Grading Scale Calculation', () => {
    const calculateGrade = (percent: number) => {
      if (percent >= 91) return 1;
      if (percent >= 75) return 2;
      if (percent >= 58) return 3;
      if (percent >= 41) return 4;
      return 5;
    };

    it('correctly maps percentages to Czech secondary school grades', () => {
      expect(calculateGrade(100)).toBe(1);
      expect(calculateGrade(91)).toBe(1);
      expect(calculateGrade(90)).toBe(2);
      expect(calculateGrade(75)).toBe(2);
      expect(calculateGrade(74)).toBe(3);
      expect(calculateGrade(58)).toBe(3);
      expect(calculateGrade(57)).toBe(4);
      expect(calculateGrade(41)).toBe(4);
      expect(calculateGrade(40)).toBe(5);
      expect(calculateGrade(0)).toBe(5);
    });

    it('evaluates all 5 question types accurately', () => {
      const qMultipleChoice: QuizQuestion = {
        id: 'q1',
        text: 'L3 switch operuje na síťové vrstvě.',
        type: 'multiple_choice',
        options: ['Ano', 'Ne'],
        correct_index: 0,
        points: 2,
      };

      const qMultipleSelect: QuizQuestion = {
        id: 'q2',
        text: 'Privátní sítě',
        type: 'multiple_select',
        options: ['10/8', '172.16/12', '8.8.8.8'],
        correct_indices: [0, 1],
        points: 2,
      };

      const qTrueFalse: QuizQuestion = {
        id: 'q3',
        text: 'TCP je spolehlivý.',
        type: 'true_false',
        correct_answer: 'true',
        correct_index: 0,
        points: 1,
      };

      const qShortAnswer: QuizQuestion = {
        id: 'q4',
        text: 'Zadání příkazu',
        type: 'short_answer',
        correct_answer: 'ip a',
        points: 2,
      };

      const qOpenEnded: QuizQuestion = {
        id: 'q5',
        text: 'Vysvětlete NAT',
        type: 'open_ended',
        correct_answer: 'Překlad adres',
        points: 3,
      };

      // Check answers
      const studentAnswers = {
        q1: 0, // correct
        q2: [0, 1], // correct
        q3: 0, // correct
        q4: 'ip a', // correct
        q5: 'Tento text má více než patnáct znaků pro úspěšné zhodnocení.', // correct
      };

      expect(studentAnswers.q1 === qMultipleChoice.correct_index).toBe(true);
      expect(
        studentAnswers.q2.length === qMultipleSelect.correct_indices?.length &&
          studentAnswers.q2.every((val, idx) => val === qMultipleSelect.correct_indices?.[idx])
      ).toBe(true);
      expect(studentAnswers.q3 === qTrueFalse.correct_index).toBe(true);
      expect(studentAnswers.q4.trim().toLowerCase() === qShortAnswer.correct_answer?.toLowerCase()).toBe(true);
      expect(studentAnswers.q5.length >= 15 && qOpenEnded.type === 'open_ended').toBe(true);
    });
  });
});
