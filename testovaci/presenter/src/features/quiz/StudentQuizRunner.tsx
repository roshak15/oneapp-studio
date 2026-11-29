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
  Loader2,
} from 'lucide-react';
import type { StudyDocument } from '../../core/types/document';
import { legacyQuizQuestionToCanonical } from '../../core/types/legacy';
import { fireConfetti } from '../../shared/ui/confetti';
import {
  resolveAntiCheatSettings,
  evaluateBlurEpisodeReturn,
  evaluateImmediateViolation,
  type AntiCheatIncident,
  type AntiCheatMode,
} from './antiCheat';
import type { PublicQuizPayload, PublicQuizQuestion, QuizReviewItem } from './quizPayload';
import {
  getOrCreateStudentSessionId,
  gradeQuizLocally,
  prepareStudentQuizSession,
  type ClientQuizSubmission,
  type GradedQuizResult,
} from './quizGradingService';

interface StudentQuizRunnerProps {
  document?: StudyDocument;
  quizPayload?: PublicQuizPayload;
  gradedMode?: boolean;
  onSubmitAttempt?: (submission: ClientQuizSubmission) => Promise<GradedQuizResult>;
  initialStudentName?: string;
  onExit?: () => void;
}

function formatAnswerLabel(
  type: PublicQuizQuestion['type'],
  value: number | number[] | string | undefined,
  options?: string[]
): string {
  if (value === undefined || value === null || value === '') return 'Bez odpovědi';
  if (type === 'multiple_choice' && typeof value === 'number') {
    const optText = options?.[value];
    return optText !== undefined
      ? `${String.fromCharCode(65 + value)}) ${optText}`
      : String(value);
  }
  if (type === 'multiple_select' && Array.isArray(value)) {
    if (value.length === 0) return 'Nic nevybráno';
    return value
      .map((idx) => {
        const optText = options?.[idx];
        return optText !== undefined ? `${String.fromCharCode(65 + idx)}) ${optText}` : String(idx);
      })
      .join(', ');
  }
  if (type === 'true_false') {
    const isTrue =
      typeof value === 'number'
        ? value === 0
        : ['true', 'pravda', 'ano', '1'].includes(String(value).trim().toLowerCase());
    return isTrue ? 'Pravda (True)' : 'Nepravda (False)';
  }
  return String(value);
}

export const StudentQuizRunner: React.FC<StudentQuizRunnerProps> = ({
  document: doc,
  quizPayload,
  gradedMode = false,
  onSubmitAttempt,
  initialStudentName = '',
  onExit,
}) => {
  const effectiveTitle = quizPayload?.title || doc?.title || 'Ověřovací test znalostí';
  const effectiveSubject = quizPayload?.subject || doc?.subject || 'Informační technologie';
  const effectiveClass = quizPayload?.targetClass || doc?.targetClass || 'IT';
  const effectiveSettings = React.useMemo(
    () => quizPayload?.settings || doc?.quiz_settings,
    [quizPayload?.settings, doc?.quiz_settings]
  );

  const basePublicQuestions = React.useMemo<PublicQuizQuestion[]>(() => {
    if (quizPayload?.questions) {
      return quizPayload.questions;
    }
    return (doc?.quiz_bank || []).map((q, idx) => ({
      id: q.id,
      order: idx,
      type: q.type,
      prompt: q.text,
      ...(q.code_snippet ? { codeSnippet: q.code_snippet } : {}),
      ...(q.options ? { options: [...q.options] } : {}),
      points: q.points || 1,
    }));
  }, [quizPayload, doc]);

  const canonicalQuestions = React.useMemo(() => {
    return (doc?.quiz_bank || []).map((q, idx) => legacyQuizQuestionToCanonical(q, idx));
  }, [doc]);

  const initialAntiCheat = React.useMemo(
    () => resolveAntiCheatSettings(effectiveSettings),
    [effectiveSettings]
  );

  const [phase, setPhase] = useState<'intro' | 'active' | 'finished'>('intro');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [shuffledSessionQuestions, setShuffledSessionQuestions] = useState<
    PublicQuizQuestion[] | null
  >(null);
  const sessionQuestions = shuffledSessionQuestions ?? basePublicQuestions;
  const [optionOrders, setOptionOrders] = useState<Record<string, number[]>>({});

  // Student identity (for zero-auth graded mode)
  const [studentName, setStudentName] = useState(initialStudentName);
  const [studentClass, setStudentClass] = useState('');

  // User answers: key is question id
  const [answers, setAnswers] = useState<Record<string, number | number[] | string>>({});

  const defaultDurationSeconds =
    effectiveSettings?.timeLimitMinutes && effectiveSettings.timeLimitMinutes > 0
      ? Math.round(effectiveSettings.timeLimitMinutes * 60)
      : Math.max(300, basePublicQuestions.length * 90);
  const [timeLeft, setTimeLeft] = useState(defaultDurationSeconds);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Humane anti-cheat tracking
  const [antiCheatMode, setAntiCheatMode] = useState<AntiCheatMode>(initialAntiCheat.antiCheatMode);
  const maxBlurWarnings = initialAntiCheat.maxBlurWarnings;
  const graceMs = initialAntiCheat.graceMs;
  const [warningCount, setWarningCount] = useState(0);
  const [activeWarningBanner, setActiveWarningBanner] = useState<string | null>(null);
  const [incidents, setIncidents] = useState<AntiCheatIncident[]>([]);
  const [isDisqualified, setIsDisqualified] = useState(false);
  const [disqualificationReason, setDisqualificationReason] = useState<string | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [gradedResult, setGradedResult] = useState<GradedQuizResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'mistakes'>('all');

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtMsRef = useRef<number>(0);
  const warningCountRef = useRef(0);
  const answersRef = useRef(answers);
  const optionOrdersRef = useRef(optionOrders);
  const incidentsRef = useRef(incidents);
  const timeLeftRef = useRef(timeLeft);
  const isSubmittingRef = useRef(false);
  const hasSubmittedRef = useRef(false);

  useEffect(() => {
    warningCountRef.current = warningCount;
  }, [warningCount]);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    optionOrdersRef.current = optionOrders;
  }, [optionOrders]);
  useEffect(() => {
    incidentsRef.current = incidents;
  }, [incidents]);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  const activeQuizId = quizPayload?.quizId || doc?.id || 'local';
  const activeQuizPin = quizPayload?.pin;

  const activeBlurRef = useRef<{
    startedAtMs: number;
    reason: string;
    committed: boolean;
    graceTimer: ReturnType<typeof setTimeout> | null;
  } | null>(null);

  const submitAndFinish = useCallback(
    async (opts?: {
      timedOut?: boolean;
      cheated?: boolean;
      cheatReason?: string | null;
      latestIncidents?: AntiCheatIncident[];
    }) => {
      if (isSubmittingRef.current || hasSubmittedRef.current) {
        return;
      }
      isSubmittingRef.current = true;
      setIsTimerRunning(false);
      setShowSubmitConfirm(false);
      setSubmitError(null);

      const cheatedFlag = Boolean(opts?.cheated || isDisqualified);
      const cheatReasonVal = opts?.cheatReason ?? disqualificationReason;
      const finalIncidents = opts?.latestIncidents || incidentsRef.current;
      const elapsedFromStart =
        startedAtMsRef.current > 0
          ? Math.round((Date.now() - startedAtMsRef.current) / 1000)
          : 0;
      const elapsedSec = Math.max(
        0,
        Math.min(
          defaultDurationSeconds,
          elapsedFromStart || defaultDurationSeconds - timeLeftRef.current
        )
      );

      if (!onSubmitAttempt) {
        hasSubmittedRef.current = true;
        isSubmittingRef.current = false;
        setPhase('finished');
        if (!cheatedFlag) {
          fireConfetti();
        }
        return;
      }

      setIsSubmitting(true);
      try {
        const submission: ClientQuizSubmission = {
          quizId: activeQuizId,
          ...(activeQuizPin ? { pin: activeQuizPin } : {}),
          answers: answersRef.current,
          optionOrders: optionOrdersRef.current,
          durationSec: elapsedSec,
          timedOut: Boolean(opts?.timedOut),
          studentName: studentName.trim() || undefined,
          studentClass: studentClass.trim() || undefined,
          studentSessionId: getOrCreateStudentSessionId(),
          antiCheat: {
            mode: antiCheatMode,
            maxBlurWarnings,
            cheated: cheatedFlag,
            cheatReason: cheatReasonVal || null,
            incidents: finalIncidents,
          },
        };
        const result = await onSubmitAttempt(submission);
        hasSubmittedRef.current = true;
        setGradedResult(result);
        if (result.cheated) {
          setIsDisqualified(true);
          setDisqualificationReason(result.cheatReason);
        }
        setPhase('finished');
        if (!result.cheated && result.grade <= 2) {
          fireConfetti();
        }
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : 'Nepodařilo se odeslat test na server.'
        );
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [
      activeQuizId,
      activeQuizPin,
      antiCheatMode,
      defaultDurationSeconds,
      disqualificationReason,
      isDisqualified,
      maxBlurWarnings,
      onSubmitAttempt,
      studentClass,
      studentName,
    ]
  );

  const commitAntiCheatOutcome = useCallback(
    (outcome: ReturnType<typeof evaluateBlurEpisodeReturn>) => {
      const nextIncidents = [...incidentsRef.current, outcome.incident];
      incidentsRef.current = nextIncidents;
      setIncidents(nextIncidents);

      if (!outcome.penalized) return;

      setWarningCount(outcome.nextWarningCount);
      warningCountRef.current = outcome.nextWarningCount;

      if (outcome.disqualify) {
        const reason = outcome.reason || outcome.incident.reason;
        setIsDisqualified(true);
        setDisqualificationReason(reason);
        setActiveWarningBanner(null);
        void submitAndFinish({
          timedOut: false,
          cheated: true,
          cheatReason: reason,
          latestIncidents: nextIncidents,
        });
      } else {
        setActiveWarningBanner(
          `Varování ${outcome.nextWarningCount} z ${maxBlurWarnings}: ${outcome.incident.reason}`
        );
      }
    },
    [maxBlurWarnings, submitAndFinish]
  );

  // Anti-cheat Event Listeners with grace window + blur/visibility coalescing
  useEffect(() => {
    if (phase !== 'active' || antiCheatMode === 'off') return;

    const settings = { antiCheatMode, maxBlurWarnings, graceMs };

    const startBlurEpisode = (reason: string) => {
      if (activeBlurRef.current) return;
      const startedAtMs = Date.now();
      const graceTimer = setTimeout(() => {
        const current = activeBlurRef.current;
        if (!current || current.committed) return;
        current.committed = true;
        const outcome = evaluateBlurEpisodeReturn({
          startedAtMs: current.startedAtMs,
          endedAtMs: Date.now(),
          reason: current.reason,
          currentWarnings: warningCountRef.current,
          settings,
        });
        commitAntiCheatOutcome(outcome);
      }, graceMs);

      activeBlurRef.current = {
        startedAtMs,
        reason,
        committed: false,
        graceTimer,
      };
    };

    const endBlurEpisode = () => {
      const current = activeBlurRef.current;
      if (!current) return;
      if (current.graceTimer) clearTimeout(current.graceTimer);
      activeBlurRef.current = null;

      if (current.committed) return;
      const outcome = evaluateBlurEpisodeReturn({
        startedAtMs: current.startedAtMs,
        endedAtMs: Date.now(),
        reason: current.reason,
        currentWarnings: warningCountRef.current,
        settings,
      });
      commitAntiCheatOutcome(outcome);
    };

    const handleVisibilityChange = () => {
      if (window.document.visibilityState === 'hidden') {
        startBlurEpisode('Přepnutí záložky nebo minimalizace prohlížeče');
      } else if (window.document.visibilityState === 'visible') {
        endBlurEpisode();
      }
    };

    const handleWindowBlur = () => {
      startBlurEpisode('Ztráta fokusu okna (přepnutí do jiné aplikace / plovoucí okno)');
    };

    const handleWindowFocus = () => {
      endBlurEpisode();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase())) ||
        (e.metaKey && e.altKey && e.key.toLowerCase() === 'i')
      ) {
        e.preventDefault();
        const outcome = evaluateImmediateViolation({
          nowMs: Date.now(),
          reason: 'Pokus o otevření vývojářských nástrojů',
          currentWarnings: warningCountRef.current,
          settings,
        });
        commitAntiCheatOutcome(outcome);
      }
    };

    window.document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (activeBlurRef.current?.graceTimer) {
        clearTimeout(activeBlurRef.current.graceTimer);
      }
      activeBlurRef.current = null;
      window.document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [phase, antiCheatMode, maxBlurWarnings, graceMs, commitAntiCheatOutcome]);

  // Timer Tick
  useEffect(() => {
    if (!isTimerRunning) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimerRunning]);

  useEffect(() => {
    if (phase === 'active' && isTimerRunning && timeLeft === 0) {
      const timer = setTimeout(() => {
        void submitAndFinish({ timedOut: true });
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [phase, isTimerRunning, timeLeft, submitAndFinish]);

  const startQuiz = () => {
    isSubmittingRef.current = false;
    hasSubmittedRef.current = false;
    const prepared = prepareStudentQuizSession(basePublicQuestions, effectiveSettings);
    setShuffledSessionQuestions(prepared.questions);
    setOptionOrders(prepared.optionOrders);
    optionOrdersRef.current = prepared.optionOrders;

    startedAtMsRef.current = Date.now();
    setPhase('active');
    setCurrentIdx(0);
    setAnswers({});
    answersRef.current = {};
    setTimeLeft(defaultDurationSeconds);
    setIsTimerRunning(true);
    setIncidents([]);
    incidentsRef.current = [];
    setWarningCount(0);
    warningCountRef.current = 0;
    setActiveWarningBanner(null);
    setIsDisqualified(false);
    setDisqualificationReason(null);
    setShowSubmitConfirm(false);
    setGradedResult(null);
    setSubmitError(null);
  };

  const handleSelectOption = (qId: string, optIdx: number) => {
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleToggleMultipleSelect = (qId: string, optIdx: number) => {
    const current: number[] = Array.isArray(answers[qId]) ? (answers[qId] as number[]) : [];
    const next = current.includes(optIdx)
      ? current.filter((i) => i !== optIdx)
      : [...current, optIdx];
    setAnswers((prev) => ({ ...prev, [qId]: next }));
  };

  const handleTextAnswerChange = (qId: string, text: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: text }));
  };

  const localEvaluation = React.useMemo(() => {
    if (gradedResult) return null;
    if (canonicalQuestions.length === 0) return null;
    return gradeQuizLocally(
      canonicalQuestions,
      answers,
      effectiveSettings,
      {
        mode: antiCheatMode,
        maxBlurWarnings,
        cheated: isDisqualified,
        cheatReason: disqualificationReason,
        incidents,
      },
      optionOrders
    );
  }, [
    gradedResult,
    canonicalQuestions,
    answers,
    effectiveSettings,
    antiCheatMode,
    maxBlurWarnings,
    isDisqualified,
    disqualificationReason,
    incidents,
    optionOrders,
  ]);

  const finalResult = gradedResult || localEvaluation;

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (basePublicQuestions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-xl bg-[var(--warning-highlight)] text-[var(--warning)] border border-[var(--warning)]/25 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-[var(--text-primary)]">
          Tento materiál nemá žádné testové otázky
        </h3>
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
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 shadow-[var(--shadow-lg)] text-center space-y-6">
          <div className="w-16 h-16 rounded-xl bg-[var(--primary-highlight)] text-[var(--primary)] border border-[var(--primary)]/20 mx-auto flex items-center justify-center">
            <FileCheck className="w-8 h-8" />
          </div>

          <div>
            <span className="px-3 py-1 rounded-md text-xs font-bold bg-[var(--primary-highlight)] text-[var(--primary)] border border-[var(--primary)]/25">
              Studentský testovací portál SPŠE
            </span>
            <h2 className="text-2xl font-black mt-3 text-[var(--text-primary)]">
              {effectiveTitle}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Předmět: <strong>{effectiveSubject}</strong> · Cílová třída:{' '}
              <strong>{effectiveClass}</strong>
              {quizPayload?.pin && (
                <>
                  {' '}
                  · PIN: <strong className="font-mono tabular-nums">{quizPayload.pin}</strong>
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs">
            <div>
              <div className="text-[var(--text-muted)] text-xs">Počet otázek</div>
              <div className="font-bold text-base text-[var(--text-primary)] mt-0.5 tabular-nums">
                {basePublicQuestions.length}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)] text-xs">Časový limit</div>
              <div className="font-bold text-base text-[var(--text-primary)] mt-0.5 tabular-nums">
                {Math.round(defaultDurationSeconds / 60)} min
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)] text-xs">Max. bodů</div>
              <div className="font-bold text-base text-[var(--text-primary)] mt-0.5 tabular-nums">
                {basePublicQuestions.reduce((a, b) => a + (b.points || 1), 0)} b.
              </div>
            </div>
          </div>

          {gradedMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--text-secondary)]">
                  Jméno a příjmení studenta
                </label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Např. Jan Novák"
                  className="input-field w-full px-3 py-2 text-xs rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--text-secondary)]">
                  Třída (volitelné)
                </label>
                <input
                  type="text"
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder="Např. 3Op"
                  className="input-field w-full px-3 py-2 text-xs rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Anti-cheat Options */}
          <div className="p-4 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-highlight)] text-left text-xs space-y-2">
            <div className="flex items-center gap-2 font-bold text-[var(--warning)]">
              <ShieldAlert className="w-4 h-4" />
              <span>Anti-Cheat Ochrana integrity testu</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Krátké náhodné přepnutí do {Math.round(graceMs / 100) / 10} s (notifikace systému apod.) se toleruje bez penalizace. Delší opuštění okna testu se zapíše do protokolu.
            </p>
            {gradedMode ? (
              <div className="text-xs font-semibold text-[var(--text-primary)] pt-1">
                Zásady testu (nastavil učitel):{' '}
                {antiCheatMode === 'off'
                  ? 'Cvičný režim (ochrana vypnuta)'
                  : antiCheatMode === 'strict'
                    ? 'Striktní (okamžitá diskvalifikace)'
                    : `Humánní (${maxBlurWarnings} varování před ukončením)`}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="font-semibold text-[var(--text-primary)]">Režim ochrany:</span>
                <select
                  aria-label="Režim ochrany testu"
                  value={antiCheatMode}
                  onChange={(e) => setAntiCheatMode(e.target.value as AntiCheatMode)}
                  className="input-field px-2.5 py-1 text-xs"
                >
                  <option value="warn_threshold">
                    Humánní ({maxBlurWarnings} varování před ukončením)
                  </option>
                  <option value="strict">Striktní (okamžitá diskvalifikace)</option>
                  <option value="off">Vypnuto (cvičný režim)</option>
                </select>
              </div>
            )}
          </div>

          <button
            onClick={startQuiz}
            className="btn-primary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 shadow-[var(--shadow-sm)] cursor-pointer"
          >
            <Sparkles className="w-4 h-4" /> Zahájit test
          </button>
        </div>
      </div>
    );
  }

  // ACTIVE TEST TAKING PHASE
  if (phase === 'active') {
    const currentQ = sessionQuestions[currentIdx] || sessionQuestions[0];
    const totalQ = sessionQuestions.length;
    const progressPercent = Math.round(((currentIdx + 1) / totalQ) * 100);

    return (
      <div className="max-w-3xl mx-auto py-8 px-6 space-y-6">
        <div className="flex items-center justify-between p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-[var(--shadow-sm)]">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
              Otázka {currentIdx + 1} z {totalQ}
            </span>
            <div className="w-32 h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden">
              <div
                className="h-full bg-[var(--primary)] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono text-xs font-bold tabular-nums ${
              timeLeft < 120
                ? 'bg-[var(--error-highlight)] text-[var(--error)] border border-[var(--error)]/40 animate-pulse'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(timeLeft)}</span>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setShowSubmitConfirm(true)}
            className="btn-secondary px-3 py-1.5 text-xs font-bold text-[var(--error)] border-[var(--error)]/30 hover:bg-[var(--error-highlight)] disabled:opacity-50 cursor-pointer"
          >
            Odevzdat test
          </button>
        </div>

        {submitError && (
          <div className="p-3.5 rounded-xl border border-[var(--error)]/40 bg-[var(--error-highlight)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--error)]">
            <span>{submitError}</span>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void submitAndFinish({ timedOut: timeLeftRef.current === 0 })}
              className="px-3 py-1 rounded-lg bg-[var(--error)] text-white font-bold cursor-pointer"
            >
              Zkusit odevzdat znovu
            </button>
          </div>
        )}

        {activeWarningBanner && (
          <div
            role="status"
            className="p-3 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-highlight)] flex items-center justify-between gap-3 text-xs text-[var(--text-primary)]"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-[var(--warning)]" />
              <span className="font-semibold">{activeWarningBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveWarningBanner(null)}
              className="px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
            >
              Rozumím
            </button>
          </div>
        )}

        {showSubmitConfirm && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Potvrzení odevzdání testu"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          >
            <div className="w-full max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-[var(--shadow-lg)]">
              <h4 className="text-base font-bold text-[var(--text-primary)]">Opravdu odevzdat test?</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed tabular-nums">
                Zodpovězeno{' '}
                <strong className="text-[var(--text-primary)]">
                  {
                    sessionQuestions.filter((q) => {
                      const val = answers[q.id];
                      if (Array.isArray(val)) return val.length > 0;
                      if (typeof val === 'number') return true;
                      return typeof val === 'string' && val.trim().length > 0;
                    }).length
                  }{' '}
                  / {totalQ}
                </strong>{' '}
                otázek. Po odevzdání už odpovědi nelze měnit.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(false)}
                  className="btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  Pokračovat v testu
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    void submitAndFinish({ timedOut: false });
                  }}
                  className="btn-primary px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Potvrdit odevzdání
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Question Card */}
        <div className="p-6 md:p-8 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] space-y-6">
          <div className="flex items-start justify-between gap-4">
            <h3 className="text-base md:text-lg font-bold text-[var(--text-primary)] leading-snug">
              {currentIdx + 1}. {currentQ.prompt}
            </h3>
            <span className="px-2.5 py-1 rounded-md text-xs font-mono font-bold tabular-nums bg-[var(--primary-highlight)] text-[var(--primary)] border border-[var(--primary)]/20 shrink-0">
              {currentQ.points || 1} b.
            </span>
          </div>

          {currentQ.codeSnippet && (
            <pre className="p-3.5 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono overflow-x-auto text-[var(--text-primary)]">
              <code>{currentQ.codeSnippet.code}</code>
            </pre>
          )}

          {currentQ.type === 'multiple_choice' && (
            <div className="space-y-2.5">
              {(currentQ.options || []).map((opt, oIdx) => {
                const isSelected = answers[currentQ.id] === oIdx;
                return (
                  <button
                    key={oIdx}
                    onClick={() => handleSelectOption(currentQ.id, oIdx)}
                    className={`w-full p-4 rounded-xl text-left text-xs md:text-sm font-medium flex items-center gap-3 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-highlight)] text-[var(--text-primary)] ring-1 ring-[var(--primary)]/30 font-bold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected ? 'border-[var(--primary)] bg-[var(--primary)]' : 'border-[var(--border-default)]'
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

          {currentQ.type === 'multiple_select' && (
            <div className="space-y-2.5">
              <p className="text-xs text-[var(--text-muted)] italic">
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
                    className={`w-full p-4 rounded-xl text-left text-xs md:text-sm font-medium flex items-center gap-3 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-highlight)] text-[var(--text-primary)] ring-1 ring-[var(--primary)]/30 font-bold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        isSelected ? 'border-[var(--primary)] bg-[var(--primary)]' : 'border-[var(--border-default)]'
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
                    className={`p-4 rounded-xl text-center text-sm font-bold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-highlight)] text-[var(--text-primary)] ring-1 ring-[var(--primary)]/30'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>
          )}

          {currentQ.type === 'short_answer' && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--text-muted)]">
                Vaše textová odpověď:
              </label>
              <input
                type="text"
                value={typeof answers[currentQ.id] === 'string' ? (answers[currentQ.id] as string) : ''}
                onChange={(e) => handleTextAnswerChange(currentQ.id, e.target.value)}
                placeholder="Zadejte přesnou odpověď / příkaz..."
                className="input-field w-full p-3.5 rounded-xl text-xs md:text-sm font-mono"
              />
            </div>
          )}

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
                className="input-field w-full p-3.5 rounded-xl text-xs md:text-sm"
              />
            </div>
          )}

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
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowSubmitConfirm(true)}
                className="px-5 py-2 rounded-lg text-xs font-bold bg-[var(--success)] text-white hover:opacity-90 transition-opacity shadow-[var(--shadow-sm)] disabled:opacity-50 cursor-pointer"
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
  const displayScore = finalResult?.score ?? 0;
  const displayMaxScore = finalResult?.maxScore ?? 0;
  const displayPercent = finalResult?.percent ?? 0;
  const displayGrade = isDisqualified ? 5 : (finalResult?.grade ?? 5);
  const reviewMap = new Map<string, QuizReviewItem>();
  for (const item of finalResult?.review || []) {
    reviewMap.set(item.questionId, item);
  }

  const orderedReviewRows = sessionQuestions.map((q) => {
    const rev = reviewMap.get(q.id);
    return {
      question: q,
      review: rev,
      userAnswer: answers[q.id],
      isCorrect: rev?.isCorrect ?? false,
      earnedPoints: rev?.earnedPoints ?? 0,
      maxPoints: rev?.maxPoints ?? (q.points || 1),
    };
  });

  return (
    <div className="max-w-3xl mx-auto py-8 px-6 space-y-6">
      <div
        className={`p-8 rounded-xl border text-center space-y-4 shadow-[var(--shadow-lg)] ${
          isDisqualified
            ? 'border-[var(--error)]/40 bg-[var(--error-highlight)]'
            : displayGrade <= 2
              ? 'border-[var(--success)]/40 bg-[var(--bg-surface)]'
              : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
        }`}
      >
        <div
          className={`w-16 h-16 rounded-xl mx-auto flex items-center justify-center ${
            isDisqualified
              ? 'bg-[var(--error)] text-white'
              : displayGrade <= 2
                ? 'bg-[var(--success)] text-white'
                : 'bg-[var(--primary)] text-white'
          }`}
        >
          {isDisqualified ? <ShieldAlert className="w-8 h-8" /> : <Award className="w-8 h-8" />}
        </div>

        <div>
          <h2 className="text-2xl font-black text-[var(--text-primary)]">
            {isDisqualified ? 'DISKVALIFIKACE PRO PODVÁDĚNÍ' : 'VÝSLEDKOVÁ LISTINA TESTU'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {effectiveTitle} · {effectiveSubject}
          </p>
        </div>

        {isDisqualified && (
          <div className="p-3 rounded-lg bg-[var(--error-highlight)] border border-[var(--error)]/40 text-xs text-[var(--error)] font-semibold max-w-md mx-auto">
            Důvod porušení pravidel: {disqualificationReason || 'Opuštění okna testu'}
          </div>
        )}

        {incidents.length > 0 && (
          <div className="p-3 rounded-lg bg-[var(--error-highlight)] border border-[var(--error)]/30 text-xs text-left max-w-md mx-auto space-y-1">
            <div className="font-bold text-[var(--error)] flex items-center gap-1 tabular-nums">
              <ShieldAlert className="w-3.5 h-3.5" /> Protokol událostí okna ({incidents.length}, penalizováno:{' '}
              {incidents.filter((i) => i.penalized).length}/{maxBlurWarnings}):
            </div>
            {incidents.map((inc, i) => (
              <div key={i} className="text-xs text-[var(--text-secondary)]">
                <span className={`font-mono tabular-nums ${inc.penalized ? 'text-[var(--error)]' : 'text-[var(--text-muted)]'}`}>
                  {inc.time}
                </span>
                : {inc.reason}{' '}
                <span className={inc.penalized ? 'text-[var(--error)] font-semibold' : 'text-[var(--success)] font-semibold'}>
                  [{inc.penalized ? 'penalizováno' : 'tolerance'}]
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-3 gap-4 max-w-md mx-auto p-4 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
          <div>
            <div className="text-xs text-[var(--text-muted)]">Dosažené body</div>
            <div className="text-lg font-black text-[var(--text-primary)] mt-0.5 tabular-nums">
              {displayScore} / {displayMaxScore}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">Úspěšnost</div>
            <div className="text-lg font-black text-[var(--primary)] mt-0.5 tabular-nums">{displayPercent} %</div>
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">Výsledná známka</div>
            <div
              className={`text-lg font-black mt-0.5 tabular-nums ${
                displayGrade === 1
                  ? 'text-[var(--success)]'
                  : displayGrade === 5
                    ? 'text-[var(--error)]'
                    : 'text-[var(--warning)]'
              }`}
            >
              {displayGrade}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {(!gradedMode || (quizPayload?.maxAttempts ?? 0) !== 1) && (
            <button
              onClick={startQuiz}
              className="btn-secondary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Vyzkoušet test znovu
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="btn-secondary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Vytisknout protokol
          </button>
          {onExit && (
            <button onClick={onExit} className="btn-primary px-4 py-2 text-xs font-bold">
              {gradedMode ? 'Zpět na portál' : 'Zpět do Studia'}
            </button>
          )}
        </div>
      </div>

      {/* Review Questions Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Eye className="w-4 h-4 text-[var(--primary)]" />
            Podrobný rozbor odpovědí a vysvětlení
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => setReviewFilter('all')}
              className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer tabular-nums ${
                reviewFilter === 'all'
                  ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              Všechny ({orderedReviewRows.length})
            </button>
            <button
              onClick={() => setReviewFilter('mistakes')}
              className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer tabular-nums ${
                reviewFilter === 'mistakes'
                  ? 'bg-[var(--error)] text-white'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
              }`}
            >
              Jen chyby ({orderedReviewRows.filter((r) => !r.isCorrect).length})
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {orderedReviewRows
            .filter((r) => (reviewFilter === 'mistakes' ? !r.isCorrect : true))
            .map((res, i) => {
              const q = res.question;
              const ak = res.review?.answerKey;
              const order = optionOrders[q.id];

              const resolveDisplayedIdx = (origIdx?: number): number | undefined => {
                if (origIdx === undefined) return undefined;
                if (!order) return origIdx;
                const pos = order.indexOf(origIdx);
                return pos >= 0 ? pos : origIdx;
              };

              return (
                <div
                  key={q.id}
                  className={`p-5 rounded-xl border bg-[var(--bg-surface)] space-y-3 transition-colors ${
                    res.isCorrect ? 'border-[var(--success)]/35' : 'border-[var(--error)]/35'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {res.isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--success)] mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-[var(--error)] mt-0.5 shrink-0" />
                      )}
                      <div>
                        <h4 className="text-sm font-bold text-[var(--text-primary)]">
                          {i + 1}. {q.prompt}
                        </h4>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                          Typ: {q.type} · Získáno: {res.earnedPoints} z {res.maxPoints} b.
                        </div>
                      </div>
                    </div>
                  </div>

                  {q.type === 'multiple_choice' && (
                    <div className="space-y-1.5 ml-7 text-xs">
                      {(q.options || []).map((opt, oIdx) => {
                        const isStudentChoice = res.userAnswer === oIdx;
                        const rightDispIdx = resolveDisplayedIdx(ak?.correctIndex ?? 0);
                        const isRightAnswer = rightDispIdx === oIdx;
                        return (
                          <div
                            key={oIdx}
                            className={`p-2 rounded-lg flex items-center justify-between ${
                              isRightAnswer
                                ? 'bg-[var(--success-highlight)] text-[var(--success)] font-bold border border-[var(--success)]/25'
                                : isStudentChoice
                                  ? 'bg-[var(--error-highlight)] text-[var(--error)] font-semibold border border-[var(--error)]/25'
                                  : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            <span>
                              {String.fromCharCode(65 + oIdx)}) {opt}
                            </span>
                            {isRightAnswer && <span className="text-xs">Správné řešení</span>}
                            {isStudentChoice && !isRightAnswer && (
                              <span className="text-xs">Vaše volba</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.type === 'multiple_select' && (
                    <div className="space-y-1.5 ml-7 text-xs">
                      {(q.options || []).map((opt, oIdx) => {
                        const studentArr = Array.isArray(res.userAnswer) ? res.userAnswer : [];
                        const isStudentChoice = studentArr.includes(oIdx);
                        const rightDispIndices = (ak?.correctIndices || []).map((idx) =>
                          resolveDisplayedIdx(idx)
                        );
                        const isRightAnswer = rightDispIndices.includes(oIdx);
                        return (
                          <div
                            key={oIdx}
                            className={`p-2 rounded-lg flex items-center justify-between ${
                              isRightAnswer
                                ? 'bg-[var(--success-highlight)] text-[var(--success)] font-bold border border-[var(--success)]/25'
                                : isStudentChoice
                                  ? 'bg-[var(--error-highlight)] text-[var(--error)] font-semibold border border-[var(--error)]/25'
                                  : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            <span>
                              {String.fromCharCode(65 + oIdx)}) {opt}
                            </span>
                            {isRightAnswer && <span className="text-xs">Správná volba</span>}
                            {isStudentChoice && !isRightAnswer && (
                              <span className="text-xs">Označeno navíc</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(q.type === 'true_false' ||
                    q.type === 'short_answer' ||
                    q.type === 'open_ended') && (
                    <div className="ml-7 space-y-1.5 text-xs">
                      <div className="p-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">Vaše odpověď:</strong>{' '}
                        {formatAnswerLabel(q.type, res.userAnswer, q.options)}
                      </div>
                      {ak && (
                        <div className="p-2 rounded-lg bg-[var(--success-highlight)] border border-[var(--success)]/25 text-[var(--success)]">
                          <strong>
                            {q.type === 'open_ended'
                              ? 'Vzorová odpověď / kritéria:'
                              : 'Správná odpověď:'}
                          </strong>{' '}
                          {q.type === 'true_false'
                            ? (typeof ak.correctIndex === 'number'
                                ? ak.correctIndex === 0
                                : ['true', 'pravda', 'ano', '1'].includes(
                                    String(ak.expectedText || '').trim().toLowerCase()
                                  ))
                              ? 'Pravda (True)'
                              : 'Nepravda (False)'
                            : ak.expectedText || '—'}
                          {ak.acceptedVariants && ak.acceptedVariants.length > 0 && (
                            <span className="text-xs opacity-90">
                              {' '}
                              (akceptované varianty: {ak.acceptedVariants.join(', ')})
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {res.review?.explanation && (
                    <div className="ml-7 p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">
                        Vysvětlení / Didaktický komentář:
                      </strong>{' '}
                      {res.review.explanation}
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
