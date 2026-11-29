import React, { useState } from 'react';
import { StudyDocument, QuizQuestion } from '../../core/types/document';
import type { QuizBank } from '../../core/types/content';
import { LectureDeck } from '../../core/types/presentation';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Braces,
  Sliders,
  RefreshCw,
  Info,
  Eraser,
  BookOpen,
} from 'lucide-react';
import { EditorHeader, EditorNote } from './EditorChrome';
import { JsonWorkbench } from './JsonWorkbench';
import {
  buildQuestionsPrompt,
  draftQuestionsFromTitles,
  normalizeQuestions,
  reviewToQuiz,
  JsonKind,
} from '../ingest/jsonSchema';
import { createId } from '../../core/utils/ids';
import { useNotifications } from '../../shared/ui/notifications';

interface TestEditorProps {
  document: StudyDocument;
  onUpdateDocument: (doc: StudyDocument) => void;
  deck?: LectureDeck;
}

export const TestEditor: React.FC<TestEditorProps> = ({
  document: doc,
  onUpdateDocument,
  deck,
}) => {
  const notifications = useNotifications();
  const questions = doc.quiz_bank || [];
  const [mode, setMode] = useState<'visual' | 'json'>('visual');
  const [jsonDraft, setJsonDraft] = useState<{ qbRef: StudyDocument['quiz_bank']; text: string } | null>(null);
  const jsonText =
    jsonDraft && jsonDraft.qbRef === doc.quiz_bank
      ? jsonDraft.text
      : JSON.stringify({ quiz_bank: doc.quiz_bank || [] }, null, 2);
  const setJsonText = (text: string) => setJsonDraft({ qbRef: doc.quiz_bank, text });
  const [confirmClear, setConfirmClear] = useState(false);

  const setQuestions = (next: QuizQuestion[]) => {
    onUpdateDocument({ ...doc, quiz_bank: next });
  };

  const quizSettings: QuizBank['settings'] = {
    shuffleQuestions: doc.quiz_settings?.shuffleQuestions ?? false,
    shuffleOptions: doc.quiz_settings?.shuffleOptions ?? false,
    antiCheatMode: doc.quiz_settings?.antiCheatMode ?? 'warn_threshold',
    maxBlurWarnings: doc.quiz_settings?.maxBlurWarnings ?? 3,
    timeLimitMinutes: doc.quiz_settings?.timeLimitMinutes,
    passingScorePercent: doc.quiz_settings?.passingScorePercent ?? 60,
  };

  const updateQuizSettings = (patch: Partial<QuizBank['settings']>) => {
    onUpdateDocument({
      ...doc,
      quiz_settings: { ...quizSettings, ...patch },
    });
  };

  const handleUpdateQuestion = (index: number, updates: Partial<QuizQuestion>) => {
    const newQ = [...questions];
    newQ[index] = { ...newQ[index], ...updates };
    setQuestions(newQ);
  };

  const handleAddQuestion = () => {
    setQuestions([
      ...questions,
      {
        id: createId('q'),
        text: 'Nová otázka...',
        type: 'multiple_choice',
        options: ['Odpověď A', 'Odpověď B', 'Odpověď C'],
        correct_index: 0,
        points: 1,
      },
    ]);
  };

  const handleDeleteQuestion = (index: number) => {
    setQuestions(questions.filter((_, i) => i !== index));
  };

  /* ---------- Načítání z jiných částí Studia ---------- */

  const handleFromSlides = () => {
    if (!deck || deck.slides.length === 0) {
      notifications.error('Prezentace zatím neobsahuje žádné snímky.');
      return;
    }
    const drafts = draftQuestionsFromTitles(
      deck.slides.map((s) => ({ title: s.title, bullets: s.content.bullet_points }))
    );
    const existingTexts = new Set(questions.map((q) => q.text.trim().toLowerCase()));
    const newItems = drafts.filter((d) => !existingTexts.has(d.text.trim().toLowerCase()));
    if (newItems.length === 0) {
      notifications.info('Všechny otázky ze snímků již v Bance úloh existují.');
      return;
    }
    setQuestions([...questions, ...newItems]);
    notifications.success(`Přidáno ${newItems.length} nových otázek ze snímků.`);
  };

  const handleFromSections = () => {
    if (!doc.sections || doc.sections.length === 0) {
      notifications.error('Výpisky zatím neobsahují žádné kapitoly.');
      return;
    }
    const drafts = draftQuestionsFromTitles(
      doc.sections.map((s) => ({ title: s.title, bullets: s.bullet_points }))
    );
    const existingTexts = new Set(questions.map((q) => q.text.trim().toLowerCase()));
    const newItems = drafts.filter((d) => !existingTexts.has(d.text.trim().toLowerCase()));
    if (newItems.length === 0) {
      notifications.info('Všechny otázky z výpisků již v Bance úloh existují.');
      return;
    }
    setQuestions([...questions, ...newItems]);
    notifications.success(`Přidáno ${newItems.length} nových otázek z výpisků.`);
  };

  const handleFromReview = () => {
    const rq = doc.review_questions || [];
    if (rq.length === 0) {
      notifications.error('Ve Výpiscích nejsou žádné kontrolní otázky.');
      return;
    }
    const existingTexts = new Set(questions.map((q) => q.text.trim().toLowerCase()));
    const mapped = reviewToQuiz(rq);
    const newItems = mapped.filter((d) => !existingTexts.has(d.text.trim().toLowerCase()));
    if (newItems.length === 0) {
      notifications.info('Všechny kontrolní otázky již v Bance úloh existují.');
      return;
    }
    setQuestions([...questions, ...newItems]);
    notifications.success(`Převzato ${newItems.length} nových otázek.`);
  };

  const handleClear = () => {
    if (questions.length === 0) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setQuestions([]);
    setConfirmClear(false);
    notifications.info('Všechny úlohy byly z banky odstraněny.');
  };

  /* ---------- JSON ---------- */

  const applyJson = (parsed: unknown, kind: JsonKind, merge: boolean) => {
    const incoming = normalizeQuestions(parsed);
    if (incoming.length === 0) {
      if (kind === 'deck') {
        return {
          ok: false,
          message:
            'Tohle je JSON prezentace — otázky v něm nejsou. Použij tlačítko „Načíst ze snímků“, nebo vlož JSON s polem "quiz_bank".',
        };
      }
      return {
        ok: false,
        message:
          'Nenašel jsem žádné otázky. Očekávám pole otázek, nebo objekt s klíčem "quiz_bank" / "questions".',
      };
    }
    const next = merge ? [...questions, ...incoming] : incoming;
    setQuestions(next);
    return {
      ok: true,
      message: merge
        ? `Přidáno ${incoming.length} úloh — banka jich má nyní ${next.length}.`
        : `Banka úloh nahrazena — načteno ${incoming.length} úloh.`,
    };
  };

  const totalPoints = questions.reduce((a, q) => a + (q.points || 1), 0);

  return (
    <div className="h-full flex flex-col panel overflow-hidden">
      <EditorHeader
        icon={<CheckCircle2 className="w-4 h-4" />}
        title="Návrhář testů — Banka úloh"
        meta={`${questions.length} úloh · ${totalPoints} b.`}
        modes={[
          { key: 'visual', label: 'Vizuální', icon: <Sliders className="w-3.5 h-3.5" /> },
          { key: 'json', label: 'JSON', icon: <Braces className="w-3.5 h-3.5" /> },
        ]}
        activeMode={mode}
        onModeChange={(k) => {
          setMode(k as 'visual' | 'json');
          if (k === 'json') setJsonText(JSON.stringify({ quiz_bank: questions }, null, 2));
        }}
        actions={
          <>
            <button
              onClick={handleFromSlides}
              className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-xs"
              title="Vytvoří koncept úlohy ke každému snímku prezentace"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Načíst ze snímků
            </button>
            <button
              onClick={handleFromSections}
              className="btn-secondary flex items-center gap-1.5 px-2.5 py-1 text-xs"
              title="Vytvoří koncept úlohy ke každé kapitole výpisků"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Načíst z výpisků
            </button>
          </>
        }
      />

      {mode === 'visual' ? (
        <>
          <EditorNote icon={<Info className="w-3.5 h-3.5" />}>
            <strong>Banka úloh</strong> je zásobník testových otázek s bodováním a klíčem — z něj se
            skládá písemný test v náhledu vpravo a export do Moodle / Google Forms. Je to něco jiného
            než <strong>Kontrolní otázky</strong> ve Výpiscích, které slouží k samostudiu na konci
            skript. Otázky sem dostaneš třemi způsoby: tlačítky „Načíst ze snímků / z výpisků“,
            ručně přes „Přidat úlohu“, nebo vložením JSON v záložce JSON.
          </EditorNote>

          <div className="px-4 pt-3 shrink-0">
            <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <label htmlFor="quiz-anticheat-mode" className="font-semibold text-[var(--text-secondary)]">
                  Anti-cheat:
                </label>
                <select
                  id="quiz-anticheat-mode"
                  aria-label="Režim anti-cheat"
                  value={quizSettings.antiCheatMode}
                  onChange={(e) =>
                    updateQuizSettings({
                      antiCheatMode: e.target.value as QuizBank['settings']['antiCheatMode'],
                    })
                  }
                  className="input-field px-2 py-1 text-xs"
                >
                  <option value="warn_threshold">Humánní (varování)</option>
                  <option value="strict">Striktní (okamžitá diskvalifikace)</option>
                  <option value="off">Vypnuto</option>
                </select>
              </div>
              {quizSettings.antiCheatMode === 'warn_threshold' && (
                <div className="flex items-center gap-1.5">
                  <label htmlFor="quiz-max-warnings" className="font-semibold text-[var(--text-secondary)]">
                    Max varování:
                  </label>
                  <input
                    id="quiz-max-warnings"
                    type="number"
                    min={1}
                    max={10}
                    value={quizSettings.maxBlurWarnings}
                    onChange={(e) =>
                      updateQuizSettings({
                        maxBlurWarnings: Math.max(1, Number(e.target.value) || 3),
                      })
                    }
                    className="input-field w-14 px-2 py-1 text-xs tabular-nums"
                  />
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <label htmlFor="quiz-time-limit" className="font-semibold text-[var(--text-secondary)]">
                  Limit (min):
                </label>
                <input
                  id="quiz-time-limit"
                  type="number"
                  min={0}
                  max={180}
                  placeholder="Auto"
                  value={quizSettings.timeLimitMinutes ?? ''}
                  onChange={(e) =>
                    updateQuizSettings({
                      timeLimitMinutes: e.target.value ? Math.max(1, Number(e.target.value)) : undefined,
                    })
                  }
                  className="input-field w-16 px-2 py-1 text-xs tabular-nums"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quizSettings.shuffleQuestions}
                  onChange={(e) => updateQuizSettings({ shuffleQuestions: e.target.checked })}
                />
                <span>Zamíchat otázky</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quizSettings.shuffleOptions}
                  onChange={(e) => updateQuizSettings({ shuffleOptions: e.target.checked })}
                />
                <span>Zamíchat možnosti</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(quizSettings.requireSchoolAuth)}
                  onChange={(e) =>
                    updateQuizSettings({
                      requireSchoolAuth: e.target.checked,
                      maxAttempts: e.target.checked
                        ? quizSettings.maxAttempts || 1
                        : quizSettings.maxAttempts,
                    })
                  }
                />
                <span>Zkouškový režim: vyžadovat @skolakrizik.cz</span>
              </label>
              {quizSettings.requireSchoolAuth && (
                <div className="flex items-center gap-1.5">
                  <label htmlFor="quiz-max-attempts" className="font-semibold text-[var(--text-secondary)]">
                    Max pokusů:
                  </label>
                  <input
                    id="quiz-max-attempts"
                    type="number"
                    min={1}
                    max={10}
                    value={quizSettings.maxAttempts ?? 1}
                    onChange={(e) =>
                      updateQuizSettings({
                        maxAttempts: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="input-field w-14 px-2 py-1 text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-4 pt-3 shrink-0">
            <button
              onClick={handleFromReview}
              className="btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5"
              title="Převede kontrolní otázky z Výpisků na otevřené úlohy"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Převzít kontrolní otázky ({doc.review_questions?.length || 0})
            </button>
            <button
              onClick={handleClear}
              className="btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5 text-[var(--error)]!"
            >
              <Eraser className="w-3.5 h-3.5" />
              {confirmClear ? 'Potvrdit smazání všech' : 'Vyprázdnit banku'}
            </button>
            {confirmClear && (
              <button
                onClick={() => setConfirmClear(false)}
                className="btn-ghost px-2 py-1.5 text-xs"
              >
                Zrušit
              </button>
            )}
            <button
              onClick={handleAddQuestion}
              className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Přidat úlohu
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {questions.map((q, qIdx) => (
              <div
                key={q.id}
                className="p-4 rounded-xl border bg-[var(--bg-surface)] border-[var(--border-default)]"
              >
                <div className="flex justify-between items-start mb-3">
                  <span
                    className="text-xs font-bold px-2 py-1 rounded-md bg-[var(--primary-highlight)] text-[var(--primary)] border border-[var(--primary)]/20 tabular-nums"
                  >
                    Úloha {qIdx + 1} ({q.points} b.)
                  </span>
                  <button
                    onClick={() => handleDeleteQuestion(qIdx)}
                    className="btn-ghost p-1 text-[var(--error)]!"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      className="block text-xs font-semibold mb-1 text-[var(--text-secondary)]"
                    >
                      Zadání úlohy
                    </label>
                    <textarea
                      value={q.text}
                      onChange={(e) => handleUpdateQuestion(qIdx, { text: e.target.value })}
                      className="input-field w-full px-3 py-2 text-xs h-16 resize-none"
                    />
                  </div>

                  <div className="flex gap-4">
                    <div className="flex-1">
                      <label
                        className="block text-xs font-semibold mb-1 text-[var(--text-secondary)]"
                      >
                        Typ
                      </label>
                      <select
                        value={q.type}
                        onChange={(e) => {
                          const type = e.target.value;
                          if (type === 'multiple_choice' || type === 'multiple_select' || type === 'true_false' || type === 'short_answer' || type === 'open_ended') {
                            const updates: Partial<QuizQuestion> = { type };
                            if (type === 'multiple_choice' || type === 'multiple_select') {
                              updates.options = (q.options && q.options.length > 0)
                                ? q.options
                                : ['Možnost A', 'Možnost B', 'Možnost C', 'Možnost D'];
                              if (type === 'multiple_choice' && (q.correct_index === undefined || q.correct_index >= updates.options.length)) {
                                updates.correct_index = 0;
                              }
                              if (type === 'multiple_select' && (!q.correct_indices || q.correct_indices.length === 0)) {
                                updates.correct_indices = [0];
                              }
                            } else if (type === 'true_false') {
                              if (q.correct_answer !== 'true' && q.correct_answer !== 'false') {
                                updates.correct_answer = 'true';
                              }
                            }
                            handleUpdateQuestion(qIdx, updates);
                          }
                        }}
                        className="input-field w-full px-2 py-1.5 text-xs"
                      >
                        <option value="multiple_choice">Jedna správná (ABCD)</option>
                        <option value="multiple_select">Více správných (Čtverečky)</option>
                        <option value="true_false">Pravda / Nepravda</option>
                        <option value="short_answer">Krátká odpověď (Slovo)</option>
                        <option value="open_ended">Otevřená otázka (Odstavec)</option>
                      </select>
                    </div>
                    <div className="w-24">
                      <label
                        className="block text-xs font-semibold mb-1 text-[var(--text-secondary)]"
                      >
                        Body
                      </label>
                      <input
                        type="number"
                        value={q.points}
                        onChange={(e) =>
                          handleUpdateQuestion(qIdx, { points: Number(e.target.value) })
                        }
                        className="input-field w-full px-2 py-1.5 text-xs tabular-nums"
                        min="1"
                      />
                    </div>
                  </div>

                  {(q.type === 'multiple_choice' || q.type === 'multiple_select') && (
                    <div
                      className="space-y-2 mt-2 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                    >
                      <label
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Možnosti{' '}
                        {q.type === 'multiple_select'
                          ? '(označte VŠECHNY správné)'
                          : '(označte JEDNU správnou)'}
                      </label>
                      {(q.options || ['Možnost A', 'Možnost B', 'Možnost C', 'Možnost D']).map(
                        (opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2">
                            {q.type === 'multiple_choice' ? (
                              <input
                                type="radio"
                                name={`correct-${q.id}`}
                                checked={q.correct_index === oIdx}
                                onChange={() => handleUpdateQuestion(qIdx, { correct_index: oIdx })}
                                className="w-4 h-4 cursor-pointer accent-[var(--primary)]"
                              />
                            ) : (
                              <input
                                type="checkbox"
                                checked={(q.correct_indices || []).includes(oIdx)}
                                onChange={(e) => {
                                  const current = q.correct_indices || [];
                                  handleUpdateQuestion(qIdx, {
                                    correct_indices: e.target.checked
                                      ? [...current, oIdx]
                                      : current.filter((i) => i !== oIdx),
                                  });
                                }}
                                className="w-4 h-4 cursor-pointer rounded accent-[var(--primary)]"
                              />
                            )}
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const newOpts = [...(q.options || ['', '', '', ''])];
                                newOpts[oIdx] = e.target.value;
                                handleUpdateQuestion(qIdx, { options: newOpts });
                              }}
                              className="input-field flex-1 px-2 py-1 text-xs"
                            />
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {(q.type === 'short_answer' || q.type === 'open_ended') && (
                    <div className="mt-2">
                      <label
                        className="block text-xs font-semibold mb-1 text-[var(--text-secondary)]"
                      >
                        {q.type === 'open_ended'
                          ? 'Vzorová odpověď / Klíč pro hodnocení'
                          : 'Správná odpověď (Klíč)'}
                      </label>
                      {q.type === 'open_ended' ? (
                        <textarea
                          value={q.correct_answer || ''}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, { correct_answer: e.target.value })
                          }
                          className="input-field w-full px-2 py-1.5 text-xs min-h-[80px] resize-none"
                        />
                      ) : (
                        <input
                          type="text"
                          value={q.correct_answer || ''}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, { correct_answer: e.target.value })
                          }
                          className="input-field w-full px-2 py-1.5 text-xs"
                        />
                      )}
                    </div>
                  )}

                  {q.type === 'true_false' && (
                    <div className="mt-2 flex items-center gap-4">
                      <label
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Správná odpověď:
                      </label>
                      <select
                        value={q.correct_index === 1 ? 'false' : 'true'}
                        onChange={(e) =>
                          handleUpdateQuestion(qIdx, {
                            correct_index: e.target.value === 'true' ? 0 : 1,
                          })
                        }
                        className="input-field px-2 py-1 text-xs"
                      >
                        <option value="true">Pravda</option>
                        <option value="false">Nepravda</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {questions.length === 0 && (
              <div
                className="text-center p-12 text-sm rounded-xl border border-dashed text-[var(--text-muted)] border-[var(--border-default)]"
              >
                Banka úloh je prázdná. Začni tlačítkem „Načíst ze snímků“, „Přidat úlohu“, nebo vlož
                JSON v záložce JSON.
              </div>
            )}
          </div>
        </>
      ) : (
        <JsonWorkbench
          title="JSON banky úloh"
          hint="Vlož otázky z NotebookLM / Gemini. Přijímám pole otázek i objekt s klíčem „quiz_bank“ nebo „questions“."
          value={jsonText}
          onChange={setJsonText}
          onApply={(parsed, kind) => applyJson(parsed, kind, false)}
          applyLabel="Aplikovat JSON"
          onMerge={(parsed, kind) => applyJson(parsed, kind, true)}
          mergeLabel="Přidat úlohy"
          promptText={buildQuestionsPrompt(doc.title, doc.subject)}
          promptLabel="Kopírovat prompt pro otázky"
          downloadName={`banka-uloh-${slug(doc.title)}.json`}
          acceptedKinds={['questions', 'bundle', 'document']}
          placeholder={'{\n  "quiz_bank": [\n    {\n      "text": "Zadání otázky",\n      "type": "multiple_choice",\n      "options": ["A", "B", "C", "D"],\n      "correct_index": 0,\n      "points": 1\n    }\n  ]\n}'}
        />
      )}
    </div>
  );
};

function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}
