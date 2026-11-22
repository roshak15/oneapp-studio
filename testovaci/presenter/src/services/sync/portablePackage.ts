import { z } from 'zod';
import type { CurriculumPlan } from '../../core/types/curriculum';
import type { WorkspaceBundle } from '../../core/types/workspace';
import { downloadJson } from '../../core/utils/download';
import {
  getStorageClient,
  type StorageClient,
} from '../storage/idbClient';
import { computeBundleContentHash } from './bundleHash';

const SyncMetadataSchema = z
  .object({
    localDraftId: z.string().min(1),
    deviceId: z.string().min(1),
    ownerUid: z.string().min(1),
    visibility: z.enum(['private', 'school_shared', 'published']),
    contentHash: z.string(),
    baseRevision: z.number().int().min(0),
    localRevision: z.number().int().min(0),
    updatedAt: z.string().min(1),
    syncStatus: z.enum(['local', 'syncing', 'synced', 'conflict']),
    lastSyncedHash: z.string().optional(),
    lastSyncedAt: z.string().optional(),
    deletedAt: z.string().nullable().optional(),
  })
  .passthrough();

const ProjectWorkspaceSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    subjectTheme: z.enum(['os', 'net', 'cyber']),
    authors: z.array(z.string()),
    tags: z.array(z.string()),
    curriculumRefs: z.array(
      z
        .object({
          planId: z.string().min(1),
          classCode: z.string().min(1),
          unitId: z.string().optional(),
          topicId: z.string().optional(),
          labId: z.string().optional(),
        })
        .passthrough()
    ),
    sourceIds: z.array(z.string()),
    documentIds: z.array(z.string()),
    deckIds: z.array(z.string()),
    quizBankId: z.string().optional(),
    cmdLabAssignments: z.array(z.record(z.string(), z.unknown())),
    sync: SyncMetadataSchema,
  })
  .passthrough();

const LessonDocumentSchema = z
  .object({
    id: z.string().min(1),
    projectId: z.string().min(1),
    title: z.string(),
    summary: z.string(),
    learningObjectives: z.array(z.string()),
    sections: z.array(z.record(z.string(), z.unknown())),
    citationIds: z.array(z.string()),
    sync: SyncMetadataSchema,
  })
  .passthrough();

const PresentationDeckSchema = z
  .object({
    id: z.string().min(1),
    projectId: z.string().min(1),
    title: z.string(),
    lessonPartIndex: z.number(),
    lessonPartTotal: z.number(),
    durationMinutes: z.number(),
    template: z.enum(['default', 'op2']),
    slides: z.array(z.record(z.string(), z.unknown())),
    sync: SyncMetadataSchema,
  })
  .passthrough();

const WorkspaceBundleSchema = z.object({
  workspace: ProjectWorkspaceSchema,
  sourceMaterial: z
    .object({
      id: z.string().min(1),
      projectId: z.string().min(1),
      originType: z.enum(['markdown', 'docx', 'pdf', 'ai_generated', 'json_import']),
      rawText: z.string(),
      citations: z.array(z.record(z.string(), z.unknown())),
      sync: SyncMetadataSchema,
    })
    .passthrough()
    .optional(),
  document: LessonDocumentSchema,
  decks: z.array(PresentationDeckSchema),
  quizBank: z
    .object({
      id: z.string().min(1),
      projectId: z.string().min(1),
      title: z.string(),
      settings: z.record(z.string(), z.unknown()),
      questions: z.array(z.record(z.string(), z.unknown())),
      sync: SyncMetadataSchema,
    })
    .passthrough()
    .optional(),
});

const CurriculumPlanSchema = z
  .object({
    id: z.string().min(1),
    classCode: z.string().min(1),
    subjectName: z.string().min(1),
    units: z.array(z.record(z.string(), z.unknown())),
    labs: z.array(z.record(z.string(), z.unknown())),
  })
  .passthrough();

export const OneAppPortablePackageSchema = z.object({
  format: z.literal('oneapp-krz-package'),
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  exportedFromDeviceId: z.string().min(1),
  workspaces: z.array(WorkspaceBundleSchema).min(1),
  plans: z.array(CurriculumPlanSchema).optional(),
});

export interface OneAppPortablePackage {
  format: 'oneapp-krz-package';
  schemaVersion: 1;
  exportedAt: string;
  exportedFromDeviceId: string;
  workspaces: WorkspaceBundle[];
  plans?: CurriculumPlan[];
}

function cloneSafe<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

function sanitizeBundleForPortableExport(bundle: WorkspaceBundle): WorkspaceBundle {
  const cloned = cloneSafe(bundle);
  // Nikdy neexportovat transientní legacySnapshot ani případné citlivé hodnoty
  delete cloned.workspace.legacySnapshot;
  const computedHash = computeBundleContentHash(cloned);
  cloned.workspace.sync = {
    ...cloned.workspace.sync,
    contentHash: computedHash,
  };
  return cloned;
}

function slugifyFilePart(input: string): string {
  const normalized = (input || 'oneapp-lekce')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return normalized || 'oneapp-lekce';
}

export async function exportWorkspaceToPortablePackage(
  workspaceId: string,
  storageOverride?: StorageClient
): Promise<OneAppPortablePackage> {
  const storage = storageOverride || (await getStorageClient());
  const bundle = await storage.loadWorkspaceBundle(workspaceId);
  if (!bundle) {
    throw new Error(`Lekce „${workspaceId}“ nebyla v lokálním úložišti nalezena.`);
  }
  const meta = await storage.getWorkspaceMeta();
  const plans = await storage.listPlans();
  const referencedPlanIds = new Set(
    bundle.workspace.curriculumRefs.map((ref) => ref.planId)
  );
  const matchingPlans = plans.filter((p) => referencedPlanIds.has(p.id));

  return {
    format: 'oneapp-krz-package',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    exportedFromDeviceId: meta?.deviceId || bundle.workspace.sync.deviceId || 'local-device',
    workspaces: [sanitizeBundleForPortableExport(bundle)],
    ...(matchingPlans.length > 0 ? { plans: cloneSafe(matchingPlans) } : {}),
  };
}

export async function exportAllWorkspacesToPortablePackage(
  storageOverride?: StorageClient
): Promise<OneAppPortablePackage> {
  const storage = storageOverride || (await getStorageClient());
  const summaries = await storage.listWorkspaces();
  const bundles: WorkspaceBundle[] = [];
  for (const summary of summaries) {
    const bundle = await storage.loadWorkspaceBundle(summary.id);
    if (bundle) {
      bundles.push(sanitizeBundleForPortableExport(bundle));
    }
  }
  if (bundles.length === 0) {
    throw new Error('V lokální knihovně nejsou žádné lekce k exportu.');
  }
  const meta = await storage.getWorkspaceMeta();
  const plans = await storage.listPlans();

  return {
    format: 'oneapp-krz-package',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    exportedFromDeviceId: meta?.deviceId || 'local-device',
    workspaces: bundles,
    ...(plans.length > 0 ? { plans: cloneSafe(plans) } : {}),
  };
}

export function downloadPortablePackage(
  pkg: OneAppPortablePackage,
  titleHint?: string
): void {
  const datePart = new Date().toISOString().slice(0, 10);
  const baseName = slugifyFilePart(
    titleHint || pkg.workspaces[0]?.workspace.title || 'oneapp-knihovna'
  );
  downloadJson(pkg, `${baseName}-${datePart}.oneapp.json`);
}

export function parsePortablePackage(
  rawJson: string | unknown
): { ok: true; pkg: OneAppPortablePackage } | { ok: false; error: string } {
  let parsedValue: unknown = rawJson;
  if (typeof rawJson === 'string') {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      return { ok: false, error: 'Soubor .oneapp.json je prázdný.' };
    }
    try {
      parsedValue = JSON.parse(trimmed) as unknown;
    } catch {
      return {
        ok: false,
        error: 'Neplatný JSON formát v přenositelném balíčku .oneapp.json.',
      };
    }
  }

  if (!parsedValue || typeof parsedValue !== 'object' || Array.isArray(parsedValue)) {
    return {
      ok: false,
      error: 'Balíček .oneapp.json musí být JSON objekt.',
    };
  }

  const check = OneAppPortablePackageSchema.safeParse(parsedValue);
  if (!check.success) {
    const issue = check.error.issues[0];
    const path = issue?.path?.join('.') || 'kořen';
    return {
      ok: false,
      error: `Neplatná struktura balíčku .oneapp.json (${path}): ${issue?.message || 'neznámá chyba schématu'}.`,
    };
  }

  const typed = cloneSafe(check.data) as unknown as OneAppPortablePackage;
  for (const bundle of typed.workspaces) {
    delete bundle.workspace.legacySnapshot;
    const computed = computeBundleContentHash(bundle);
    if (!bundle.workspace.sync.contentHash) {
      bundle.workspace.sync.contentHash = computed;
    }
  }

  return { ok: true, pkg: typed };
}
