import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { QuizBank } from '../../core/types/content';
import type { StudyDocument } from '../../core/types/document';
import { canonicalToLegacyBundle, legacyQuizQuestionToCanonical } from '../../core/types/legacy';
import type { ProjectWorkspace } from '../../core/types/workspace';
import { downloadText } from '../../core/utils/download';
import { isOnline } from '../../core/utils/browserEnv';
import { useAuthSyncStore } from '../../core/store/useAuthSyncStore';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { getFirebaseFirestore, isFirebaseConfigured } from '../../services/auth/firebaseApp';
import {
  listWorkspaces,
  loadWorkspaceBundle,
  type StorageClient,
} from '../../services/storage/idbClient';
import { stripUndefinedDeep } from '../../services/sync/firestoreAdapter';
import {
  extractPrivateAnswerKey,
  stripAnswerKeysForStudent,
  stripStudyDocumentForPublicRead,
  verifyNoAnswerKeyLeak,
} from '../quiz/quizPayload';

export interface PublishedQuizResponse {
  mode: 'cloud' | 'local_fallback';
  pin: string;
  quizId: string;
  shareUrl: string;
}

export interface PublishedDocShareResponse {
  mode: 'cloud' | 'local_fallback';
  shareId: string;
  shareUrl: string;
}

export interface SharedDocumentRecord {
  shareId: string;
  workspaceId?: string;
  ownerUid?: string;
  isActive: boolean;
  quizPin?: string;
  publishedAt?: string;
  document: StudyDocument;
}

export interface QuizAttemptRecord {
  id: string;
  quizId: string;
  pin?: string | null;
  studentName: string;
  studentEmail?: string | null;
  studentClass?: string;
  score: number;
  maxScore: number;
  percent: number;
  grade: number;
  passed: boolean;
  cheated: boolean;
  cheatReason?: string | null;
  durationSec: number;
  submittedAtIso: string;
  antiCheatLog?: {
    penalizedIncidents?: number;
    toleratedIncidents?: number;
  };
}

function getAppOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://krizik-prezenter.web.app';
}

export function buildStudentQuizShareUrl(pinOrId: string): string {
  return `${getAppOrigin()}/play/quiz/${encodeURIComponent(pinOrId)}`;
}

export function buildStudentReadShareUrl(shareId: string): string {
  return `${getAppOrigin()}/play/read/${encodeURIComponent(shareId)}`;
}

function randomSixDigitPin(): string {
  try {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      const num = 100000 + (buf[0] % 900000);
      return String(num);
    }
  } catch {
    /* fallback */
  }
  return String(100000 + Math.floor(Math.random() * 900000));
}

export async function generateSixDigitPin(
  existingCheck?: (pin: string) => Promise<boolean>
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = randomSixDigitPin();
    if (!existingCheck) return candidate;
    const exists = await existingCheck(candidate);
    if (!exists) return candidate;
  }
  return randomSixDigitPin();
}

function buildEffectiveQuizBank(
  workspace: ProjectWorkspace,
  quizBank: QuizBank | null | undefined,
  docModel: StudyDocument,
  requireSchoolAuth?: boolean,
  maxAttempts?: number
): QuizBank {
  const baseQuestions =
    quizBank && quizBank.questions.length > 0
      ? quizBank.questions
      : (docModel.quiz_bank || []).map((q, idx) => legacyQuizQuestionToCanonical(q, idx));

  const baseSettings = quizBank?.settings ||
    docModel.quiz_settings || {
      shuffleQuestions: false,
      shuffleOptions: false,
      antiCheatMode: 'warn_threshold' as const,
      maxBlurWarnings: 3,
      passingScorePercent: 60,
    };

  return {
    id: quizBank?.id || workspace.quizBankId || workspace.id,
    projectId: workspace.id,
    title: docModel.title || workspace.title,
    settings: {
      ...baseSettings,
      ...(requireSchoolAuth !== undefined ? { requireSchoolAuth } : {}),
      ...(maxAttempts !== undefined ? { maxAttempts } : {}),
    },
    questions: baseQuestions,
    sync: quizBank?.sync || workspace.sync,
  };
}

export async function publishQuizToStudentPortal(params: {
  workspace: ProjectWorkspace;
  quizBank?: QuizBank | null;
  document: StudyDocument;
  requireSchoolAuth?: boolean;
  maxAttempts?: number;
  rotatePin?: boolean;
  firestoreOverride?: Firestore | null;
}): Promise<PublishedQuizResponse> {
  const { workspace, document: docModel } = params;
  const authState = useAuthSyncStore.getState();
  const isAuthedTeacher =
    authState.authStatus === 'authenticated' &&
    authState.isTeacherVerified &&
    Boolean(authState.user);

  const db = params.firestoreOverride !== undefined ? params.firestoreOverride : getFirebaseFirestore();
  const canUseCloud = Boolean(isAuthedTeacher && isOnline() && isFirebaseConfigured() && db);

  const quizId = workspace.publishedTargets?.studentQuizId || workspace.quizBankId || workspace.id;
  const oldPin = workspace.publishedTargets?.studentQuizPin;

  const pin =
    oldPin && !params.rotatePin
      ? oldPin
      : await generateSixDigitPin(
          canUseCloud && db
            ? async (candidate) => {
                if (candidate === oldPin) return false;
                const snap = await getDoc(doc(db, 'quizPins', candidate));
                return snap.exists();
              }
            : undefined
        );

  const effectiveQuizBank = buildEffectiveQuizBank(
    workspace,
    params.quizBank,
    docModel,
    params.requireSchoolAuth,
    params.maxAttempts
  );
  if (effectiveQuizBank.questions.length === 0) {
    throw new Error('Lekce neobsahuje žádné testové otázky k publikování.');
  }

  const now = new Date().toISOString();
  const publicPayload = stripAnswerKeysForStudent(effectiveQuizBank, {
    quizId,
    workspaceId: workspace.id,
    pin,
    title: docModel.title || workspace.title,
    subject: docModel.subject,
    targetClass: docModel.targetClass,
    isActive: true,
    ownerUid: authState.user?.uid || 'guest',
    ownerEmail: authState.user?.email || '',
    publishedAt: now,
  });

  const leakCheck = verifyNoAnswerKeyLeak(publicPayload);
  if (!leakCheck.safe) {
    throw new Error(
      `Bezpečnostní pojistka zablokovala publikaci: detekovány klíče odpovědí (${leakCheck.leakedKeys.join(', ')}).`
    );
  }

  if (canUseCloud && db && authState.user) {
    const privateKey = extractPrivateAnswerKey(
      effectiveQuizBank,
      authState.user.uid,
      authState.user.email,
      quizId
    );

    const batch = writeBatch(db);
    batch.set(doc(db, 'quizzes', quizId), stripUndefinedDeep(publicPayload));
    batch.set(doc(db, 'quizAnswerKeys', quizId), stripUndefinedDeep(privateKey));
    batch.set(
      doc(db, 'quizPins', pin),
      stripUndefinedDeep({
        pin,
        quizId,
        title: publicPayload.title,
        isActive: true,
        requireSchoolAuth: publicPayload.requireSchoolAuth,
        ownerUid: authState.user.uid,
        updatedAt: now,
      })
    );
    if (oldPin && oldPin !== pin) {
      batch.delete(doc(db, 'quizPins', oldPin));
    }
    await batch.commit();
  }

  await useWorkspaceStore.getState().updatePublishedTargets({
    studentQuizPin: pin,
    studentQuizId: quizId,
    studentQuizActive: true,
    studentQuizRequireSchoolAuth: publicPayload.requireSchoolAuth,
    studentQuizPublishedAt: now,
    studentQuizPublishMode: canUseCloud ? 'cloud' : 'local_fallback',
  });

  return {
    mode: canUseCloud ? 'cloud' : 'local_fallback',
    pin,
    quizId,
    shareUrl: buildStudentQuizShareUrl(pin),
  };
}

export async function toggleQuizActive(params: {
  quizId: string;
  pin?: string;
  isActive: boolean;
  firestoreOverride?: Firestore | null;
}): Promise<void> {
  const authState = useAuthSyncStore.getState();
  const db =
    params.firestoreOverride !== undefined ? params.firestoreOverride : getFirebaseFirestore();
  const canUseCloud = Boolean(
    authState.authStatus === 'authenticated' &&
      authState.isTeacherVerified &&
      isOnline() &&
      isFirebaseConfigured() &&
      db
  );

  if (canUseCloud && db) {
    await updateDoc(doc(db, 'quizzes', params.quizId), { isActive: params.isActive });
    if (params.pin) {
      await updateDoc(doc(db, 'quizPins', params.pin), { isActive: params.isActive });
    }
  }

  await useWorkspaceStore.getState().updatePublishedTargets({
    studentQuizActive: params.isActive,
  });
}

export async function publishDocumentSnapshot(params: {
  workspace: ProjectWorkspace;
  document: StudyDocument;
  quizPin?: string;
  firestoreOverride?: Firestore | null;
}): Promise<PublishedDocShareResponse> {
  const authState = useAuthSyncStore.getState();
  const db =
    params.firestoreOverride !== undefined ? params.firestoreOverride : getFirebaseFirestore();
  const canUseCloud = Boolean(
    authState.authStatus === 'authenticated' &&
      authState.isTeacherVerified &&
      authState.user &&
      isOnline() &&
      isFirebaseConfigured() &&
      db
  );

  const shareId = params.workspace.publishedTargets?.studentShareId || params.workspace.id;
  const cleanDocument = stripStudyDocumentForPublicRead(params.document);
  const leakCheck = verifyNoAnswerKeyLeak(cleanDocument);
  if (!leakCheck.safe) {
    throw new Error(
      `Bezpečnostní pojistka zablokovala sdílení výpisků: detekovány klíče odpovědí (${leakCheck.leakedKeys.join(', ')}).`
    );
  }
  const now = new Date().toISOString();

  if (canUseCloud && db && authState.user) {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'sharedDocuments', shareId),
      stripUndefinedDeep({
        shareId,
        workspaceId: params.workspace.id,
        ownerUid: authState.user.uid,
        isActive: true,
        ...(params.quizPin ? { quizPin: params.quizPin } : {}),
        publishedAt: now,
        document: cleanDocument,
      })
    );
    await batch.commit();
  }

  await useWorkspaceStore.getState().updatePublishedTargets({
    studentShareId: shareId,
    studentSharePublishedAt: now,
    studentSharePublishMode: canUseCloud ? 'cloud' : 'local_fallback',
  });

  return {
    mode: canUseCloud ? 'cloud' : 'local_fallback',
    shareId,
    shareUrl: buildStudentReadShareUrl(shareId),
  };
}

export async function lookupSharedDocument(
  shareId: string,
  deps?: {
    firestore?: Firestore | null;
    isConfigured?: () => boolean;
    storage?: StorageClient;
  }
): Promise<SharedDocumentRecord | null> {
  const clean = (shareId || '').trim();
  if (!clean) return null;

  if (clean === 'current') {
    const wsState = useWorkspaceStore.getState();
    if (!wsState.legacyDocument) return null;
    return {
      shareId: 'current',
      workspaceId: wsState.activeWorkspaceId || undefined,
      isActive: true,
      quizPin: wsState.workspace?.publishedTargets?.studentQuizPin,
      document: stripStudyDocumentForPublicRead(wsState.legacyDocument),
    };
  }

  const configured = (deps?.isConfigured || isFirebaseConfigured)();
  if (configured) {
    try {
      const db = deps?.firestore !== undefined ? deps.firestore : getFirebaseFirestore();
      if (db) {
        const snap = await getDoc(doc(db, 'sharedDocuments', clean));
        if (snap.exists()) {
          const data = snap.data() as SharedDocumentRecord;
          if (data.isActive !== false && data.document) {
            return {
              ...data,
              shareId: clean,
              document: stripStudyDocumentForPublicRead(data.document),
            };
          }
        }
      }
    } catch {
      /* Fallback na lokální IDB */
    }
  }

  const summaries = deps?.storage
    ? await deps.storage.listWorkspaces()
    : await listWorkspaces();

  for (const s of summaries) {
    const bundle = deps?.storage
      ? await deps.storage.loadWorkspaceBundle(s.id)
      : await loadWorkspaceBundle(s.id);
    if (!bundle) continue;
    if (
      bundle.workspace.id === clean ||
      bundle.workspace.publishedTargets?.studentShareId === clean
    ) {
      const legacy = canonicalToLegacyBundle(bundle);
      return {
        shareId: clean,
        workspaceId: bundle.workspace.id,
        isActive: true,
        quizPin: bundle.workspace.publishedTargets?.studentQuizPin,
        document: stripStudyDocumentForPublicRead(legacy.document),
      };
    }
  }

  return null;
}

export async function fetchQuizAttempts(
  quizId: string,
  ownerUid: string,
  firestoreOverride?: Firestore | null
): Promise<QuizAttemptRecord[]> {
  const db = firestoreOverride !== undefined ? firestoreOverride : getFirebaseFirestore();
  if (!db || !quizId || !ownerUid) return [];

  const q = query(
    collection(db, 'attempts'),
    where('quizId', '==', quizId),
    where('ownerUid', '==', ownerUid)
  );
  const snap = await getDocs(q);
  const records: QuizAttemptRecord[] = snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    const submitted = data.submittedAt as { toDate?: () => Date } | string | undefined;
    const submittedAtIso =
      submitted && typeof submitted === 'object' && typeof submitted.toDate === 'function'
        ? submitted.toDate().toISOString()
        : typeof submitted === 'string'
          ? submitted
          : '';
    return {
      id: d.id,
      quizId: String(data.quizId || quizId),
      pin: typeof data.pin === 'string' ? data.pin : null,
      studentName: String(data.studentName || 'Anonymní student'),
      studentEmail: typeof data.studentEmail === 'string' ? data.studentEmail : null,
      studentClass: typeof data.studentClass === 'string' ? data.studentClass : '',
      score: Number(data.score ?? 0),
      maxScore: Number(data.maxScore ?? 0),
      percent: Number(data.percent ?? 0),
      grade: Number(data.grade ?? 5),
      passed: Boolean(data.passed),
      cheated: Boolean(data.cheated),
      cheatReason: typeof data.cheatReason === 'string' ? data.cheatReason : null,
      durationSec: Number(data.durationSec ?? 0),
      submittedAtIso,
      antiCheatLog: data.antiCheatLog as QuizAttemptRecord['antiCheatLog'],
    };
  });

  return records.sort((a, b) => b.submittedAtIso.localeCompare(a.submittedAtIso));
}

export function buildAttemptsCsv(attempts: QuizAttemptRecord[]): string {
  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    if (/[",\n;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'Student',
    'Email',
    'Trida',
    'Body',
    'Max_bodu',
    'Procenta',
    'Znamka',
    'Cas_sek',
    'Penalizovana_varovani',
    'Podvadeni',
    'Odevzdano',
  ];

  const rows = attempts.map((a) =>
    [
      a.studentName,
      a.studentEmail || '',
      a.studentClass || '',
      a.score,
      a.maxScore,
      a.percent,
      a.grade,
      a.durationSec,
      a.antiCheatLog?.penalizedIncidents ?? 0,
      a.cheated ? 'ANO' : 'NE',
      a.submittedAtIso,
    ]
      .map(escapeCsv)
      .join(';')
  );

  return [headers.join(';'), ...rows].join('\n');
}

export function exportAttemptsCsv(attempts: QuizAttemptRecord[], titleHint = 'vysledky-kvizu'): void {
  const csv = buildAttemptsCsv(attempts);
  const safe = titleHint
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  downloadText(`\uFEFF${csv}`, `${safe || 'vysledky'}-pokusy.csv`, 'text/csv;charset=utf-8');
}
