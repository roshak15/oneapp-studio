import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { httpsCallable, type Functions } from 'firebase/functions';
import type { QuizBank, QuizQuestion } from '../../core/types/content';
import type { StudyDocument } from '../../core/types/document';
import { canonicalToLegacyBundle, legacyQuizQuestionToCanonical } from '../../core/types/legacy';
import { createUuid } from '../../core/utils/ids';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import {
  getFirebaseFirestore,
  getFirebaseFunctions,
  isFirebaseConfigured,
} from '../../services/auth/firebaseApp';
import {
  listWorkspaces,
  loadWorkspaceBundle,
  type StorageClient,
} from '../../services/storage/idbClient';
import type { AntiCheatIncident, AntiCheatMode } from './antiCheat';
import {
  legacyDocumentToPublicQuizPayload,
  stripAnswerKeysForStudent,
  type PublicQuizPayload,
  type PublicQuizQuestion,
  type QuizReviewItem,
} from './quizPayload';

export const STUDENT_SESSION_KEY = 'oneapp_student_session_id';

export type QuizSourceMode = 'cloud_graded' | 'local_preview';

export type QuizLookupResult =
  | {
      status: 'found';
      source: QuizSourceMode;
      payload: PublicQuizPayload;
      localDocument?: StudyDocument;
      canonicalQuestions?: QuizQuestion[];
    }
  | {
      status: 'closed';
      message: string;
    }
  | {
      status: 'not_found';
      message: string;
    };

export interface PreparedQuizSession {
  questions: PublicQuizQuestion[];
  optionOrders: Record<string, number[]>;
}

export interface ClientAntiCheatPayload {
  mode: AntiCheatMode;
  maxBlurWarnings: number;
  cheated: boolean;
  cheatReason: string | null;
  incidents: AntiCheatIncident[];
}

export interface ClientQuizSubmission {
  quizId: string;
  pin?: string;
  answers: Record<string, number | number[] | string>;
  optionOrders: Record<string, number[]>;
  durationSec: number;
  timedOut: boolean;
  studentName?: string;
  studentClass?: string;
  studentSessionId: string;
  antiCheat: ClientAntiCheatPayload;
}

export interface GradedQuizResult {
  attemptId?: string;
  quizId: string;
  score: number;
  maxScore: number;
  percent: number;
  grade: number;
  passed: boolean;
  cheated: boolean;
  cheatReason: string | null;
  antiCheatSummary: {
    mode: AntiCheatMode;
    maxBlurWarnings: number;
    totalIncidents: number;
    penalizedIncidents: number;
    toleratedIncidents: number;
  };
  review: QuizReviewItem[];
}

export interface QuizServiceDeps {
  getFirestore?: () => Firestore | null;
  getFunctions?: () => Promise<Functions | null>;
  isConfigured?: () => boolean;
  storage?: StorageClient;
  fetchRemoteQuizPin?: (
    pin: string
  ) => Promise<{ quizId: string; isActive?: boolean } | null>;
  fetchRemoteQuizDoc?: (quizId: string) => Promise<PublicQuizPayload | null>;
  callSubmitAttempt?: (
    payload: ClientQuizSubmission
  ) => Promise<GradedQuizResult>;
}

export function normalizePin(input: string): string | null {
  const clean = (input || '').trim();
  return /^\d{6}$/.test(clean) ? clean : null;
}

export function getOrCreateStudentSessionId(): string {
  try {
    if (typeof window !== 'undefined') {
      const fromSession = window.sessionStorage?.getItem(STUDENT_SESSION_KEY);
      if (fromSession) return fromSession;
      const fromLocal = window.localStorage?.getItem(STUDENT_SESSION_KEY);
      if (fromLocal) {
        window.sessionStorage?.setItem(STUDENT_SESSION_KEY, fromLocal);
        return fromLocal;
      }
      const generated = createUuid();
      window.localStorage?.setItem(STUDENT_SESSION_KEY, generated);
      window.sessionStorage?.setItem(STUDENT_SESSION_KEY, generated);
      return generated;
    }
  } catch {
    /* ignore */
  }
  return createUuid();
}

function fisherYates<T>(arr: T[], randomFn: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function prepareStudentQuizSession(
  questions: PublicQuizQuestion[],
  settings?: Partial<QuizBank['settings']>,
  randomFn: () => number = Math.random
): PreparedQuizSession {
  const orderedQuestions = settings?.shuffleQuestions
    ? fisherYates(questions, randomFn)
    : [...questions];

  const optionOrders: Record<string, number[]> = {};
  const preparedQuestions = orderedQuestions.map((q) => {
    if (
      settings?.shuffleOptions &&
      (q.type === 'multiple_choice' || q.type === 'multiple_select') &&
      Array.isArray(q.options) &&
      q.options.length > 1
    ) {
      const indices = q.options.map((_, i) => i);
      const shuffledIndices = fisherYates(indices, randomFn);
      optionOrders[q.id] = shuffledIndices;
      return {
        ...q,
        options: shuffledIndices.map((origIdx) => q.options![origIdx]),
      };
    }
    return {
      ...q,
      ...(q.options ? { options: [...q.options] } : {}),
    };
  });

  return {
    questions: preparedQuestions,
    optionOrders,
  };
}

function normalizeShortAnswer(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function parseBooleanAnswer(val: unknown): boolean | null {
  if (typeof val === 'number') {
    if (val === 0) return true;
    if (val === 1) return false;
    return null;
  }
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = normalizeShortAnswer(val);
    if (!normalized) return null;
    if (['true', 'pravda', 'ano', '1'].includes(normalized)) return true;
    if (['false', 'nepravda', 'ne', '0'].includes(normalized)) return false;
  }
  return null;
}

function resolveOptionIndex(
  rawIdx: unknown,
  optionOrder?: number[]
): number | null {
  if (typeof rawIdx !== 'number' || !Number.isInteger(rawIdx) || rawIdx < 0) {
    return null;
  }
  if (Array.isArray(optionOrder)) {
    if (rawIdx >= optionOrder.length) return null;
    const mapped = optionOrder[rawIdx];
    return typeof mapped === 'number' && Number.isInteger(mapped) ? mapped : null;
  }
  return rawIdx;
}

export function gradeQuizLocally(
  questions: QuizQuestion[],
  answers: Record<string, number | number[] | string>,
  settings?: Partial<QuizBank['settings']>,
  antiCheat?: ClientAntiCheatPayload,
  optionOrders?: Record<string, number[]>
): GradedQuizResult {
  const mode = antiCheat?.mode ?? settings?.antiCheatMode ?? 'warn_threshold';
  const maxBlurWarnings = antiCheat?.maxBlurWarnings ?? settings?.maxBlurWarnings ?? 3;
  const incidents = antiCheat?.incidents || [];
  const penalizedIncidents = incidents.filter((i) => i.penalized).length;
  const toleratedIncidents = incidents.length - penalizedIncidents;

  const cheated =
    mode === 'off'
      ? false
      : mode === 'strict'
        ? Boolean(antiCheat?.cheated) || penalizedIncidents >= 1
        : Boolean(antiCheat?.cheated) || penalizedIncidents > maxBlurWarnings;

  const review: QuizReviewItem[] = [];
  let score = 0;
  let maxScore = 0;

  for (const q of questions) {
    const qPoints = q.points || 1;
    maxScore += qPoints;
    const rawAns = answers[q.id];
    const order = optionOrders?.[q.id];
    let isCorrect = false;
    let needsManualReview = false;

    if (q.type === 'multiple_choice') {
      const resolved = resolveOptionIndex(rawAns, order);
      const target = q.answerKey.correctIndex ?? 0;
      isCorrect = resolved !== null && resolved === target;
    } else if (q.type === 'multiple_select') {
      const arr = Array.isArray(rawAns) ? rawAns : [];
      const userSet = new Set(
        arr
          .map((item) => resolveOptionIndex(item, order))
          .filter((idx): idx is number => idx !== null)
      );
      const correctSet = new Set(q.answerKey.correctIndices || []);
      isCorrect =
        correctSet.size > 0 &&
        correctSet.size === userSet.size &&
        Array.from(correctSet).every((x) => userSet.has(x));
    } else if (q.type === 'true_false') {
      const parsedActual = parseBooleanAnswer(rawAns);
      if (parsedActual !== null) {
        const expectedTrue =
          typeof q.answerKey.correctIndex === 'number'
            ? q.answerKey.correctIndex === 0
            : parseBooleanAnswer(q.answerKey.expectedText) === true;
        isCorrect = expectedTrue === parsedActual;
      }
    } else if (q.type === 'short_answer') {
      const actual = normalizeShortAnswer(rawAns);
      const candidates = [
        q.answerKey.expectedText,
        ...(q.answerKey.acceptedVariants || []),
      ]
        .map(normalizeShortAnswer)
        .filter(Boolean);
      isCorrect = actual.length > 0 && candidates.includes(actual);
    } else if (q.type === 'open_ended') {
      isCorrect = String(rawAns || '').trim().length >= 15;
      needsManualReview = true;
    }

    const earnedPoints = isCorrect ? qPoints : 0;
    score += earnedPoints;

    review.push({
      questionId: q.id,
      type: q.type,
      isCorrect,
      earnedPoints,
      maxPoints: qPoints,
      needsManualReview,
      answerKey: {
        ...(q.answerKey.correctIndex !== undefined
          ? { correctIndex: q.answerKey.correctIndex }
          : {}),
        ...(q.answerKey.correctIndices
          ? { correctIndices: [...q.answerKey.correctIndices] }
          : {}),
        ...(q.answerKey.expectedText !== undefined
          ? { expectedText: q.answerKey.expectedText }
          : {}),
        ...(q.answerKey.acceptedVariants?.length
          ? { acceptedVariants: [...q.answerKey.acceptedVariants] }
          : {}),
      },
      ...(q.explanation ? { explanation: q.explanation } : {}),
    });
  }

  const pct = maxScore > 0 ? (score * 100) / maxScore : 0;
  const percent = Math.round(pct);
  let grade = 5;
  if (!cheated && maxScore > 0 && score > 0) {
    if (pct >= 91) grade = 1;
    else if (pct >= 75) grade = 2;
    else if (pct >= 58) grade = 3;
    else if (pct >= 41) grade = 4;
  }

  const passingPercent = settings?.passingScorePercent ?? 60;
  return {
    quizId: 'local',
    score,
    maxScore,
    percent,
    grade,
    passed: !cheated && maxScore > 0 && percent >= passingPercent,
    cheated,
    cheatReason: cheated ? antiCheat?.cheatReason || 'Porušení pravidel testu' : null,
    antiCheatSummary: {
      mode,
      maxBlurWarnings,
      totalIncidents: incidents.length,
      penalizedIncidents,
      toleratedIncidents,
    },
    review,
  };
}

export async function lookupQuizByPinOrId(
  quizIdOrPin: string,
  deps?: QuizServiceDeps
): Promise<QuizLookupResult> {
  const clean = (quizIdOrPin || '').trim();
  if (!clean) {
    return { status: 'not_found', message: 'Nebyl zadán kód ani ID kvízu.' };
  }

  if (clean === 'current') {
    const wsState = useWorkspaceStore.getState();
    const doc = wsState.legacyDocument;
    if (!doc || !(doc.quiz_bank?.length || wsState.quizBank?.questions.length)) {
      return {
        status: 'not_found',
        message: 'Aktivní lekce neobsahuje žádné testové otázky.',
      };
    }
    const payload = wsState.quizBank
      ? stripAnswerKeysForStudent(wsState.quizBank, {
          quizId: wsState.quizBank.id,
          workspaceId: wsState.activeWorkspaceId || undefined,
          pin: wsState.workspace?.publishedTargets?.studentQuizPin,
          title: doc.title,
          subject: doc.subject,
          targetClass: doc.targetClass,
        })
      : legacyDocumentToPublicQuizPayload(doc, {
          quizId: doc.id,
          workspaceId: wsState.activeWorkspaceId || undefined,
        });
    const canonicalQuestions =
      wsState.quizBank?.questions ||
      (doc.quiz_bank || []).map((q, idx) => legacyQuizQuestionToCanonical(q, idx));
    return {
      status: 'found',
      source: 'local_preview',
      payload,
      localDocument: doc,
      canonicalQuestions,
    };
  }

  const pin = normalizePin(clean);
  const configured = (deps?.isConfigured || isFirebaseConfigured)();

  if (configured) {
    try {
      const db = (deps?.getFirestore || getFirebaseFirestore)();
      let resolvedQuizId = clean;

      if (pin) {
        const pinInfo = deps?.fetchRemoteQuizPin
          ? await deps.fetchRemoteQuizPin(pin)
          : db
            ? await (async () => {
                const snap = await getDoc(doc(db, 'quizPins', pin));
                return snap.exists()
                  ? (snap.data() as { quizId: string; isActive?: boolean })
                  : null;
              })()
            : null;

        if (pinInfo) {
          if (pinInfo.isActive === false) {
            return {
              status: 'closed',
              message: 'Tento test byl učitelem uzavřen.',
            };
          }
          resolvedQuizId = pinInfo.quizId;
        }
      }

      if (resolvedQuizId) {
        const remoteQuiz = deps?.fetchRemoteQuizDoc
          ? await deps.fetchRemoteQuizDoc(resolvedQuizId)
          : db
            ? await (async () => {
                const snap = await getDoc(doc(db, 'quizzes', resolvedQuizId));
                return snap.exists() ? (snap.data() as PublicQuizPayload) : null;
              })()
            : null;

        if (remoteQuiz) {
          if (remoteQuiz.isActive === false) {
            return {
              status: 'closed',
              message: 'Tento test je aktuálně uzavřen.',
            };
          }
          return {
            status: 'found',
            source: 'cloud_graded',
            payload: {
              ...remoteQuiz,
              quizId: remoteQuiz.quizId || resolvedQuizId,
              ...(pin ? { pin } : {}),
            },
          };
        }
      }
    } catch {
      /* Fallback na lokální IDB pokud jsme offline nebo bez oprávnění */
    }
  }

  // Fallback na lokální IndexedDB
  const summaries = deps?.storage
    ? await deps.storage.listWorkspaces()
    : await listWorkspaces();

  for (const summary of summaries) {
    const bundle = deps?.storage
      ? await deps.storage.loadWorkspaceBundle(summary.id)
      : await loadWorkspaceBundle(summary.id);
    if (!bundle) continue;

    const pt = bundle.workspace.publishedTargets;
    const matched =
      bundle.workspace.id === clean ||
      bundle.workspace.quizBankId === clean ||
      pt?.studentQuizPin === clean ||
      pt?.studentQuizId === clean;

    if (!matched) continue;
    if (pt?.studentQuizActive === false) {
      return {
        status: 'closed',
        message: 'Tento kvíz byl v lokálním náhledu uzavřen.',
      };
    }

    const legacy = canonicalToLegacyBundle(bundle);
    const canonicalQuestions =
      bundle.quizBank?.questions ||
      (legacy.document.quiz_bank || []).map((q, idx) =>
        legacyQuizQuestionToCanonical(q, idx)
      );
    if (canonicalQuestions.length === 0) {
      continue;
    }

    const payload = bundle.quizBank
      ? stripAnswerKeysForStudent(bundle.quizBank, {
          quizId: pt?.studentQuizId || bundle.quizBank.id,
          workspaceId: bundle.workspace.id,
          pin: pt?.studentQuizPin,
          title: legacy.document.title,
          subject: legacy.document.subject,
          targetClass: legacy.document.targetClass,
        })
      : legacyDocumentToPublicQuizPayload(legacy.document, {
          quizId: pt?.studentQuizId || bundle.workspace.id,
          workspaceId: bundle.workspace.id,
          pin: pt?.studentQuizPin,
        });

    return {
      status: 'found',
      source: 'local_preview',
      payload,
      localDocument: legacy.document,
      canonicalQuestions,
    };
  }

  return {
    status: 'not_found',
    message: pin
      ? `Kvíz pro PIN ${pin} nebyl nalezen.`
      : `Kvíz „${clean}“ nebyl nalezen.`,
  };
}

export function mapCallableErrorToCzech(err: unknown): string {
  const code =
    err && typeof err === 'object' ? String((err as { code?: unknown }).code || '') : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (code.includes('unauthenticated')) {
    return 'Tento test vyžaduje přihlášení školním účtem @skolakrizik.cz.';
  }
  if (code.includes('permission-denied')) {
    return msg || 'Test je uzavřen nebo nemáte oprávnění k odevzdání.';
  }
  if (code.includes('resource-exhausted')) {
    return msg || 'Byl vyčerpán maximální počet pokusů pro tento test.';
  }
  if (code.includes('not-found')) {
    return 'Test nebyl na serveru nalezen.';
  }
  if (code.includes('unavailable') || msg.toLowerCase().includes('network')) {
    return 'Server pro vyhodnocení je dočasně nedostupný. Zkuste odevzdání zopakovat.';
  }
  return msg || 'Odevzdání testu se nezdařilo.';
}

export async function submitQuizAttemptClient(
  params: {
    source: QuizSourceMode;
    submission: ClientQuizSubmission;
    localQuestions?: QuizQuestion[];
    localSettings?: Partial<QuizBank['settings']>;
  },
  deps?: QuizServiceDeps
): Promise<GradedQuizResult> {
  if (params.source === 'local_preview') {
    const result = gradeQuizLocally(
      params.localQuestions || [],
      params.submission.answers,
      params.localSettings,
      params.submission.antiCheat,
      params.submission.optionOrders
    );
    return {
      ...result,
      quizId: params.submission.quizId,
    };
  }

  if (deps?.callSubmitAttempt) {
    return deps.callSubmitAttempt(params.submission);
  }

  const functions = await (deps?.getFunctions || getFirebaseFunctions)();
  if (!functions) {
    throw new Error('Firebase Functions nejsou v tomto prostředí dostupné.');
  }

  const callable = httpsCallable<ClientQuizSubmission, GradedQuizResult>(
    functions,
    'submitQuizAttempt'
  );
  const res = await callable(params.submission).catch((err: unknown) => {
    const wrapped = new Error(mapCallableErrorToCzech(err)) as Error & { cause?: unknown };
    wrapped.cause = err;
    throw wrapped;
  });
  return res.data;
}
