/**
 * Google Apps Script (GAS) Google Forms Export Module
 * Consolidated under src/export/ for OneAPP-krz.
 * Generates ready-to-run Google Apps Script code to create auto-graded Google Forms tests.
 * Supports all 5 QuizQuestion types.
 */

import { StudyDocument, QuizQuestion } from '../../../core/types/document';

export const generateGasScript = (docOrQuestions: StudyDocument | QuizQuestion[], topicTitle?: string): string => {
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

  if (!Array.isArray(doc.quiz_bank) || doc.quiz_bank.length === 0) {
    return '// Tento dokument nemá žádné otázky v Bance úloh.';
  }

  let script = `// =========================================================================
// AUTO-GENERATOR TESTU PRO GOOGLE FORMS (APPS SCRIPT)
// Dokument: ${(doc.title || '').replace(/[\r\n\u2028\u2029]+/g, ' ')}
// Předmět: ${(doc.subject || '').replace(/[\r\n\u2028\u2029]+/g, ' ')}
// =========================================================================
// Návod:
// 1. Otevřete https://script.new/ (vytvoří nový Google Apps Script).
// 2. Smažte veškerý kód, který tam je.
// 3. Vložte celý tento text.
// 4. Klikněte nahoře na "Spustit" (Run). Povolte přístup.
// 5. Ve spodním logu se vám objeví odkaz na hotový test!
// =========================================================================

function createSPSEQuiz() {
  var formTitle = ${JSON.stringify(`Test: ${doc.title}`)};
  var formDescription = ${JSON.stringify(`Automaticky vygenerovaný test.\nŠkola: ${doc.school || 'SPŠE Františka Křižíka'}\nAutor: ${doc.author || 'Učitel'}\n\n${doc.summary || ''}`)};
  
  // Vytvoření nového formuláře
  var form = FormApp.create(formTitle);
  form.setDescription(formDescription);
  
  // Nastavení jako Kvíz (Auto-opravovací)
  form.setIsQuiz(true);
  
  var q;
`;

  doc.quiz_bank.forEach((q: QuizQuestion, index: number) => {
    const points = q.points || 1;
    const feedbackBlock = q.feedback
      ? `\n   .setFeedbackForIncorrect(FormApp.createFeedback().setText(${JSON.stringify(q.feedback)}).build())\n   .setFeedbackForCorrect(FormApp.createFeedback().setText(${JSON.stringify(q.feedback)}).build());`
      : ';';

    if (q.type === 'multiple_choice') {
      const options = q.options?.length ? q.options : ['Možnost A', 'Možnost B', 'Možnost C', 'Možnost D'];
      const correctIndex = q.correct_index !== undefined ? q.correct_index : 0;
      
      script += `
  // Otázka ${index + 1}: Výběr z možností
  q = form.addMultipleChoiceItem();
  q.setTitle(${JSON.stringify(q.text)})
   .setPoints(${points})${feedbackBlock}
  q.setChoices([`;
      options.forEach((opt, optIndex) => {
        const isCorrect = optIndex === correctIndex ? 'true' : 'false';
        script += `\n    q.createChoice(${JSON.stringify(String(opt))}, ${isCorrect}),`;
      });
      script += `\n  ]);\n`;
    } else if (q.type === 'multiple_select') {
      const options = q.options?.length ? q.options : ['Možnost A', 'Možnost B', 'Možnost C', 'Možnost D'];
      const correctIndices = new Set(Array.isArray(q.correct_indices) ? q.correct_indices : [0]);

      script += `
  // Otázka ${index + 1}: Více správných možností
  q = form.addCheckboxItem();
  q.setTitle(${JSON.stringify(q.text)})
   .setPoints(${points})${feedbackBlock}
  q.setChoices([`;
      options.forEach((opt, optIndex) => {
        const isCorrect = correctIndices.has(optIndex) ? 'true' : 'false';
        script += `\n    q.createChoice(${JSON.stringify(String(opt))}, ${isCorrect}),`;
      });
      script += `\n  ]);\n`;
    } else if (q.type === 'true_false') {
      const isTrue = q.correct_index === 0 || ['true', 'pravda', 'ano', '1'].includes(String(q.correct_answer || '').trim().toLowerCase());

      script += `
  // Otázka ${index + 1}: Pravda / Nepravda
  q = form.addMultipleChoiceItem();
  q.setTitle(${JSON.stringify(q.text)})
   .setPoints(${points})${feedbackBlock}
  q.setChoices([
    q.createChoice("Pravda", ${isTrue ? 'true' : 'false'}),
    q.createChoice("Nepravda", ${!isTrue ? 'true' : 'false'})
  ]);\n`;
    } else if (q.type === 'short_answer') {
      script += `
  // Otázka ${index + 1}: Krátká odpověď
  q = form.addTextItem();
  q.setTitle(${JSON.stringify(q.text)})
   .setPoints(${points});\n`;
      if (q.feedback || q.correct_answer) {
        script += `  q.setHelpText(${JSON.stringify(`Nápověda / Očekávaná odpověď: ${q.correct_answer || q.feedback}`)});\n`;
      }
    } else if (q.type === 'open_ended') {
      script += `
  // Otázka ${index + 1}: Otevřená otázka (odstavec)
  q = form.addParagraphTextItem();
  q.setTitle(${JSON.stringify(q.text)})
   .setPoints(${points});\n`;
      if (q.feedback || q.correct_answer) {
        script += `  q.setHelpText(${JSON.stringify(`Kritéria hodnocení: ${q.correct_answer || q.feedback}`)});\n`;
      }
    }
  });

  script += `
  Logger.log('==============================================');
  Logger.log('✅ TEST BYL ÚSPĚŠNĚ VYTVOŘEN NA VAŠEM DISKU!');
  Logger.log('Odkaz pro úpravu (Učitel): ' + form.getEditUrl());
  Logger.log('Odkaz pro odeslání (Student): ' + form.getPublishedUrl());
  Logger.log('==============================================');
}
`;

  return script;
};

export const generateGoogleFormsScript = generateGasScript;
