import type { CurriculumRef } from './curriculum';
import type {
  CmdLabAssignment,
  LessonDocument,
  PresentationDeck,
  QuizBank,
  SourceMaterial,
} from './content';
import type { LectureDeck } from './presentation';
import type { StudyDocument } from './document';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'conflict';

export interface ConflictRemoteSnapshot {
  contentHash: string;
  revision: number;
  updatedAt: string;
  updatedByEmail: string;
  payload: unknown;
}

export interface SyncMetadata {
  localDraftId: string;
  deviceId: string;
  ownerUid: string | 'guest';
  visibility: 'private' | 'school_shared' | 'published';
  contentHash: string;
  baseRevision: number;
  localRevision: number;
  updatedAt: string;
  syncStatus: SyncStatus;
  lastSyncedHash?: string;
  lastSyncedAt?: string;
  importedSourceHash?: string;
  importedResultHash?: string;
  conflictRemoteSnapshot?: ConflictRemoteSnapshot;
  deletedAt?: string | null;
}

export type AiProviderId = 'gemini' | 'openai' | 'claude' | 'ollama';

export interface ProjectWorkspace {
  id: string;
  title: string;
  subjectTheme: 'os' | 'net' | 'cyber';
  authors: string[];
  tags: string[];
  curriculumRefs: CurriculumRef[];
  sourceIds: string[];
  documentIds: string[];
  deckIds: string[];
  quizBankId?: string;
  cmdLabAssignments: CmdLabAssignment[];
  publishedTargets?: {
    githubPagesUrls?: string[];
    classroomLastSharedAt?: string;
    studentQuizPin?: string;
    studentQuizId?: string;
    studentQuizActive?: boolean;
    studentQuizRequireSchoolAuth?: boolean;
    studentQuizPublishedAt?: string;
    studentQuizPublishMode?: 'cloud' | 'local_fallback';
    studentShareId?: string;
    studentSharePublishedAt?: string;
    studentSharePublishMode?: 'cloud' | 'local_fallback';
  };
  sync: SyncMetadata;
  /** Phase 1 lossless bridge for existing editors/exporters until Phase 2 multi-block UI */
  legacySnapshot?: {
    deck: LectureDeck;
    document: StudyDocument;
  };
}

export interface WorkspaceSummary {
  id: string;
  title: string;
  subjectTheme: 'os' | 'net' | 'cyber';
  authors: string[];
  tags: string[];
  curriculumRefs: CurriculumRef[];
  slidesCount: number;
  sectionsCount: number;
  questionsCount: number;
  sync: SyncMetadata;
}

export interface WorkspaceBundle {
  workspace: ProjectWorkspace;
  sourceMaterial?: SourceMaterial;
  document: LessonDocument;
  decks: PresentationDeck[];
  quizBank?: QuizBank;
}

export interface AppSettings {
  id: 'app_settings';
  colorScheme: 'light' | 'dark' | 'system';
  defaultSubjectTheme: 'os' | 'net' | 'cyber';
  teacherProfile: {
    displayName?: string;
    email?: string;
    schoolName: string;
  };
  ai: {
    activeProvider: AiProviderId;
    providers: {
      gemini: { apiKey: string; model: string };
      openai: { apiKey: string; model: string };
      claude: { apiKey: string; model: string };
      ollama: { baseUrl: string; model: string };
    };
  };
  publish: {
    mode: 'school_proxy' | 'personal_pat';
    githubOwner: string;
    githubRepo: string;
    githubBranch: string;
    personalPat?: string;
  };
  migratedLegacyFlags: {
    aiUnifiedV2: boolean;
    localProjectsV2: boolean;
  };
}

export interface WorkspaceMeta {
  id: 'workspace_meta';
  lastOpenedProjectId: string | null;
  deviceId: string;
}

export interface SyncOutboxItem {
  id: string;
  entityType: 'workspace' | 'document' | 'deck' | 'quizBank' | 'source' | 'plan';
  entityId: string;
  workspaceId?: string;
  operation: 'UPSERT' | 'DELETE';
  payload: unknown;
  createdAt: string;
  retryCount: number;
  lastError?: string;
  nextRetryAt?: string;
}
