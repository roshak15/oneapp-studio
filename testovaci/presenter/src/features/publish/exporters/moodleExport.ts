/**
 * Moodle GIFT Export Module
 * Consolidated under src/export/ for OneAPP-krz.
 * Supports all 5 QuizQuestion types:
 * - multiple_choice
 * - multiple_select
 * - true_false
 * - short_answer
 * - open_ended
 */

import { StudyDocument, QuizQuestion } from '../../../core/types/document';

/**
 * Escapes special GIFT characters: ~ = # { } :
 */
export const escapeGift = (str?: string): string => {
  if (!str) return '';
  return String(str).replace(/[~=#{}:]/g, '\\$&');
};

/**
 * Generates valid Moodle GIFT format from a StudyDocument or QuizQuestion array.
 */
export const generateMoodleGift = (docOrQuestions: StudyDocument | QuizQuestion[], topicTitle?: string): string => {
  const doc: StudyDocument = Array.isArray(docOrQuestions)
    ? {
        id: 'doc-export',
        title: topicTitle || 'Výukový test',
        subject: 'Informační technologie',
        author: 'SPŠE',
        school: 'VOŠ a SPŠE Františka Křižíka',
        date: '',
        summary: '',
        tags: [],
        sections: [],
        learning_objectives: [],
        review_questions: [],
        quiz_bank: docOrQuestions,
      }
    : docOrQuestions;

  if (!doc.quiz_bank || doc.quiz_bank.length === 0) {
    return '// Žádné otázky nebyly nalezeny.';
  }

  let gift = `// Moodle GIFT formát pro import\n// Kurz: ${(doc.subject || '').replace(/[\r\n\u2028\u2029]+/g, ' ')}\n// Téma: ${(doc.title || '').replace(/[\r\n\u2028\u2029]+/g, ' ')}\n\n`;

  doc.quiz_bank.forEach((q: QuizQuestion, i) => {
    const title = `::Otázka ${i + 1}:: ${escapeGift(q.text)}`;

    if (q.type === 'multiple_choice' && q.options && q.options.length > 0) {
      gift += `${title} {\n`;
      q.options.forEach((opt, idx) => {
        const isCorrect = idx === (q.correct_index ?? 0);
        const prefix = isCorrect ? '=' : '~';
        gift += `\t${prefix}${escapeGift(opt)}`;
        if (isCorrect && q.feedback) {
          gift += ` #${escapeGift(q.feedback)}`;
        }
        gift += `\n`;
      });
      gift += `}\n\n`;
    } else if (q.type === 'multiple_select' && q.options && q.options.length > 0) {
      const correctIndices = new Set(Array.isArray(q.correct_indices) ? q.correct_indices : [0]);
      const correctCount = Math.max(1, correctIndices.size);
      const wrongCount = Math.max(1, q.options.length - correctIndices.size);
      const posWeight = Math.round(100 / correctCount);
      const negWeight = Math.round(100 / wrongCount);

      gift += `${title} {\n`;
      q.options.forEach((opt, idx) => {
        const isCorrect = correctIndices.has(idx);
        const weight = isCorrect ? `%${posWeight}%` : `%-${negWeight}%`;
        gift += `\t~${weight}${escapeGift(opt)}`;
        if (isCorrect && q.feedback) {
          gift += ` #${escapeGift(q.feedback)}`;
        }
        gift += `\n`;
      });
      gift += `}\n\n`;
    } else if (q.type === 'true_false') {
      const isTrue = q.correct_index === 0 || ['true', 'pravda', 'ano', '1'].includes(String(q.correct_answer || '').trim().toLowerCase());
      gift += `${title} {${isTrue ? 'TRUE' : 'FALSE'}${q.feedback ? ` #${escapeGift(q.feedback)}` : ''}}\n\n`;
    } else if (q.type === 'short_answer') {
      const answer = q.correct_answer || (q.options && q.options[0]) || '';
      gift += `${title} { =${escapeGift(answer)}${q.feedback ? ` #${escapeGift(q.feedback)}` : ''} }\n\n`;
    } else if (q.type === 'open_ended') {
      // Essay question in GIFT format has empty brackets {}
      gift += `${title} {}${q.feedback ? ` // ${escapeGift(q.feedback)}` : ''}\n\n`;
    }
  });

  return gift;
};

export const generateMoodleGIFT = generateMoodleGift;
