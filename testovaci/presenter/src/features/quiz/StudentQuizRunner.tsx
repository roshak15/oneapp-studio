import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Clock,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Award,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCheck,
  Printer,
  Sparkles,
} from 'lucide-react';
import type { StudyDocument } from '../../core/types/document';
import { fireConfetti } from '../../shared/ui/confetti';

interface StudentQuizRunnerProps {
  document: StudyDocument;
  onExit?: () => void;
}

interface Incident {
  time: string;
  reason: string;
}

export const StudentQuizRunner: React.FC<StudentQuizRunnerProps> = ({ document: doc, onExit }) => {
  const rawQuestions = React.useMemo(() => doc.quiz_bank || [], [doc.quiz_bank]);

  // Quiz lifecycle phase: 'intro' | 'active' | 'finished'
  const [phase, setPhase] = useState<'intro' | 'active' | 'finished'>('intro');
  const [currentIdx, setCurrentIdx] = useState(0);

  // User answers: key is question id, value is student's choice
  const [answers, setAnswers] = useState<Record<string, number | number[] | string>>({});

  // Timer: default 15 minutes (900 seconds)
  const defaultDurationSeconds = Math.max(300, rawQuestions.length * 90);
  const [timeLeft, setTimeLeft] = useState(defaultDurationSeconds);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Anti-cheat tracking
  const [strictAntiCheat, setStrictAntiCheat] = useState(true);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isDisqualified, setIsDisqualified] = useState(false);
  const [disqualificationReason, setDisqualificationReason] = useState<string | null>(null);

  // Review mode filter: all vs mistakes only
  const [reviewFilter, setReviewFilter] = useState<'all' | 'mistakes'>('all');

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Anti-cheat Incident Handler
  const handleViolation = useCallback(
    (reason: string) => {
      const now = new Date().toLocaleTimeString('cs-CZ');
      setIncidents((prev) => [...prev, { time: now, reason }]);

      if (strictAntiCheat && phase === 'active') {
        setIsDisqualified(true);
        setDisqualificationReason(reason);
        setPhase('finished');
        setIsTimerRunning(false);
      }
    },
    [strictAntiCheat, phase]
  );

  // Anti-cheat Event Listeners
  useEffect(() => {
    if (phase !== 'active') return;

    const handleVisibilityChange = () => {
      if (window.document.visibilityState === 'hidden') {
        handleViolation('Přepnutí záložky nebo minimalizace prohlížeče');
      }
    };

    const handleWindowBlur = () => {
      handleViolation('Ztráta fokusu okna (přepnutí do jiné aplikace / plovoucí okno)');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase())) ||
        (e.metaKey && e.altKey && e.key.toLowerCase() === 'i')
      ) {
        e.preventDefault();
        handleViolation('Pokus o otevření vývojářských nástrojů');
      }
    };

    window.document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [phase, handleViolation]);

  // Timer Tick
  useEffect(() => {
    if (!isTimerRunning) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          setIsTimerRunning(false);
          setPhase('finished');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimerRunning]);

  const startQuiz = () => {
    setPhase('active');
    setCurrentIdx(0);
    setAnswers({});
    setTimeLeft(defaultDurationSeconds);
    setIsTimerRunning(true);
    setIncidents([]);
    setIsDisqualified(false);
    setDisqualificationReason(null);
  };

  const finishQuiz = () => {
    setIsTimerRunning(false);
    setPhase('finished');
    if (!isDisqualified) {
      fireConfetti();
    }
  };

  // Answer change handlers
  const handleSelectOption = (qId: string, optIdx: number) => {
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleToggleMultipleSelect = (qId: string, optIdx: number) => {
    const current: number[] = Array.isArray(answers[qId]) ? answers[qId] : [];
    const next = current.includes(optIdx) ? current.filter((i) => i !== optIdx) : [...current, optIdx];
    setAnswers((prev) => ({ ...prev, [qId]: next }));
  };

  const handleTextAnswerChange = (qId: string, text: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: text }));
  };

  // Evaluation & Scoring Logic
  const evaluation = React.useMemo(() => {
    const questionResults = rawQuestions.map((q) => {
      const qPoints = q.points || 1;
      const userAns = answers[q.id];
      let isCorrect = false;

      if (q.type === 'multiple_choice') {
        const target = q.correct_index ?? 0;
        isCorrect = userAns === target;
      } else if (q.type === 'multiple_select') {
        const correctSet = new Set(Array.isArray(q.correct_indices) ? q.correct_indices : [0]);
        const userSet = new Set(Array.isArray(userAns) ? userAns : []);
        isCorrect = correctSet.size === userSet.size && [...correctSet].every((x) => userSet.has(x));
      } else if (q.type === 'true_false') {
        if (userAns === undefined || userAns === null || userAns === '') {
          isCorrect = false;
        } else {
          const correctVal =
            typeof q.correct_index === 'number'
              ? q.correct_index === 0
              : ['true', 'pravda', 'ano', '1'].includes(String(q.correct_answer || '').toLowerCase());
          const userVal =
            typeof userAns === 'number' ? userAns === 0 : ['true', 'pravda', 'ano', '1'].includes(String(userAns).toLowerCase());
          isCorrect = userVal === correctVal;
        }
      } else if (q.type === 'short_answer') {
        const expected = String(q.correct_answer || '').trim().toLowerCase();
        const actual = String(userAns || '').trim().toLowerCase();
        isCorrect = expected.length > 0 && expected === actual;
      } else if (q.type === 'open_ended') {
        // Open ended is self-reviewed; if user filled at least 15 chars, award full points
        isCorrect = String(userAns || '').trim().length >= 15;
      }

      return {
        question: q,
        userAnswer: userAns,
        isCorrect,
        earnedPoints: isCorrect ? qPoints : 0,
        maxPoints: qPoints,
      };
    });

    const earnedPoints = questionResults.reduce((sum, r) => sum + r.earnedPoints, 0);
    const maxPoints = questionResults.reduce((sum, r) => sum + r.maxPoints, 0);

    const percent = maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0;

    // Czech grading scale: 1 (>=91%), 2 (>=75%), 3 (>=58%), 4 (>=41%), 5 (<41%)
    let grade = 5;
    if (percent >= 91) grade = 1;
    else if (percent >= 75) grade = 2;
    else if (percent >= 58) grade = 3;
    else if (percent >= 41) grade = 4;

    const gradeLabels: Record<number, string> = {
      1: 'Výborně (1)',
      2: 'Chvalitebně (2)',
      3: 'Dobře (3)',
      4: 'Dostatečně (4)',
      5: 'Nedostatečně (5)',
    };

    return {
      earnedPoints,
      maxPoints,
      percent,
      grade: isDisqualified ? 5 : grade,
      gradeLabel: isDisqualified ? 'Diskvalifikace (5)' : gradeLabels[grade],
      results: questionResults,
    };
  }, [rawQuestions, answers, isDisqualified]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // If there are no questions
  if (rawQuestions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-500 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-[var(--text-primary)]">Tento materiál nemá žádné testové otázky</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Vraťte se do Studia materiálů nebo Universal Ingest Hubu a vložte či vygenerujte otázky.
        </p>
        {onExit && (
          <button onClick={onExit} className="btn-primary px-5 py-2 text-xs">
            Přejít do Studia
          </button>
        )}
      </div>
    );
  }

  // INTRO PHASE
  if (phase === 'intro') {
    return (
      <div className="max-w-2xl mx-auto py-12 px-6 space-y-6">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 shadow-xl text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-[#1674bb]/10 text-[#1674bb] mx-auto flex items-center justify-center">
            <FileCheck className="w-8 h-8" />
          </div>

          <div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#1674bb]/10 text-[#1674bb] border border-[#1674bb]/20">
              Studentský testovací portál SPŠE
            </span>
            <h2 className="text-2xl font-black mt-3 text-[var(--text-primary)]">
              {doc.title || 'Ověřovací test znalostí'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Předmět: <strong>{doc.subject}</strong> · Cílová třída: <strong>{doc.targetClass || 'IT'}</strong>
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs">
            <div>
              <div className="text-[var(--text-muted)] text-[11px]">Počet otázek</div>
              <div className="font-bold text-base text-[var(--text-primary)] mt-0.5">{rawQuestions.length}</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)] text-[11px]">Časový limit</div>
              <div className="font-bold text-base text-[var(--text-primary)] mt-0.5">
                {Math.round(defaultDurationSeconds / 60)} min
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)] text-[11px]">Max. bodů</div>
              <div className="font-bold text-base text-[var(--text-primary)] mt-0.5">
                {rawQuestions.reduce((a, b) => a + (b.points || 1), 0)} b.
              </div>
            </div>
          </div>

          {/* Anti-cheat Options */}
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 text-left text-xs space-y-2">
            <div className="flex items-center gap-2 font-bold text-amber-500">
              <ShieldAlert className="w-4 h-4" />
              <span>Anti-Cheat Ochrana integrity testu</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              Během testu je monitorováno opuštění okna prohlížeče, přepnutí záložek a pokus o otevření vývojářských
              nástrojů.
            </p>
            <label className="flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={strictAntiCheat}
                onChange={(e) => setStrictAntiCheat(e.target.checked)}
                className="w-4 h-4 rounded accent-[#1674bb] cursor-pointer"
              />
              <span className="font-semibold text-[var(--text-primary)]">
                Striktní režim (okamžitá diskvalifikace při přepnutí záložky)
              </span>
            </label>
          </div>

          <button
            onClick={startQuiz}
            className="btn-primary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#1674bb]/25 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" /> Zahájit test
          </button>
        </div>
      </div>
    );
  }

  // ACTIVE TEST TAKING PHASE
  if (phase === 'active') {
    const currentQ = rawQuestions[currentIdx];
    const totalQ = rawQuestions.length;
    const progressPercent = Math.round(((currentIdx + 1) / totalQ) * 100);

    return (
      <div className="max-w-3xl mx-auto py-8 px-6 space-y-6">
        {/* Top Floating Control Bar */}
        <div className="flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-md">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              Otázka {currentIdx + 1} z {totalQ}
            </span>
            <div className="w-32 h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
              <div
                className="h-full bg-[#1674bb] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Countdown Timer with Warning Colors */}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl font-mono text-xs font-bold ${
              timeLeft < 120
                ? 'bg-red-500/10 text-red-500 border border-red-500/30 animate-pulse'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(timeLeft)}</span>
          </div>

          <button
            onClick={() => {
              if (window.confirm('Opravdu chcete odevzdat test a ukončit pokus?')) {
                finishQuiz();
              }
            }}
            className="btn-secondary px-3 py-1 text-xs font-bold text-red-500 hover:bg-red-500/10 border-red-500/20"
          >
            Odevzdat test
          </button>
        </div>

        {/* Question Card */}
        <div className="p-6 md:p-8 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-lg space-y-6">
          <div className="flex items-start justify-between gap-4">
            <h3 className="text-base md:text-lg font-bold text-[var(--text-primary)] leading-snug">
              {currentIdx + 1}. {currentQ.text}
            </h3>
            <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-[#1674bb]/10 text-[#1674bb] shrink-0">
              {currentQ.points || 1} b.
            </span>
          </div>

          {/* MULTIPLE CHOICE (Radio buttons) */}
          {currentQ.type === 'multiple_choice' && (
            <div className="space-y-2.5">
              {(currentQ.options || []).map((opt, oIdx) => {
                const isSelected = answers[currentQ.id] === oIdx;
                return (
                  <button
                    key={oIdx}
                    onClick={() => handleSelectOption(currentQ.id, oIdx)}
                    className={`w-full p-4 rounded-xl text-left text-xs md:text-sm font-medium flex items-center gap-3 border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#1674bb] bg-[#1674bb]/10 text-[#1674bb] ring-2 ring-[#1674bb]/20 font-bold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected ? 'border-[#1674bb] bg-[#1674bb]' : 'border-[var(--border-default)]'
                      }`}
                    >
                      {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                    <span>
                      <strong className="mr-2 font-mono">{String.fromCharCode(65 + oIdx)})</strong>
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* MULTIPLE SELECT (Checkboxes) */}
          {currentQ.type === 'multiple_select' && (
            <div className="space-y-2.5">
              <p className="text-[11px] text-[var(--text-muted)] italic">
                (Vyberte všechny správné možnosti)
              </p>
              {(currentQ.options || []).map((opt, oIdx) => {
                const rawAns = answers[currentQ.id];
                const currentSelected = Array.isArray(rawAns) ? rawAns : [];
                const isSelected = currentSelected.includes(oIdx);
                return (
                  <button
                    key={oIdx}
                    onClick={() => handleToggleMultipleSelect(currentQ.id, oIdx)}
                    className={`w-full p-4 rounded-xl text-left text-xs md:text-sm font-medium flex items-center gap-3 border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#1674bb] bg-[#1674bb]/10 text-[#1674bb] ring-2 ring-[#1674bb]/20 font-bold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        isSelected ? 'border-[#1674bb] bg-[#1674bb]' : 'border-[var(--border-default)]'
                      }`}
                    >
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                    </div>
                    <span>
                      <strong className="mr-2 font-mono">{String.fromCharCode(65 + oIdx)})</strong>
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* TRUE / FALSE */}
          {currentQ.type === 'true_false' && (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Pravda (True)', val: 0 },
                { label: 'Nepravda (False)', val: 1 },
              ].map((tf) => {
                const isSelected = answers[currentQ.id] === tf.val;
                return (
                  <button
                    key={tf.val}
                    onClick={() => handleSelectOption(currentQ.id, tf.val)}
                    className={`p-4 rounded-xl text-center text-sm font-bold border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#1674bb] bg-[#1674bb]/10 text-[#1674bb] ring-2 ring-[#1674bb]/20'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* SHORT ANSWER */}
          {currentQ.type === 'short_answer' && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--text-muted)]">Vaše textová odpověď:</label>
              <input
                type="text"
                value={typeof answers[currentQ.id] === 'string' ? (answers[currentQ.id] as string) : ''}
                onChange={(e) => handleTextAnswerChange(currentQ.id, e.target.value)}
                placeholder="Zadejte přesnou odpověď / příkaz..."
                className="w-full p-3.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs md:text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[#1674bb]"
              />
            </div>
          )}

          {/* OPEN ENDED */}
          {currentQ.type === 'open_ended' && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--text-muted)]">
                Rozepište odpověď / řešení vlastními slovy:
              </label>
              <textarea
                value={typeof answers[currentQ.id] === 'string' ? (answers[currentQ.id] as string) : ''}
                onChange={(e) => handleTextAnswerChange(currentQ.id, e.target.value)}
                rows={4}
                placeholder="Popište podrobně postup nebo vysvětlení..."
                className="w-full p-3.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs md:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#1674bb]"
              />
            </div>
          )}

          {/* Navigation Controls */}
          <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
            <button
              onClick={() => setCurrentIdx((p) => Math.max(0, p - 1))}
              disabled={currentIdx === 0}
              className="btn-secondary px-4 py-2 text-xs flex items-center gap-1 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" /> Předchozí
            </button>

            {currentIdx < totalQ - 1 ? (
              <button
                onClick={() => setCurrentIdx((p) => Math.min(totalQ - 1, p + 1))}
                className="btn-primary px-5 py-2 text-xs font-bold flex items-center gap-1"
              >
                Další <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={finishQuiz}
                className="px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow"
              >
                Dokončit a odevzdat test
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // FINISHED / RESULTS PHASE
  return (
    <div className="max-w-3xl mx-auto py-8 px-6 space-y-6">
      {/* Result Card Banner */}
      <div
        className={`p-8 rounded-2xl border text-center space-y-4 shadow-xl ${
          isDisqualified
            ? 'border-red-500/40 bg-red-500/10'
            : evaluation.grade <= 2
            ? 'border-emerald-500/40 bg-emerald-500/5'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
        }`}
      >
        <div
          className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
            isDisqualified
              ? 'bg-red-500 text-white'
              : evaluation.grade <= 2
              ? 'bg-emerald-500 text-white'
              : 'bg-[#1674bb] text-white'
          }`}
        >
          {isDisqualified ? <ShieldAlert className="w-8 h-8" /> : <Award className="w-8 h-8" />}
        </div>

        <div>
          <h2 className="text-2xl font-black text-[var(--text-primary)]">
            {isDisqualified ? 'DISKVALIFIKACE PRO PODVÁDĚNÍ' : 'VÝSLEDKOVÁ LISTINA TESTU'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {doc.title} · {doc.subject}
          </p>
        </div>

        {isDisqualified && (
          <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-xs text-red-400 font-semibold max-w-md mx-auto">
            Důvod porušení pravidel: {disqualificationReason || 'Opuštění okna testu'}
          </div>
        )}

        {incidents.length > 0 && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-left max-w-md mx-auto space-y-1">
            <div className="font-bold text-red-500 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" /> Záznam incidentů ({incidents.length}):
            </div>
            {incidents.map((inc, i) => (
              <div key={i} className="text-[11px] text-[var(--text-secondary)]">
                <span className="font-mono text-red-400">{inc.time}</span>: {inc.reason}
              </div>
            ))}
          </div>
        )}

        {/* Score Grid */}
        <div className="grid grid-cols-3 gap-4 max-w-md mx-auto p-4 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Dosažené body</div>
            <div className="text-lg font-black text-[var(--text-primary)] mt-0.5">
              {evaluation.earnedPoints} / {evaluation.maxPoints}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Úspěšnost</div>
            <div className="text-lg font-black text-[#1674bb] mt-0.5">{evaluation.percent} %</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Výsledná známka</div>
            <div
              className={`text-lg font-black mt-0.5 ${
                evaluation.grade === 1
                  ? 'text-emerald-500'
                  : evaluation.grade === 5
                  ? 'text-red-500'
                  : 'text-amber-500'
              }`}
            >
              {evaluation.grade}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={startQuiz}
            className="btn-secondary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Vyzkoušet test znovu
          </button>
          <button
            onClick={() => window.print()}
            className="btn-secondary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Vytisknout protokol
          </button>
          {onExit && (
            <button onClick={onExit} className="btn-primary px-4 py-2 text-xs font-bold">
              Zpět do Studia
            </button>
          )}
        </div>
      </div>

      {/* Review Questions Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#1674bb]" />
            Podrobný rozbor odpovědí a vysvětlení
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => setReviewFilter('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                reviewFilter === 'all'
                  ? 'bg-[#1674bb] text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              Všechny ({evaluation.results.length})
            </button>
            <button
              onClick={() => setReviewFilter('mistakes')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                reviewFilter === 'mistakes'
                  ? 'bg-red-500 text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              Jen chyby ({evaluation.results.filter((r) => !r.isCorrect).length})
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {evaluation.results
            .filter((r) => (reviewFilter === 'mistakes' ? !r.isCorrect : true))
            .map((res, i) => {
              const q = res.question;
              return (
                <div
                  key={q.id}
                  className={`p-5 rounded-xl border bg-[var(--bg-surface)] space-y-3 transition-all ${
                    res.isCorrect ? 'border-emerald-500/30' : 'border-red-500/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {res.isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <h4 className="text-sm font-bold text-[var(--text-primary)]">
                          {i + 1}. {q.text}
                        </h4>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          Typ: {q.type} · Získáno: {res.earnedPoints} z {res.maxPoints} b.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Multiple Choice Options in Review */}
                  {q.type === 'multiple_choice' && (
                    <div className="space-y-1.5 ml-7 text-xs">
                      {(q.options || []).map((opt, oIdx) => {
                        const isStudentChoice = res.userAnswer === oIdx;
                        const isRightAnswer = q.correct_index === oIdx;
                        return (
                          <div
                            key={oIdx}
                            className={`p-2 rounded-lg flex items-center justify-between ${
                              isRightAnswer
                                ? 'bg-emerald-500/10 text-emerald-500 font-bold border border-emerald-500/20'
                                : isStudentChoice
                                ? 'bg-red-500/10 text-red-500 font-semibold border border-red-500/20'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            <span>
                              {String.fromCharCode(65 + oIdx)}) {opt}
                            </span>
                            {isRightAnswer && <span className="text-[10px]">Správné řešení</span>}
                            {isStudentChoice && !isRightAnswer && (
                              <span className="text-[10px]">Vaše volba</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Feedback explanation if provided */}
                  {q.feedback && (
                    <div className="ml-7 p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">Vysvětlení / Didaktický komentář:</strong>{' '}
                      {q.feedback}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
