import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Link2,
  Plus,
  RotateCcw,
  Terminal,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ClassCode,
  CurriculumPlan,
  CurriculumRef,
  LabExercise,
  ThematicUnit,
} from '../../core/types/curriculum';
import type { WorkspaceSummary } from '../../core/types/workspace';
import { useCurriculumStore } from '../../core/store/useCurriculumStore';
import { useLibraryStore } from '../../core/store/useLibraryStore';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { useAuthSyncStore, getOutboxProcessorInstance } from '../../core/store/useAuthSyncStore';
import { useSettingsStore } from '../../core/store/useSettingsStore';
import { createUuid } from '../../core/utils/ids';
import {
  loadWorkspaceBundle,
  saveWorkspaceBundle,
  upsertCoalescedOutboxItem,
} from '../../services/storage/idbClient';
import { withWorkspaceStorageLock } from '../../services/storage/workspaceLock';
import { computeBundleContentHash } from '../../services/sync/bundleHash';
import { useNotifications } from '../../shared/ui/notifications';
import { DocxPlanImportPanel } from './DocxPlanImportPanel';

interface CurriculumMatrixViewProps {
  items: WorkspaceSummary[];
  onOpenLesson: (id: string, target: 'edit' | 'present' | 'share') => void;
  onNavigateLab?: (packId: string) => void;
}

export const CurriculumMatrixView: React.FC<CurriculumMatrixViewProps> = ({
  items,
  onOpenLesson,
  onNavigateLab,
}) => {
  const notifications = useNotifications();
  const plans = useCurriculumStore((s) => s.plans);
  const importedPlanIds = useCurriculumStore((s) => s.importedPlanIds);
  const isHydrated = useCurriculumStore((s) => s.isHydrated);
  const hydratePlans = useCurriculumStore((s) => s.hydratePlans);
  const revertPlanToDefault = useCurriculumStore((s) => s.revertPlanToDefault);

  const createEmptyLesson = useLibraryStore((s) => s.createEmptyLesson);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const teacherName = useSettingsStore((s) => s.settings.teacherProfile.displayName || '');

  const [selectedClassFilter, setSelectedClassFilter] = useState<ClassCode | 'all'>('all');
  const [isDocxModalOpen, setIsDocxModalOpen] = useState(false);
  const [expandedLabsByPlan, setExpandedLabsByPlan] = useState<Record<string, boolean>>({});
  const [linkPickerTarget, setLinkPickerTarget] = useState<{
    plan: CurriculumPlan;
    unitId?: string;
    labId?: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    if (!isHydrated) {
      void hydratePlans();
    }
  }, [isHydrated, hydratePlans]);

  const importedSet = useMemo(() => new Set(importedPlanIds), [importedPlanIds]);

  const visiblePlans = useMemo(() => {
    if (selectedClassFilter === 'all') return plans;
    return plans.filter((p) => p.classCode === selectedClassFilter);
  }, [plans, selectedClassFilter]);

  const handleCreateFromUnit = async (plan: CurriculumPlan, unit: ThematicUnit) => {
    const bundle = await createEmptyLesson({
      title: unit.title,
      subjectTheme: plan.subjectTheme,
      teacherName: teacherName || undefined,
      curriculumRefs: [
        {
          planId: plan.id,
          classCode: plan.classCode,
          unitId: unit.id,
        },
      ],
    });
    await openWorkspace(bundle.workspace.id);
    notifications.success(`Vytvořena lekce pro ${plan.classCode}: ${unit.title}`);
    onOpenLesson(bundle.workspace.id, 'edit');
  };

  const handleCreateFromLab = async (plan: CurriculumPlan, lab: LabExercise) => {
    const bundle = await createEmptyLesson({
      title: `Cvičení ${lab.displayNumber} ${lab.title}`,
      subjectTheme: plan.subjectTheme,
      teacherName: teacherName || undefined,
      curriculumRefs: [
        {
          planId: plan.id,
          classCode: plan.classCode,
          labId: lab.id,
        },
      ],
    });
    await openWorkspace(bundle.workspace.id);
    notifications.success(`Vytvořena lab lekce pro ${plan.classCode} (${lab.displayNumber})`);
    onOpenLesson(bundle.workspace.id, 'edit');
  };

  const handleLinkExistingWorkspace = async (workspaceId: string) => {
    if (!linkPickerTarget) return;
    const { plan, unitId, labId } = linkPickerTarget;
    const newRef: CurriculumRef = {
      planId: plan.id,
      classCode: plan.classCode,
      ...(unitId ? { unitId } : {}),
      ...(labId ? { labId } : {}),
    };

    const workspaceState = useWorkspaceStore.getState();
    const isActiveWorkspace = workspaceState.activeWorkspaceId === workspaceId;
    let linkedTitle: string;

    if (isActiveWorkspace) {
      const summaryFallback = items.find((ws) => ws.id === workspaceId);
      const currentRefs =
        workspaceState.workspace?.curriculumRefs ?? summaryFallback?.curriculumRefs;
      const resolvedTitle = workspaceState.workspace?.title ?? summaryFallback?.title ?? null;
      if (!currentRefs || resolvedTitle === null) return;
      linkedTitle = resolvedTitle;

      const already = currentRefs.some(
        (r) =>
          r.classCode === newRef.classCode &&
          r.unitId === newRef.unitId &&
          r.labId === newRef.labId
      );
      if (!already) {
        const nextRefs = [...currentRefs, newRef];
        workspaceState.updateCurriculumRefs(nextRefs);
        await useWorkspaceStore.getState().flushPendingSave();
      }
    } else {
      const authState = useAuthSyncStore.getState();
      const isAuthedTeacher =
        authState.authStatus === 'authenticated' &&
        authState.isTeacherVerified &&
        Boolean(authState.user);

      let shouldDrain = false;
      const result = await withWorkspaceStorageLock(workspaceId, async () => {
        const bundle = await loadWorkspaceBundle(workspaceId);
        if (!bundle) return null;

        const already = bundle.workspace.curriculumRefs.some(
          (r) =>
            r.classCode === newRef.classCode &&
            r.unitId === newRef.unitId &&
            r.labId === newRef.labId
        );
        if (already) {
          return { title: bundle.workspace.title, updated: false };
        }

        const nextRefs = [...bundle.workspace.curriculumRefs, newRef];
        const now = new Date().toISOString();
        const nextSyncStatus =
          bundle.workspace.sync.syncStatus === 'synced'
            ? ('local' as const)
            : bundle.workspace.sync.syncStatus;

        const updatedBundle = {
          ...bundle,
          workspace: {
            ...bundle.workspace,
            curriculumRefs: nextRefs,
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
          shouldDrain = true;
        }

        return { title: updatedBundle.workspace.title, updated: true };
      });

      if (!result) return;
      linkedTitle = result.title;

      if (shouldDrain) {
        await authState.refreshOutboxCount();
        getOutboxProcessorInstance().scheduleDrain();
      }
    }

    await loadLibrary();
    setLinkPickerTarget(null);
    notifications.success(`Lekce „${linkedTitle}“ propojena s ${plan.classCode}.`);
  };

  return (
    <div className="space-y-5">
      {/* Class Filter Pills & Import Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedClassFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              selectedClassFilter === 'all'
                ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Vše
          </button>
          {plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedClassFilter(plan.classCode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                selectedClassFilter === plan.classCode
                  ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {plan.classCode} ({plan.hoursTotal}h)
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setIsDocxModalOpen(true)}
          className="btn-primary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" /> Nahrát / aktualizovat .docx plány
        </button>
      </div>

      {/* Plans List */}
      <div className="space-y-6">
        {visiblePlans.map((plan) => {
          const isImported = importedSet.has(plan.id);
          const coveredUnitIds = new Set(
            items.flatMap((ws) =>
              ws.curriculumRefs
                .filter((ref) => ref.classCode === plan.classCode && ref.unitId)
                .map((ref) => ref.unitId as string)
            )
          );
          const coveredUnits = plan.units.filter((u) => coveredUnitIds.has(u.id));
          const coveredHours = coveredUnits.reduce((sum, u) => sum + u.allocatedHours, 0);
          const totalAllocatedHours =
            plan.units.reduce((sum, u) => sum + u.allocatedHours, 0) || plan.hoursTotal;
          const unitPct =
            plan.units.length > 0
              ? Math.round((coveredUnits.length / plan.units.length) * 100)
              : 0;

          const coveredLabIds = new Set(
            items.flatMap((ws) =>
              ws.curriculumRefs
                .filter((ref) => ref.classCode === plan.classCode && ref.labId)
                .map((ref) => ref.labId as string)
            )
          );
          const coveredLabsCount = plan.labs.filter((l) => coveredLabIds.has(l.id)).length;
          const labsPct =
            plan.labs.length > 0 ? Math.round((coveredLabsCount / plan.labs.length) * 100) : 0;
          const labsExpanded = expandedLabsByPlan[plan.id] ?? true;

          return (
            <div
              key={plan.id}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden"
            >
              {/* Plan Card Header */}
              <div className="p-4 bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--primary-highlight)] text-[var(--primary-hover)] font-mono text-xs font-bold border border-[var(--primary)]/20">
                      {plan.classCode}
                    </span>
                    <h2 className="text-sm font-bold text-[var(--text-primary)]">
                      {plan.subjectName} ({plan.grade}. roč.)
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                        isImported
                          ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25'
                          : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {isImported
                        ? `Importováno z .docx (${plan.sourceFileName || 'soubor'})`
                        : 'Výchozí šablona'}
                    </span>
                    {isImported && (
                      <button
                        type="button"
                        onClick={() => void revertPlanToDefault(plan.classCode)}
                        className="text-xs text-[var(--text-secondary)] hover:text-red-700 dark:hover:text-red-300 flex items-center gap-1 cursor-pointer"
                        title="Obnovit výchozí šablonu"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Obnovit výchozí
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] flex flex-wrap gap-x-3 gap-y-0.5 [font-variant-numeric:tabular-nums]">
                    <span>Šk. r. {plan.schoolYear}</span>
                    {plan.teachers.length > 0 && <span>Autoři: {plan.teachers.join(', ')}</span>}
                    <span>
                      Dotace: {plan.hoursTotal}h ({plan.hoursLecture}h výklad + {plan.hoursLab}h cvičení; týdně{' '}
                      {plan.weeklyHours.lecture}+{plan.weeklyHours.lab})
                    </span>
                  </div>
                </div>

                {/* Dual Coverage Bars */}
                <div className="flex flex-col sm:flex-row gap-4 min-w-[240px]">
                  <div className="space-y-1 min-w-[180px]">
                    <div className="text-xs font-bold [font-variant-numeric:tabular-nums] text-[var(--text-primary)]">
                      Pokrytí výuky: {coveredUnits.length}/{plan.units.length} jednotek ({coveredHours}/
                      {totalAllocatedHours}h)
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden border border-[var(--border-subtle)]">
                      <div
                        className="h-full bg-[var(--primary)] transition-all"
                        style={{ width: `${unitPct}%` }}
                      />
                    </div>
                  </div>
                  {plan.labs.length > 0 && (
                    <div className="space-y-1 min-w-[150px]">
                      <div className="text-xs font-bold [font-variant-numeric:tabular-nums] text-[var(--text-primary)]">
                        Cvičení: {coveredLabsCount}/{plan.labs.length} labů
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden border border-[var(--border-subtle)]">
                        <div
                          className="h-full bg-emerald-600 transition-all"
                          style={{ width: `${labsPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Units List */}
              <div className="divide-y divide-[var(--border-subtle)]">
                {plan.units.map((unit) => {
                  const linkedLessons = items.filter((ws) =>
                    ws.curriculumRefs.some(
                      (ref) => ref.classCode === plan.classCode && ref.unitId === unit.id
                    )
                  );
                  const coveredTopicIds = new Set(
                    items.flatMap((ws) =>
                      ws.curriculumRefs
                        .filter(
                          (ref) =>
                            ref.classCode === plan.classCode &&
                            ref.unitId === unit.id &&
                            ref.topicId
                        )
                        .map((ref) => ref.topicId as string)
                    )
                  );

                  return (
                    <div
                      key={unit.id}
                      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[var(--bg-surface-2)]/50 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold [font-variant-numeric:tabular-nums] px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                            {unit.period} · {unit.allocatedHours}h
                          </span>
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {unit.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {unit.topics.map((topic) => {
                            const hasTopicLink = coveredTopicIds.has(topic.id);
                            return (
                              <span
                                key={topic.id}
                                className={`text-xs px-2 py-0.5 rounded-md border ${
                                  hasTopicLink
                                    ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25 font-semibold'
                                    : 'text-[var(--text-secondary)] bg-[var(--bg-inset)] border-[var(--border-subtle)]'
                                }`}
                              >
                                {topic.title}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {linkedLessons.map((lesson) => (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => onOpenLesson(lesson.id, 'edit')}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            {lesson.title}
                          </button>
                        ))}
                        {items.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLinkPickerTarget({
                                plan,
                                unitId: unit.id,
                                label: `${plan.classCode}: ${unit.title}`,
                              })
                            }
                            className="btn-ghost px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            title="Propojit existující lekci"
                          >
                            <Link2 className="w-3.5 h-3.5" /> Propojit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCreateFromUnit(plan, unit)}
                          className="btn-secondary px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Vytvořit lekci
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Dedicated PRAKTICKÁ CVIČENÍ (CVIČENÍ) section */}
              {plan.labs.length > 0 && (
                <div className="border-t border-[var(--border-default)] bg-[var(--bg-surface-2)]/40">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedLabsByPlan((prev) => ({ ...prev, [plan.id]: !labsExpanded }))
                    }
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                  >
                      <span className="flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                        PRAKTICKÁ CVIČENÍ (CVIČENÍ — {plan.labs.length})
                      </span>
                    {labsExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>

                  {labsExpanded && (
                    <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                      {plan.labs.map((lab) => {
                        const linkedLabLessons = items.filter((ws) =>
                          ws.curriculumRefs.some(
                            (ref) => ref.classCode === plan.classCode && ref.labId === lab.id
                          )
                        );
                        return (
                          <div
                            key={lab.id}
                            className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20">
                                  {lab.displayNumber}
                                </span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {lab.title}
                                </span>
                              </div>
                              {lab.recommendedCmdLabPacks && lab.recommendedCmdLabPacks.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pl-1">
                                  {lab.recommendedCmdLabPacks.map((packId) => (
                                    <button
                                      key={packId}
                                      type="button"
                                      onClick={() => onNavigateLab?.(packId)}
                                      className="px-2 py-0.5 rounded-md text-xs font-mono bg-[var(--primary-highlight)] text-[var(--primary-hover)] border border-[var(--primary)]/20 hover:opacity-90 flex items-center gap-1 cursor-pointer"
                                    >
                                      <Terminal className="w-3 h-3" /> CmdLab: {packId}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {linkedLabLessons.map((lesson) => (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => onOpenLesson(lesson.id, 'edit')}
                                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 cursor-pointer"
                                >
                                  {lesson.title}
                                </button>
                              ))}
                              {items.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLinkPickerTarget({
                                      plan,
                                      labId: lab.id,
                                      label: `${plan.classCode} CVIČENÍ ${lab.displayNumber} ${lab.title}`,
                                    })
                                  }
                                  className="btn-ghost px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                  <Link2 className="w-3.5 h-3.5" /> Propojit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleCreateFromLab(plan, lab)}
                                className="btn-secondary px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" /> Vytvořit lab lekci
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal for .docx batch import */}
      {isDocxModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <span className="text-sm font-bold text-[var(--text-primary)]">
                Hromadný import a aktualizace tematických plánů (.docx)
              </span>
              <button
                type="button"
                onClick={() => setIsDocxModalOpen(false)}
                className="p-1 rounded-lg hover:bg-[var(--bg-inset)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <DocxPlanImportPanel
              compact
              onCommitted={() => {
                setIsDocxModalOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Quick Link Existing Lesson Modal */}
      {linkPickerTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  Propojit existující lekci
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">{linkPickerTarget.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setLinkPickerTarget(null)}
                className="p-1 rounded-lg hover:bg-[var(--bg-inset)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {items.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => void handleLinkExistingWorkspace(ws.id)}
                  className="w-full p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)] text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {ws.title}
                  </span>
                  <span className="text-xs text-[var(--primary-hover)] font-semibold shrink-0">
                    Připojit →
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
