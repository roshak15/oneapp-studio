import type { QuestionType, QuizBank, QuizQuestion } from '../../core/types/content';
import type { StudyDocument } from '../../core/types/document';
import { legacyQuizQuestionToCanonical } from '../../core/types/legacy';

export interface PublicQuizQuestion {
  id: string;
  order: number;
  type: QuestionType;
  prompt: string;
  codeSnippet?: { language: string; code: string };
  options?: string[];
  points: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  category?: 'teorie' | 'kod' | 'konfigurace';
}

export interface PublicQuizPayload {
  quizId: string;
  workspaceId?: string;
  pin?: string;
  title: string;
  subject?: string;
  targetClass?: string;
  isActive: boolean;
  requireSchoolAuth: boolean;
  maxAttempts?: number;
  settings: QuizBank['settings'];
  questions: PublicQuizQuestion[];
  ownerUid?: string;
  ownerEmail?: string;
  publishedAt?: string;
}

export interface PrivateQuizAnswerEntry {
  questionId: string;
  type: QuestionType;
  points: number;
  answerKey: QuizQuestion['answerKey'];
  explanation?: string;
}

export interface PrivateQuizAnswerKey {
  quizId: string;
  ownerUid: string;
  ownerEmail: string;
  updatedAt: string;
  answers: PrivateQuizAnswerEntry[];
}

export interface QuizReviewItem {
  questionId: string;
  type: QuestionType;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
  needsManualReview?: boolean;
  answerKey: {
    correctIndex?: number;
    correctIndices?: number[];
    expectedText?: string;
    acceptedVariants?: string[];
  };
  explanation?: string;
}

const FORBIDDEN_SECRET_KEYS = new Set([
  'answerKey',
  'answers',
  'correctIndex',
  'correctIndices',
  'correct_index',
  'correct_indices',
  'correct_answer',
  'expectedText',
  'acceptedVariants',
  'accepted_variants',
  'explanation',
  'feedback',
]);

function cloneSafe<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

export function stripAnswerKeysForStudent(
  quizBank: QuizBank,
  meta?: {
    quizId?: string;
    workspaceId?: string;
    pin?: string;
    title?: string;
    subject?: string;
    targetClass?: string;
    isActive?: boolean;
    ownerUid?: string;
    ownerEmail?: string;
    publishedAt?: string;
  }
): PublicQuizPayload {
  const questions: PublicQuizQuestion[] = (quizBank.questions || []).map((q, idx) => ({
    id: q.id,
    order: typeof q.order === 'number' ? q.order : idx,
    type: q.type,
    prompt: q.prompt,
    ...(q.codeSnippet ? { codeSnippet: cloneSafe(q.codeSnippet) } : {}),
    ...(q.options ? { options: [...q.options] } : {}),
    points: q.points || 1,
    ...(q.difficulty ? { difficulty: q.difficulty } : {}),
    ...(q.category ? { category: q.category } : {}),
  }));

  return {
    quizId: meta?.quizId || quizBank.id,
    ...(meta?.workspaceId ? { workspaceId: meta.workspaceId } : {}),
    ...(meta?.pin ? { pin: meta.pin } : {}),
    title: meta?.title || quizBank.title,
    ...(meta?.subject ? { subject: meta.subject } : {}),
    ...(meta?.targetClass ? { targetClass: meta.targetClass } : {}),
    isActive: meta?.isActive ?? true,
    requireSchoolAuth: Boolean(quizBank.settings?.requireSchoolAuth),
    ...(quizBank.settings?.maxAttempts ? { maxAttempts: quizBank.settings.maxAttempts } : {}),
    settings: cloneSafe(quizBank.settings),
    questions,
    ...(meta?.ownerUid ? { ownerUid: meta.ownerUid } : {}),
    ...(meta?.ownerEmail ? { ownerEmail: meta.ownerEmail } : {}),
    ...(meta?.publishedAt ? { publishedAt: meta.publishedAt } : {}),
  };
}

export function legacyDocumentToPublicQuizPayload(
  doc: StudyDocument,
  meta?: {
    quizId?: string;
    workspaceId?: string;
    pin?: string;
    isActive?: boolean;
  }
): PublicQuizPayload {
  const canonicalQuestions = (doc.quiz_bank || []).map((q, idx) =>
    legacyQuizQuestionToCanonical(q, idx)
  );
  const settings: QuizBank['settings'] = doc.quiz_settings
    ? cloneSafe(doc.quiz_settings)
    : {
        shuffleQuestions: false,
        shuffleOptions: false,
        antiCheatMode: 'warn_threshold',
        maxBlurWarnings: 3,
        passingScorePercent: 60,
      };
  return stripAnswerKeysForStudent(
    {
      id: meta?.quizId || doc.id,
      projectId: meta?.workspaceId || doc.id,
      title: doc.title,
      settings,
      questions: canonicalQuestions,
      sync: {
        localDraftId: doc.id,
        deviceId: 'local',
        ownerUid: 'guest',
        visibility: 'private',
        contentHash: '',
        baseRevision: 0,
        localRevision: 1,
        updatedAt: new Date().toISOString(),
        syncStatus: 'local',
      },
    },
    {
      quizId: meta?.quizId || doc.id,
      workspaceId: meta?.workspaceId,
      pin: meta?.pin,
      title: doc.title,
      subject: doc.subject,
      targetClass: doc.targetClass,
      isActive: meta?.isActive ?? true,
    }
  );
}

export function stripLegacyDocumentForStudentQuiz(doc: StudyDocument): StudyDocument {
  const cloned = cloneSafe(doc);
  if (Array.isArray(cloned.quiz_bank)) {
    cloned.quiz_bank = cloned.quiz_bank.map((q) => ({
      id: q.id,
      text: q.text,
      type: q.type,
      ...(q.options ? { options: [...q.options] } : {}),
      ...(q.code_snippet ? { code_snippet: cloneSafe(q.code_snippet) } : {}),
      points: q.points || 1,
    }));
  }
  return cloned;
}

const PUBLIC_DOC_STRIPPED_KEYS = new Set([
  ...FORBIDDEN_SECRET_KEYS,
  'quiz_bank',
  'quizBank',
  'quiz_settings',
]);

function stripSecretKeysDeep(val: unknown): unknown {
  if (val === null || val === undefined || typeof val !== 'object') {
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => stripSecretKeysDeep(item));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (PUBLIC_DOC_STRIPPED_KEYS.has(k)) {
      continue;
    }
    out[k] = stripSecretKeysDeep(v);
  }
  return out;
}

export function stripStudyDocumentForPublicRead(doc: StudyDocument): StudyDocument {
  const cloned = cloneSafe(doc);
  return stripSecretKeysDeep(cloned) as StudyDocument;
}

export function extractPrivateAnswerKey(
  quizBank: QuizBank,
  ownerUid: string,
  ownerEmail: string,
  quizIdOverride?: string
): PrivateQuizAnswerKey {
  return {
    quizId: quizIdOverride || quizBank.id,
    ownerUid,
    ownerEmail: ownerEmail.trim().toLowerCase(),
    updatedAt: new Date().toISOString(),
    answers: (quizBank.questions || []).map((q) => ({
      questionId: q.id,
      type: q.type,
      points: q.points || 1,
      answerKey: cloneSafe(q.answerKey || {}),
      ...(q.explanation ? { explanation: q.explanation } : {}),
    })),
  };
}

export function verifyNoAnswerKeyLeak(payload: unknown): {
  safe: boolean;
  leakedKeys: string[];
} {
  const leakedKeys: string[] = [];

  function walk(val: unknown, path: string) {
    if (val === null || val === undefined || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      val.forEach((item, idx) => walk(item, `${path}[${idx}]`));
      return;
    }
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const nextPath = path ? `${path}.${k}` : k;
      if (FORBIDDEN_SECRET_KEYS.has(k)) {
        leakedKeys.push(nextPath);
      }
      walk(v, nextPath);
    }
  }

  walk(payload, '');
  return {
    safe: leakedKeys.length === 0,
    leakedKeys,
  };
}
