import type { SyncMetadata } from './workspace';

export type ClassCode = '2Op' | '3Op' | '4Op' | '4Ky' | string;

export interface TopicItem {
  id: string;
  order: number;
  title: string;
  maturitaTopicNumber?: number;
}

export interface ThematicUnit {
  id: string;
  order: number;
  period: string;
  monthIndex?: number;
  title: string;
  allocatedHours: number;
  topics: TopicItem[];
}

export interface LabExercise {
  id: string;
  order: number;
  displayNumber: string;
  title: string;
  recommendedCmdLabPacks?: string[];
}

export interface CurriculumPlan {
  id: string;
  classCode: ClassCode;
  subjectName: string;
  subjectTheme: 'os' | 'net' | 'cyber';
  grade: 1 | 2 | 3 | 4;
  schoolYear: string;
  fieldOfStudy: string;
  teachers: string[];
  hoursTotal: number;
  hoursLecture: number;
  hoursLab: number;
  weeklyHours: { lecture: number; lab: number };
  units: ThematicUnit[];
  labs: LabExercise[];
  sourceFileName?: string;
  sourceStoragePath?: string;
  sync: SyncMetadata;
}

export interface CurriculumRef {
  planId: string;
  classCode: ClassCode;
  unitId?: string;
  topicId?: string;
  labId?: string;
}
