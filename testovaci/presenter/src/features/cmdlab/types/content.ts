import { z } from 'zod';

export type BlockType = 'cmd' | 'op' | 'arg' | 'flag';
export type BlockRole = 'required' | 'optional' | 'distractor' | 'connector';
export type TaskMode = 'builder' | 'logforge';
export type SafetyLevel = 'safe' | 'destructive';
export type GradeMode = 'command' | 'output';

export const BlockSchema = z.object({
  id: z.string(),
  text: z.string(),
  type: z.enum(['cmd', 'op', 'arg', 'flag']),
  role: z.enum(['required', 'optional', 'distractor', 'connector']),
  misconception: z.string().optional(),
  auto: z.boolean().optional(),
});

export type Block = z.infer<typeof BlockSchema>;

export const ErrorRuleSchema = z.object({
  when: z.string(), // e.g. "usesBlock:-v", "missing:access.log", "order:sort<uniq", "count:>3", "regex:^...$"
  message: z.string(),
});

export type ErrorRule = z.infer<typeof ErrorRuleSchema>;

export const DatasetSchema = z.object({
  type: z.enum(['text', 'csv', 'json', 'table']),
  lines: z.array(z.string()),
});

export type Dataset = z.infer<typeof DatasetSchema>;

export const SafetyQuizSchema = z.object({
  question: z.string(),
  options: z.array(z.string()),
  correctIndex: z.number(),
});

export type SafetyQuiz = z.infer<typeof SafetyQuizSchema>;

export const TaskSchema = z.object({
  id: z.string(),
  mode: z.enum(['builder', 'logforge']),
  difficulty: z.number().int().min(1).max(5),
  title: z.string(),
  brief: z.string(),
  concept: z.string().optional(),
  dataset: z.string().optional(),
  blocks: z.array(BlockSchema),
  solutions: z.array(z.string()).optional(),
  referenceSolution: z.string().optional(),
  targetPreview: z.array(z.string()).optional(),
  expectedOutput: z.array(z.string()).nullable().optional(),
  gradeBy: z.enum(['command', 'output']).optional(),
  hints: z.array(z.string()).optional(),
  explanation: z.string(),
  errorRules: z.array(ErrorRuleSchema).optional(),
  safety: z.enum(['safe', 'destructive']).optional(),
  safetyQuiz: SafetyQuizSchema.optional(),
});

export type Task = z.infer<typeof TaskSchema>;

export const ContentPackSchema = z.object({
  $schema: z.string().optional(),
  packId: z.string(),
  title: z.string(),
  subtitle: z.string().optional(),
  lang: z.enum(['cs', 'en']),
  author: z.string().optional(),
  version: z.string(),
  estimatedMinutes: z.number().int().positive(),
  tags: z.array(z.string()).optional(),
  datasets: z.record(DatasetSchema),
  tasks: z.array(TaskSchema),
});

export type ContentPack = z.infer<typeof ContentPackSchema>;

export interface LastResultRecord {
  success: boolean;
  command?: string;
  output?: string[];
  errorMessage?: string;
  timestamp: number;
}

export interface StudentTaskProgress {
  taskId: string;
  completed: boolean;
  score: number;
  stars: number; // 0..3
  hintsUsed: number;
  attempts: number;
  lastResult: LastResultRecord | null;
  completedAt?: number;
}

export interface StudentPackProgress {
  packId: string;
  studentName: string;
  startedAt: number;
  completedAt?: number;
  totalScore: number;
  currentTaskIndex: number;
  tasks: Record<string, StudentTaskProgress>;
}
