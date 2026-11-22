import { create } from 'zustand';
import type { ClassCode, CurriculumPlan } from '../types/curriculum';
import {
  deleteCurriculumPlan,
  listCurriculumPlans,
  listWorkspaces,
  loadWorkspaceBundle,
  saveCurriculumPlan,
  saveWorkspaceBundle,
  upsertCoalescedOutboxItem,
} from '../../services/storage/idbClient';
import { withWorkspaceStorageLock } from '../../services/storage/workspaceLock';
import { computeBundleContentHash } from '../../services/sync/bundleHash';
import { createUuid } from '../utils/ids';
import { getOutboxProcessorInstance, useAuthSyncStore } from './useAuthSyncStore';
import {
  buildDefaultCurriculumPlans,
} from '../../features/curriculum/thematicPlans';
import {
  parseDocxCurriculumPlan,
  type DocxParseWarning,
  type ParsedDocxPlanResult,
} from '../../features/curriculum/docxPlanParser';
import {
  computeCurriculumDiff,
  reconcileWorkspaceRefsForPlan,
  type CurriculumPlanDiff,
} from '../../features/curriculum/curriculumDiff';
import { useLibraryStore } from './useLibraryStore';
import { useWorkspaceStore } from './useWorkspaceStore';

export interface DocxImportPreviewItem {
  fileName: string;
  parsed: ParsedDocxPlanResult;
  diff: CurriculumPlanDiff;
  warnings: DocxParseWarning[];
}

interface CurriculumState {
  plans: CurriculumPlan[];
  importedPlanIds: string[];
  isHydrated: boolean;
  isLoading: boolean;
  error: string | null;

  hydratePlans: () => Promise<CurriculumPlan[]>;
  previewDocxImport: (
    input: File | ArrayBuffer | Uint8Array,
    sourceFileName?: string
  ) => Promise<DocxImportPreviewItem>;
  commitPlanImport: (
    diff: CurriculumPlanDiff,
    remapDecisions?: Record<string, string>
  ) => Promise<CurriculumPlan>;
  revertPlanToDefault: (classCode: ClassCode) => Promise<void>;
  getPlanByClassCode: (classCode: ClassCode) => CurriculumPlan | undefined;
  resetForTests: () => void;
}

function mergeWithDefaults(persisted: CurriculumPlan[]): {
  plans: CurriculumPlan[];
  importedIds: string[];
} {
  const defaults = buildDefaultCurriculumPlans();
  const byClass = new Map<ClassCode, CurriculumPlan>();
  for (const def of defaults) {
    byClass.set(def.classCode, def);
  }
  const importedIds: string[] = [];
  for (const p of persisted) {
    byClass.set(p.classCode, p);
    importedIds.push(p.id);
  }
  const order = ['2Op', '3Op', '4Op', '4Ky'];
  const sorted = Array.from(byClass.values()).sort((a, b) => {
    const ia = order.indexOf(a.classCode);
    const ib = order.indexOf(b.classCode);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.classCode.localeCompare(b.classCode);
  });
  return { plans: sorted, importedIds };
}

export const useCurriculumStore = create<CurriculumState>((set, get) => ({
  plans: buildDefaultCurriculumPlans(),
  importedPlanIds: [],
  isHydrated: false,
  isLoading: false,
  error: null,

  hydratePlans: async () => {
    set({ isLoading: true, error: null });
    try {
      const persisted = await listCurriculumPlans();
      const { plans, importedIds } = mergeWithDefaults(persisted);
      set({
        plans,
        importedPlanIds: importedIds,
        isHydrated: true,
        isLoading: false,
      });
      return plans;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({
        error: message,
        isHydrated: true,
        isLoading: false,
      });
      return get().plans;
    }
  },

  previewDocxImport: async (input, sourceFileName) => {
    const fileName =
      sourceFileName || (typeof File !== 'undefined' && input instanceof File ? input.name : 'plan.docx');

    if (!get().isHydrated) {
      await get().hydratePlans();
    }

    const existingPlans = get().plans;
    const importedSet = new Set(get().importedPlanIds);
    const workspaces =
      useLibraryStore.getState().items.length > 0
        ? useLibraryStore.getState().items
        : await listWorkspaces();

    const parsed = await parseDocxCurriculumPlan(input, { sourceFileName: fileName });
    const existingForClass =
      existingPlans.find((p) => p.classCode === parsed.plan.classCode) || null;
    const isFirstImport =
      !existingForClass || !importedSet.has(existingForClass.id);

    const diff = computeCurriculumDiff(existingForClass, parsed.plan, workspaces, {
      isFirstImport,
    });

    return {
      fileName,
      parsed,
      diff,
      warnings: parsed.warnings,
    };
  },

  commitPlanImport: async (diff, remapDecisions) => {
    const planToSave = diff.reconciledPlan;
    await saveCurriculumPlan(planToSave);

    // Reconcile affected workspace curriculumRefs in IndexedDB + active store
    const workspaces = await listWorkspaces();
    const activeWorkspaceId = useWorkspaceStore.getState().activeWorkspaceId;
    const authState = useAuthSyncStore.getState();
    const isAuthedTeacher =
      authState.authStatus === 'authenticated' &&
      authState.isTeacherVerified &&
      Boolean(authState.user);

    for (const wsSummary of workspaces) {
      const isActive = activeWorkspaceId === wsSummary.id;
      const currentRefs = isActive
        ? (useWorkspaceStore.getState().workspace?.curriculumRefs ?? wsSummary.curriculumRefs)
        : wsSummary.curriculumRefs;

      const hasMatchingRef = currentRefs.some(
        (r) => r.classCode === diff.classCode || r.planId === diff.planId
      );
      if (!hasMatchingRef) continue;

      const updatedRefs = reconcileWorkspaceRefsForPlan(
        currentRefs,
        diff,
        remapDecisions
      );
      const changed = JSON.stringify(updatedRefs) !== JSON.stringify(currentRefs);
      if (!changed) continue;

      if (isActive) {
        useWorkspaceStore.getState().updateCurriculumRefs(updatedRefs);
        continue;
      }

      await withWorkspaceStorageLock(wsSummary.id, async () => {
        const bundle = await loadWorkspaceBundle(wsSummary.id);
        if (!bundle) return;

        const freshRefs = bundle.workspace.curriculumRefs;
        const freshUpdatedRefs = reconcileWorkspaceRefsForPlan(
          freshRefs,
          diff,
          remapDecisions
        );
        if (JSON.stringify(freshUpdatedRefs) === JSON.stringify(freshRefs)) {
          return;
        }

        const now = new Date().toISOString();
        const nextSyncStatus =
          bundle.workspace.sync.syncStatus === 'synced'
            ? ('local' as const)
            : bundle.workspace.sync.syncStatus;

        const updatedBundle = {
          ...bundle,
          workspace: {
            ...bundle.workspace,
            curriculumRefs: freshUpdatedRefs,
            sync: {
              ...bundle.workspace.sync,
              updatedAt: now,
              localRevision: bundle.workspace.sync.localRevision + 1,
              syncStatus: nextSyncStatus,
              ...(isAuthedTeacher &&
              authState.user &&
              bundle.workspace.sync.ownerUid === 'guest'
                ? { ownerUid: authState.user.uid }
                : {}),
            },
          },
        };
        updatedBundle.workspace.sync.contentHash = computeBundleContentHash(updatedBundle);
        await saveWorkspaceBundle(updatedBundle);

        if (isAuthedTeacher && updatedBundle.workspace.sync.syncStatus !== 'conflict') {
          await upsertCoalescedOutboxItem({
            id: createUuid(),
            entityType: 'workspace',
            entityId: updatedBundle.workspace.id,
            workspaceId: updatedBundle.workspace.id,
            operation: 'UPSERT',
            payload: {
              workspaceId: updatedBundle.workspace.id,
              expectedBaseRevision: updatedBundle.workspace.sync.baseRevision,
              localRevision: updatedBundle.workspace.sync.localRevision,
              contentHash: updatedBundle.workspace.sync.contentHash,
            },
            createdAt: now,
            retryCount: 0,
          });
        }
      });
    }

    const persisted = await listCurriculumPlans();
    const { plans, importedIds } = mergeWithDefaults(persisted);
    set({ plans, importedPlanIds: importedIds, isHydrated: true });
    await useLibraryStore.getState().loadLibrary();

    if (authState.authStatus === 'authenticated' && authState.isTeacherVerified) {
      await upsertCoalescedOutboxItem({
        id: createUuid(),
        entityType: 'plan',
        entityId: planToSave.id,
        operation: 'UPSERT',
        payload: { plan: planToSave },
        createdAt: new Date().toISOString(),
        retryCount: 0,
      });
      await authState.refreshOutboxCount();
      getOutboxProcessorInstance().scheduleDrain();
    }

    return planToSave;
  },

  revertPlanToDefault: async (classCode) => {
    const target = get().plans.find((p) => p.classCode === classCode);
    if (target) {
      await deleteCurriculumPlan(target.id);
    }
    const persisted = await listCurriculumPlans();
    const { plans, importedIds } = mergeWithDefaults(persisted);
    set({ plans, importedPlanIds: importedIds, isHydrated: true });
  },

  getPlanByClassCode: (classCode) =>
    get().plans.find((p) => p.classCode === classCode),

  resetForTests: () =>
    set({
      plans: buildDefaultCurriculumPlans(),
      importedPlanIds: [],
      isHydrated: false,
      isLoading: false,
      error: null,
    }),
}));
