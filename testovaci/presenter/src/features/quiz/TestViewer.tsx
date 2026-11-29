import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { StudyDocument, QuizQuestion } from '../../core/types/document';
import { Printer, Eye, EyeOff, FileText } from 'lucide-react';

interface TestViewerProps {
  document: StudyDocument;
}

/** U otázek pravda/nepravda může být správná odpověď uložená dvěma způsoby. */
const trueFalseIndex = (q: QuizQuestion): number => {
  if (typeof q.correct_index === 'number') return q.correct_index;
  const raw = (q.correct_answer || '').toString().trim().toLowerCase();
  if (['true', 'pravda', 'ano', '1'].includes(raw)) return 0;
  if (['false', 'nepravda', 'ne', '0'].includes(raw)) return 1;
  return -1;
};

/**
 * Archy testu. Tentýž obsah se vykresluje dvakrát:
 *  - na obrazovce jako náhled,
 *  - do skrytého kontejneru #print-area, který jediný se dostane na papír.
 *
 * Díky tomu tisk neobsahuje ani panely aplikace, ani editor — jen čistou A4.
 */
const TestSheet: React.FC<{
  document: StudyDocument;
  questions: QuizQuestion[];
  totalPoints: number;
  showKey: boolean;
  forPrint?: boolean;
}> = ({ document: doc, questions, totalPoints, showKey, forPrint }) => (
  <div
    className={
      forPrint
        ? 'test-sheet'
        : 'test-sheet bg-white text-black p-10 w-full max-w-[210mm] shadow-[var(--shadow-lg)] border border-[var(--border-default)] rounded-lg'
    }
    style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
  >
    {/* Hlavička testu — zopakuje se na každé stránce jen vizuálně jednou */}
    <div className="test-sheet-head border-b-2 border-black pb-4 mb-6">
      <h1 className="text-2xl font-bold mb-1 leading-snug">Písemný test: {doc.title}</h1>
      <div className="flex justify-between text-sm gap-4 flex-wrap">
        <span>Předmět: {doc.subject}</span>
        {typeof doc.maturitaTopic === 'number' && <span>Maturitní okruh {doc.maturitaTopic}</span>}
        <span>Maximum: {totalPoints} b.</span>
      </div>
      <div className="mt-4 flex justify-between items-end gap-6">
        <div className="text-sm">
          <div className="mb-2">Jméno a příjmení: .........................................................</div>
          <div>Třída: ..........................&nbsp;&nbsp;Datum: ..........................</div>
        </div>
        <div className="text-right border border-black p-3 w-28 h-16 flex flex-col items-center justify-center flex-none">
          <span className="text-[10px] text-gray-500">Hodnocení</span>
        </div>
      </div>
    </div>

    <div className="test-questions space-y-6">
      {questions.map((q, i) => {
        const tfIdx = trueFalseIndex(q);
        return (
          <div key={q.id} className="test-question text-sm">
            <div className="font-bold mb-2 break-words">
              {i + 1}. {q.text}{' '}
              <span className="text-xs text-gray-500 font-normal whitespace-nowrap">({q.points} b.)</span>
            </div>

            {(q.type === 'multiple_choice' || q.type === 'multiple_select') && (
              <div className="space-y-1 ml-4">
                {(q.options || []).map((opt, oIdx) => {
                  const isCorrect =
                    q.type === 'multiple_choice'
                      ? q.correct_index === oIdx
                      : (q.correct_indices || []).includes(oIdx);
                  return (
                    <div key={oIdx} className="flex items-start gap-2">
                      <div
                        className={`w-4 h-4 mt-0.5 flex-none border border-black flex items-center justify-center ${
                          q.type === 'multiple_choice' ? 'rounded-full' : 'rounded-sm'
                        }`}
                      >
                        {showKey && isCorrect && (
                          <div
                            className={`w-2 h-2 bg-black ${
                              q.type === 'multiple_choice' ? 'rounded-full' : 'rounded-sm'
                            }`}
                          />
                        )}
                      </div>
                      <span
                        className={`break-words ${
                          showKey && isCorrect ? 'font-bold text-blue-700 print:text-black' : ''
                        }`}
                      >
                        {String.fromCharCode(65 + oIdx)}) {opt}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {q.type === 'true_false' && (
              <div className="space-y-1 ml-4">
                {['Pravda', 'Nepravda'].map((opt, oIdx) => (
                  <div key={oIdx} className="flex items-center gap-2">
                    <div className="w-4 h-4 flex-none border border-black rounded-full flex items-center justify-center">
                      {showKey && tfIdx === oIdx && <div className="w-2 h-2 bg-black rounded-full" />}
                    </div>
                    <span className={showKey && tfIdx === oIdx ? 'font-bold text-blue-700 print:text-black' : ''}>
                      {opt}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {q.type === 'short_answer' && (
              <div className="mt-3">
                {showKey ? (
                  <div className="text-blue-700 font-bold border-b border-blue-700 print:text-black print:border-black inline-block min-w-[200px] pb-1 break-words">
                    Klíč: {q.correct_answer}
                  </div>
                ) : (
                  <div className="answer-line border-b border-black w-full mt-6" />
                )}
              </div>
            )}

            {q.type === 'open_ended' && (
              <div className="mt-3">
                {showKey ? (
                  <div className="text-blue-800 border border-blue-700 print:text-black print:border-black p-3 rounded bg-blue-50 print:bg-transparent text-xs whitespace-pre-wrap break-words">
                    <span className="font-bold">Očekávaný klíč / rubrika:</span>
                    <br />
                    {q.correct_answer}
                  </div>
                ) : (
                  <div className="w-full mt-4 space-y-6">
                    {[0, 1, 2, 3].map((n) => (
                      <div key={n} className="answer-line border-b border-black w-full" />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {questions.length === 0 && (
        <div className="italic text-gray-500">
          Tento test neobsahuje žádné otázky. Přidejte je v Návrháři testů.
        </div>
      )}
    </div>

    {doc.sources && doc.sources.length > 0 && (
      <div className="test-sources mt-8 pt-3 border-t border-gray-400 text-[10px] text-gray-600">
        <span className="font-bold">Zdroje: </span>
        {doc.sources.map((s, i) => (
          <span key={i}>
            {i > 0 && '; '}
            {s.title}
            {s.locator ? `, ${s.locator}` : ''}
          </span>
        ))}
      </div>
    )}
  </div>
);

export const TestViewer: React.FC<TestViewerProps> = ({ document: doc }) => {
  const [showKey, setShowKey] = useState(false);
  const [showPrintConfirm, setShowPrintConfirm] = useState(false);
  const questions = doc.quiz_bank || [];
  const totalPoints = questions.reduce((acc, q) => acc + (q.points || 1), 0);

  // Kontejner, do kterého se vykresluje tisková verze. Na obrazovce je skrytý.
  const printHost = useMemo(() => {
    if (typeof window === 'undefined') return null;
    let el = window.document.getElementById('print-area');
    if (!el) {
      el = window.document.createElement('div');
      el.id = 'print-area';
      window.document.body.appendChild(el);
    }
    return el;
  }, []);

  // Dokud je náhled testu na obrazovce, tiskne se výhradně arch testu.
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.add('print-only-sheet');
    return () => root.classList.remove('print-only-sheet');
  }, []);

  const handlePrint = () => {
    if (showKey) {
      setShowPrintConfirm(true);
      return;
    }
    window.print();
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-surface-2)] rounded-xl overflow-hidden border border-[var(--border-subtle)]">
      <div
        className="flex-none p-4 flex items-center justify-between gap-3 border-b"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
      >
        <h3
          className="text-sm font-bold flex items-center gap-2"
          style={{ color: 'var(--text-primary)' }}
        >
          <FileText className="w-4 h-4 text-[var(--primary)]" /> Náhled testu (A4)
          <span className="badge tabular-nums">{questions.length} otázek · {totalPoints} b.</span>
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowKey(!showKey)}
            className="btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            {showKey ? (
              <>
                <EyeOff className="w-4 h-4" /> Skrýt klíč
              </>
            ) : (
              <>
                <Eye className="w-4 h-4" /> Zobrazit klíč
              </>
            )}
          </button>
          <button
            onClick={handlePrint}
            className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Tisk / PDF
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-8 flex justify-center">
        <TestSheet
          document={doc}
          questions={questions}
          totalPoints={totalPoints}
          showKey={showKey}
        />
      </div>

      {showPrintConfirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Potvrzení tisku s klíčem"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-[var(--shadow-lg)]">
            <h4 className="text-base font-bold text-[var(--text-primary)]">Tisknout test včetně klíče?</h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Máte zapnuté zobrazení správných odpovědí. Studenti by při rozdání této verze viděli řešení.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPrintConfirm(false)}
                className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
              >
                Zrušit
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowKey(false);
                  setShowPrintConfirm(false);
                  setTimeout(() => window.print(), 50);
                }}
                className="btn-secondary px-3 py-1.5 text-xs border-[var(--success)]/45 text-[var(--success)] cursor-pointer"
              >
                Skrýt klíč a tisknout
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPrintConfirm(false);
                  window.print();
                }}
                className="btn-primary px-3 py-1.5 text-xs cursor-pointer"
              >
                Tisknout s klíčem
              </button>
            </div>
          </div>
        </div>
      )}

      {printHost &&
        createPortal(
          <TestSheet
            document={doc}
            questions={questions}
            totalPoints={totalPoints}
            showKey={showKey}
            forPrint
          />,
          printHost
        )}
    </div>
  );
};
