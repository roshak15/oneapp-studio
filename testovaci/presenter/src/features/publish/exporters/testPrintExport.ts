/**
 * Test Sheet Print & PDF HTML Generator
 * Generates clean, printer-friendly A4 HTML for student tests and teacher answer keys.
 * Matches SPŠE Františka Křižíka styling.
 */

import { StudyDocument, QuizQuestion } from '../../../core/types/document';
import { escapeHtml } from '../../../core/utils/sanitizer';

export interface TestPrintOptions {
  showKey?: boolean;
  schoolName?: string;
}

export function buildTestPrintHtml(doc: StudyDocument, options: TestPrintOptions = {}): string {
  const showKey = !!options.showKey;
  const questions = doc.quiz_bank || [];
  const totalPoints = questions.reduce((sum, q) => sum + (q.points || 1), 0);
  const school = options.schoolName || doc.school || 'VOŠ a SPŠE Františka Křižíka';

  const questionsHtml = questions
    .map((q: QuizQuestion, index: number) => {
      let optionsHtml = '';

      if (q.type === 'multiple_choice' || q.type === 'multiple_select') {
        const opts = q.options || [];
        optionsHtml = `
          <div class="options">
            ${opts
              .map((opt, oIdx) => {
                const isCorrect =
                  q.type === 'multiple_choice'
                    ? q.correct_index === oIdx
                    : (q.correct_indices || []).includes(oIdx);
                const markerClass = q.type === 'multiple_choice' ? 'circle' : 'square';
                const keyMarker = showKey && isCorrect ? ' checked' : '';
                const keyTextClass = showKey && isCorrect ? ' correct-text' : '';

                return `
                  <div class="option-row">
                    <span class="checkbox ${markerClass}${keyMarker}"></span>
                    <span class="option-label${keyTextClass}">
                      <strong>${String.fromCharCode(65 + oIdx)})</strong> ${escapeHtml(opt)}
                    </span>
                  </div>
                `;
              })
              .join('')}
          </div>
        `;
      } else if (q.type === 'true_false') {
        const tfCorrect =
          typeof q.correct_index === 'number'
            ? q.correct_index === 0
            : ['true', 'pravda', 'ano', '1'].includes(String(q.correct_answer || '').toLowerCase());

        optionsHtml = `
          <div class="options">
            <div class="option-row">
              <span class="checkbox circle${showKey && tfCorrect ? ' checked' : ''}"></span>
              <span class="option-label${showKey && tfCorrect ? ' correct-text' : ''}">Pravda (True)</span>
            </div>
            <div class="option-row">
              <span class="checkbox circle${showKey && !tfCorrect ? ' checked' : ''}"></span>
              <span class="option-label${showKey && !tfCorrect ? ' correct-text' : ''}">Nepravda (False)</span>
            </div>
          </div>
        `;
      } else if (q.type === 'short_answer') {
        if (showKey) {
          optionsHtml = `
            <div class="key-box">
              <strong>Klíč:</strong> ${escapeHtml(q.correct_answer || (q.options && q.options[0]) || '')}
            </div>
          `;
        } else {
          optionsHtml = `<div class="answer-line"></div>`;
        }
      } else if (q.type === 'open_ended') {
        if (showKey) {
          optionsHtml = `
            <div class="key-box">
              <strong>Očekávaný klíč / rubrika:</strong>
              <div class="whitespace-pre">${escapeHtml(q.correct_answer || q.feedback || '')}</div>
            </div>
          `;
        } else {
          optionsHtml = `
            <div class="answer-lines">
              <div class="answer-line"></div>
              <div class="answer-line"></div>
              <div class="answer-line"></div>
              <div class="answer-line"></div>
            </div>
          `;
        }
      }

      return `
        <div class="question-block">
          <div class="question-header">
            <span class="question-num">${index + 1}.</span>
            <span class="question-text">${escapeHtml(q.text)}</span>
            <span class="points-badge">(${q.points || 1} b.)</span>
          </div>
          ${optionsHtml}
        </div>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="utf-8">
  <title>Písemný test: ${escapeHtml(doc.title)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 15mm 15mm 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10pt;
      line-height: 1.4;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 0;
    }
    .test-page {
      max-width: 100%;
    }
    .test-header {
      border-bottom: 2px solid #000;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .school-title {
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #1674bb;
      font-weight: bold;
    }
    .test-title {
      font-size: 16pt;
      font-weight: bold;
      margin: 4px 0 8px 0;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 9pt;
      margin-bottom: 12px;
    }
    .student-fields {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 10px;
    }
    .student-info {
      font-size: 9pt;
      line-height: 2;
    }
    .grade-box {
      border: 1px solid #000;
      width: 90px;
      height: 55px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-size: 8pt;
      color: #666;
    }
    .question-block {
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .question-header {
      font-weight: bold;
      margin-bottom: 6px;
      display: flex;
      align-items: flex-start;
      gap: 6px;
    }
    .question-num {
      flex: none;
    }
    .question-text {
      flex: 1;
    }
    .points-badge {
      flex: none;
      font-weight: normal;
      color: #555;
      font-size: 8.5pt;
    }
    .options {
      margin-left: 20px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .option-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .checkbox {
      width: 13px;
      height: 13px;
      border: 1px solid #000;
      display: inline-block;
      flex: none;
    }
    .checkbox.circle {
      border-radius: 50%;
    }
    .checkbox.square {
      border-radius: 2px;
    }
    .checkbox.checked {
      background: #000;
      box-shadow: inset 0 0 0 2px #fff;
    }
    .correct-text {
      font-weight: bold;
      color: #1674bb;
    }
    .answer-line {
      border-bottom: 1px solid #000;
      height: 24px;
      margin-top: 4px;
      width: 100%;
    }
    .answer-lines .answer-line {
      height: 26px;
    }
    .key-box {
      margin-top: 6px;
      padding: 6px 10px;
      border: 1px solid #1674bb;
      background: #f0f7fc;
      color: #0b4975;
      border-radius: 4px;
      font-size: 8.5pt;
    }
    .whitespace-pre {
      white-space: pre-wrap;
      margin-top: 4px;
    }
    @media print {
      body { margin: 0; }
      .correct-text { color: #000; }
    }
  </style>
</head>
<body>
  <div class="test-page">
    <div class="test-header">
      <div class="school-title">${escapeHtml(school)}</div>
      <div class="test-title">Písemný test: ${escapeHtml(doc.title)}</div>
      <div class="meta-row">
        <span><strong>Předmět:</strong> ${escapeHtml(doc.subject)}</span>
        ${typeof doc.maturitaTopic === 'number' ? `<span><strong>Maturitní okruh:</strong> ${doc.maturitaTopic}</span>` : ''}
        <span><strong>Celkem bodů:</strong> ${totalPoints} b.</span>
        ${showKey ? '<span style="color:#d9534f; font-weight:bold;">[UČITELSKÝ KLÍČ]</span>' : ''}
      </div>
      <div class="student-fields">
        <div class="student-info">
          Jméno a příjmení: .....................................................................<br>
          Třída: ........................................ Datum: ..................................
        </div>
        <div class="grade-box">
          <span>Hodnocení</span>
        </div>
      </div>
    </div>

    <div class="questions-list">
      ${questionsHtml}
    </div>
  </div>
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => window.print(), 300);
    });
  </script>
</body>
</html>`;
}
