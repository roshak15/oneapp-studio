import type { DocumentSource } from './document';
import type { ContentBlock, SlideLayout } from './content';

export type SlideType =
  | 'theory'
  | 'code_walkthrough'
  | 'terminal_output'
  | 'network_topology'
  | 'table'
  | 'embed'
  | 'image'
  | 'blocks';
export type PresentationTemplate = 'default' | 'op2';

export interface CodeBlock {
  language: string;
  highlight_lines?: string;
  snippet: string;
}

export interface TerminalBlock {
  command: string;
  output: string;
}

export interface EmbedBlock {
  url: string;
  title?: string;
  height?: string;
}

export interface ImageItem {
  url: string;
  caption?: string;
}

export interface TableBlock {
  headers: string[];
  rows: string[][];
}

export interface VisualBlock {
  title?: string;
  text: string;
  icon?: string; // lucide icon name or emoji
}

export interface SlideContent {
  bullet_points?: string[];
  code?: CodeBlock;
  mermaid_diagram?: string;
  terminal?: TerminalBlock;
  table?: TableBlock;
  embed?: EmbedBlock;
  images?: ImageItem[];
  blocks?: VisualBlock[];
  blocks_style?: 'grid' | 'list' | 'timeline';
}

export interface Slide {
  id: string;
  title: string;
  type: SlideType;
  content: SlideContent;
  /** Optional Phase 2 canonical multi-block fields */
  layout?: SlideLayout;
  primaryBlocks?: ContentBlock[];
  secondaryBlocks?: ContentBlock[];
  sourceSectionId?: string;
  teacher_notes?: string;
  /** Undefined inherits the presentation setting; only markers, not text, are hidden. */
  show_bullet_markers?: boolean;
  watermark?: boolean;
  watermark_opacity?: number;
  font_heading?: string;
  font_body?: string;
  text_color?: string;
  color_heading?: string;
  color_body?: string;
  op2_color_scheme?: 'white' | 'blue';
}

export interface LectureDeck {
  title: string;
  subject: string;
  author: string;
  slides: Slide[];
  template?: PresentationTemplate;
  lessonPartIndex?: number;
  lessonPartTotal?: number;
  durationMinutes?: number;
  show_bullet_markers?: boolean;
  watermark?: boolean;
  watermark_opacity?: number;
  font_heading?: string;
  font_body?: string;
  text_color?: string;
  color_heading?: string;
  color_body?: string;
  op2_color_scheme?: 'white' | 'blue';
  sources?: DocumentSource[];
}
