import { CodeBlock, TerminalBlock, TableBlock, EmbedBlock } from './presentation';
import type { ContentBlock, QuizBank, SourceCitation } from './content';

/** Sdílený typ vloženého obsahu – definice je v presentation.ts, tady jen re-export. */
export type { EmbedBlock };

export type CalloutType = 'info' | 'warning' | 'tip' | 'exam' | 'success';

export interface CalloutBox {
  type: CalloutType;
  title: string;
  content: string;
}

export type ChartType = 'bar' | 'comparison' | 'doughnut' | 'timeline';

export interface ChartDataSeries {
  label: string;
  value: number;
  color?: string;
  unit?: string;
}

export interface DocumentChart {
  type: ChartType;
  title: string;
  description?: string;
  data: ChartDataSeries[];
  xAxisLabel?: string;
  yAxisLabel?: string;
}

export interface ReviewQuestion {
  id: string;
  question: string;
  answer?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  category?: 'teorie' | 'kod' | 'konfigurace';
}


/**
 * Zdroj, ze kterého materiál vychází. NotebookLM umí vrátit názvy svých
 * podkladů — díky tomu má student u výpisků citaci, odkud se učí.
 */
export interface DocumentSource {
  title: string;
  /** Odkaz, pokud je zdroj online. */
  url?: string;
  /** Např. „skripta, s. 42“ nebo „přednáška 3“. */
  locator?: string;
  /** Typ podkladu — kniha, web, RFC, dokumentace, video… */
  kind?: string;
}

export interface DocumentSection {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  content: string; // Markdown or rich text paragraph
  bullet_points?: string[];
  callout?: CalloutBox;
  code?: CodeBlock;
  terminal?: TerminalBlock;
  mermaid_diagram?: string;
  chart?: DocumentChart;
  table?: TableBlock;
  embed?: EmbedBlock;
  subsections?: DocumentSection[];
  /** Optional Phase 2 unlimited multi-block list & lesson split metadata */
  blocks?: ContentBlock[];
  lessonPartIndex?: number;
  sourceHash?: string;
}

export interface StudyDocument {
  id: string;
  title: string;
  subtitle?: string;
  subject: string;
  author: string;
  school: string;
  targetClass?: string;
  date: string;
  tags: string[];
  summary: string;
  learning_objectives: string[];
  sections: DocumentSection[];
  review_questions: ReviewQuestion[];
  quiz_bank?: QuizQuestion[];
  quiz_settings?: QuizBank['settings'];
  /** Seznam použitých zdrojů (z NotebookLM nebo doplněný ručně). */
  sources?: DocumentSource[];
  /** Strukturované citace z AST parseru. */
  citations?: SourceCitation[];
  /** Číslo maturitního okruhu, ke kterému materiál patří (1–25). */
  maturitaTopic?: number;
  /** Volitelné propojení na konkrétní CmdLab praktický balíček. */
  cmdlabPackId?: string;
}

export interface QuizQuestion {
  id: string;
  text: string;
  type: 'multiple_choice' | 'multiple_select' | 'true_false' | 'short_answer' | 'open_ended';
  options?: string[]; // for multiple_choice and multiple_select
  correct_index?: number; // for multiple_choice (single correct)
  correct_indices?: number[]; // for multiple_select (multiple correct)
  correct_answer?: string; // for short_answer and open_ended (rubric/expected)
  accepted_variants?: string[]; // for short_answer accepted variations
  code_snippet?: { language: string; code: string };
  points: number;
  feedback?: string; // shown after answering
}
