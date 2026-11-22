import type { DocumentChart, ReviewQuestion } from './document';
import type { CurriculumRef } from './curriculum';
import type { SyncMetadata } from './workspace';

export interface SourceCitation {
  id: string;
  label: string;
  url?: string;
  locator?: string;
  kind: 'docs' | 'manpage' | 'book' | 'web' | 'rfc' | 'video' | 'other';
}

export interface SourceMaterial {
  id: string;
  projectId: string;
  originType: 'markdown' | 'docx' | 'pdf' | 'ai_generated' | 'json_import';
  fileName?: string;
  rawText: string;
  detectedScope?: {
    totalMinutes?: number;
    lessonCount?: number;
    environmentHint?: string;
  };
  citations: SourceCitation[];
  sync: SyncMetadata;
}

export type ContentBlock =
  | { id: string; kind: 'markdown_prose'; markdown: string }
  | { id: string; kind: 'bullets'; items: string[]; ordered?: boolean }
  | { id: string; kind: 'code'; language: string; filename?: string; snippet: string; highlightLines?: number[] }
  | { id: string; kind: 'terminal'; command: string; output: string; prompt?: string }
  | { id: string; kind: 'table'; caption?: string; headers: string[]; rows: string[][] }
  | { id: string; kind: 'callout'; variant: 'info' | 'warning' | 'tip' | 'exam' | 'success'; title: string; markdown: string }
  | { id: string; kind: 'mermaid'; code: string; caption?: string }
  | { id: string; kind: 'image'; url: string; alt: string; caption?: string }
  | { id: string; kind: 'embed'; url: string; title?: string; heightPx?: number }
  | { id: string; kind: 'chart'; chart: DocumentChart };

export interface DocumentSection {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  lessonPartIndex?: number;
  blocks: ContentBlock[];
  children: DocumentSection[];
}

export interface LessonDocument {
  id: string;
  projectId: string;
  sourceId?: string;
  title: string;
  subtitle?: string;
  summary: string;
  learningObjectives: string[];
  sections: DocumentSection[];
  reviewQuestions?: ReviewQuestion[];
  school?: string;
  maturitaTopic?: number;
  citationIds: string[];
  sync: SyncMetadata;
}

export type SlideLayout =
  | 'title_hero'
  | 'single_column'
  | 'split_2col'
  | 'grid_cards'
  | 'table_focus'
  | 'code_focus';

export interface Slide {
  id: string;
  order: number;
  title: string;
  layout: SlideLayout;
  primaryBlocks: ContentBlock[];
  secondaryBlocks?: ContentBlock[];
  teacherNotes?: string;
  sourceSectionId?: string;
}

export interface PresentationDeck {
  id: string;
  projectId: string;
  sourceId?: string;
  title: string;
  lessonPartIndex: number;
  lessonPartTotal: number;
  durationMinutes: number;
  template: 'default' | 'op2';
  slides: Slide[];
  sync: SyncMetadata;
}

export type QuestionType =
  | 'multiple_choice'
  | 'multiple_select'
  | 'true_false'
  | 'short_answer'
  | 'open_ended';

export interface QuizQuestion {
  id: string;
  order: number;
  type: QuestionType;
  prompt: string;
  codeSnippet?: { language: string; code: string };
  options?: string[];
  points: number;
  difficulty: 'easy' | 'medium' | 'hard';
  category?: 'teorie' | 'kod' | 'konfigurace';
  answerKey: {
    correctIndex?: number;
    correctIndices?: number[];
    expectedText?: string;
    acceptedVariants?: string[];
  };
  explanation?: string;
  curriculumRefs?: CurriculumRef[];
}

export interface QuizBank {
  id: string;
  projectId: string;
  title: string;
  settings: {
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    antiCheatMode: 'off' | 'warn_threshold' | 'strict';
    maxBlurWarnings: number;
    timeLimitMinutes?: number;
    passingScorePercent: number;
    requireSchoolAuth?: boolean;
    maxAttempts?: number;
  };
  questions: QuizQuestion[];
  sync: SyncMetadata;
}

export interface CmdLabAssignment {
  id: string;
  packId: string;
  title: string;
  requiredMinScore?: number;
  curriculumRefs?: CurriculumRef[];
}
