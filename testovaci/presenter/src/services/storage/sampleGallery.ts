import type { LectureDeck } from '../../core/types/presentation';
import type { StudyDocument } from '../../core/types/document';
import { legacyBundleToCanonical } from '../../core/types/legacy';
import type { WorkspaceBundle } from '../../core/types/workspace';
import { createUuid } from '../../core/utils/ids';
import { detectSubjectTheme, type SubjectTheme } from '../../shared/theme/subjectTheme';
import { SAMPLE_DECKS } from './sampleDecks';
import { SAMPLE_DOCUMENTS } from './sampleDocuments';

export interface SampleTemplate {
  id: 'os_processes' | 'ps_sockets' | 'www_servers' | 'www_servers_v2';
  title: string;
  subtitle: string;
  subject: string;
  subjectTheme: SubjectTheme;
  recommendedClass: string;
  description: string;
  slidesCount: number;
  sectionsCount: number;
  questionsCount: number;
}

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

const RAW_SAMPLE_PAIRS: Record<
  SampleTemplate['id'],
  {
    recommendedClass: string;
    description: string;
    deck: LectureDeck;
    document: StudyDocument;
  }
> = {
  os_processes: {
    recommendedClass: '3Op / 4Op',
    description:
      'Kompletní ukázková lekce: životní cyklus procesu, fork()/exec(), signály, démoni, výpisky a kvíz.',
    deck: SAMPLE_DECKS.os_processes,
    document: SAMPLE_DOCUMENTS.os_processes,
  },
  ps_sockets: {
    recommendedClass: '2Op / 3Op',
    description:
      'Síťová komunikace na úrovni TCP/UDP socketů, stavový automat TCP a praktické ukázky v Pythonu.',
    deck: SAMPLE_DECKS.ps_sockets,
    document: SAMPLE_DOCUMENTS.ps_sockets,
  },
  www_servers: {
    recommendedClass: '4Op',
    description:
      'Klient–server architektura, přehled prohlížečů a WWW serverů s podíly, Apache (httpd, httpd.conf, .htaccess, vhosts) na AlmaLinuxu, Nginx, Reverse Proxy, Caddy a HTTPS.',
    deck: SAMPLE_DECKS.www_servers,
    document: SAMPLE_DOCUMENTS.www_servers,
  },
  www_servers_v2: {
    recommendedClass: '4Op',
    description:
      'Verze II (po pedagogickém a Playwright auditu): 28 odlehčených snímků s aktivizací, diagnostikou curl/SELinux (403/502), zachovanými šablonami kódu a Bloomovým kvízem.',
    deck: SAMPLE_DECKS.www_servers_v2,
    document: SAMPLE_DOCUMENTS.www_servers_v2,
  },
};

export const SAMPLE_TEMPLATES: readonly SampleTemplate[] = Object.freeze(
  (Object.keys(RAW_SAMPLE_PAIRS) as Array<SampleTemplate['id']>).map((id) => {
    const pair = RAW_SAMPLE_PAIRS[id];
    return Object.freeze({
      id,
      title: pair.deck.title,
      subtitle: pair.document.subtitle || pair.document.summary.slice(0, 110),
      subject: pair.deck.subject,
      subjectTheme: detectSubjectTheme(pair.deck.subject),
      recommendedClass: pair.recommendedClass,
      description: pair.description,
      slidesCount: pair.deck.slides.length,
      sectionsCount: pair.document.sections.length,
      questionsCount: pair.document.quiz_bank?.length || pair.document.review_questions.length,
    });
  })
);

export function getSampleTemplate(sampleId: string): SampleTemplate | undefined {
  return SAMPLE_TEMPLATES.find((t) => t.id === sampleId);
}

export function getSampleTemplatePreview(sampleId: string): {
  template: SampleTemplate;
  deck: LectureDeck;
  document: StudyDocument;
} | null {
  const template = getSampleTemplate(sampleId);
  if (!template) return null;
  const pair = RAW_SAMPLE_PAIRS[template.id];
  return {
    template,
    deck: cloneValue(pair.deck),
    document: cloneValue(pair.document),
  };
}

export function createWorkspaceFromSample(
  sampleId: string,
  options?: {
    teacherName?: string;
    ownerUid?: string;
    deviceId?: string;
  }
): WorkspaceBundle {
  const preview = getSampleTemplatePreview(sampleId);
  if (!preview) {
    throw new Error(`Neznámá ukázková šablona: ${sampleId}`);
  }

  const workspaceId = createUuid();
  const deck = preview.deck;
  const doc = preview.document;

  const teacherName = options?.teacherName?.trim();
  if (teacherName) {
    deck.author = teacherName;
    doc.author = teacherName;
  }

  doc.id = createUuid();
  deck.slides = deck.slides.map((s) => ({
    ...s,
    id: createUuid(),
  }));
  doc.sections = doc.sections.map((sec) => ({
    ...sec,
    id: createUuid(),
  }));
  if (doc.quiz_bank) {
    doc.quiz_bank = doc.quiz_bank.map((q) => ({
      ...q,
      id: createUuid(),
    }));
  }

  return legacyBundleToCanonical({
    id: workspaceId,
    title: doc.title || deck.title,
    deck,
    document: doc,
    ownerUid: options?.ownerUid || 'guest',
    deviceId: options?.deviceId || 'local-device',
    baseRevision: 0,
    localRevision: 1,
    syncStatus: 'local',
  });
}
