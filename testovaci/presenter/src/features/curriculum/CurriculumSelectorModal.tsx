import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  BookOpen,
  Clock,
  ChevronRight,
  ArrowRight,
  CheckCircle2,
  Wrench,
  Check,
} from 'lucide-react';
import type { ClassCode, CurriculumRef } from '../../core/types/curriculum';
import { useCurriculumStore } from '../../core/store/useCurriculumStore';
import { useLibraryStore } from '../../core/store/useLibraryStore';
import {
  CURRICULUM_CLASSES,
  CurriculumClassInfo,
  planToCurriculumClassInfo,
} from './thematicPlans';

interface CurriculumSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTopic: (topic: string, classInfo: CurriculumClassInfo, unit: string) => void;
  selectedClass?: '2Op' | '3Op' | '4Op' | '4Ky';
  mode?: 'pick_topic' | 'bind_workspace';
  selectedRefs?: CurriculumRef[];
  onSaveRefs?: (refs: CurriculumRef[]) => void;
}

export const CurriculumSelectorModal: React.FC<CurriculumSelectorModalProps> = ({
  isOpen,
  onClose,
  onSelectTopic,
  selectedClass = '2Op',
  mode = 'pick_topic',
  selectedRefs = [],
  onSaveRefs,
}) => {
  const plans = useCurriculumStore((s) => s.plans);
  const isHydrated = useCurriculumStore((s) => s.isHydrated);
  const hydratePlans = useCurriculumStore((s) => s.hydratePlans);
  const libraryItems = useLibraryStore((s) => s.items);

  const [activeClass, setActiveClass] = useState<ClassCode>(selectedClass);
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);
  const [draftState, setDraftState] = useState<{
    base: CurriculumRef[];
    refs: CurriculumRef[];
  } | null>(null);
  const draftRefs = draftState && draftState.base === selectedRefs ? draftState.refs : selectedRefs;
  const setDraftRefs = (updater: (prev: CurriculumRef[]) => CurriculumRef[]) => {
    setDraftState((prev) => {
      const base = prev && prev.base === selectedRefs ? prev.refs : selectedRefs;
      return { base: selectedRefs, refs: updater(base) };
    });
  };

  useEffect(() => {
    if (isOpen && !isHydrated) {
      void hydratePlans();
    }
  }, [isOpen, isHydrated, hydratePlans]);

  const activePlan = useMemo(
    () => plans.find((p) => p.classCode === activeClass) || plans[0],
    [plans, activeClass]
  );

  const activeClassInfo = useMemo(() => {
    if (activePlan) return planToCurriculumClassInfo(activePlan);
    return CURRICULUM_CLASSES[selectedClass];
  }, [activePlan, selectedClass]);

  if (!isOpen || !activePlan) return null;

  const coveredUnitIds = new Set(
    libraryItems.flatMap((ws) =>
      ws.curriculumRefs
        .filter((r) => r.classCode === activePlan.classCode && r.unitId)
        .map((r) => r.unitId as string)
    )
  );
  const coveredHours = activePlan.units
    .filter((u) => coveredUnitIds.has(u.id))
    .reduce((sum, u) => sum + u.allocatedHours, 0);
  const totalUnitHours =
    activePlan.units.reduce((sum, u) => sum + u.allocatedHours, 0) || activePlan.hoursTotal;

  const coveredLabIds = new Set(
    libraryItems.flatMap((ws) =>
      ws.curriculumRefs
        .filter((r) => r.classCode === activePlan.classCode && r.labId)
        .map((r) => r.labId as string)
    )
  );
  const coveredLabs = activePlan.labs.filter((l) => coveredLabIds.has(l.id)).length;

  const isRefSelected = (candidate: Partial<CurriculumRef>) =>
    draftRefs.some(
      (r) =>
        r.classCode === activePlan.classCode &&
        r.unitId === candidate.unitId &&
        r.topicId === candidate.topicId &&
        r.labId === candidate.labId
    );

  const toggleRef = (candidate: Omit<CurriculumRef, 'planId' | 'classCode'>) => {
    const full: CurriculumRef = {
      planId: activePlan.id,
      classCode: activePlan.classCode,
      ...candidate,
    };
    setDraftRefs((prev) => {
      const exists = prev.some(
        (r) =>
          r.classCode === full.classCode &&
          r.unitId === full.unitId &&
          r.topicId === full.topicId &&
          r.labId === full.labId
      );
      if (exists) {
        return prev.filter(
          (r) =>
            !(
              r.classCode === full.classCode &&
              r.unitId === full.unitId &&
              r.topicId === full.topicId &&
              r.labId === full.labId
            )
        );
      }
      return [...prev, full];
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 backdrop-blur-md flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl rounded-xl shadow-xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-default)] flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[var(--primary-highlight)] text-[var(--primary-hover)]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Tematické plány SPŠE Františka Křižíka
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Školní rok {activePlan.schoolYear} ·{' '}
                {mode === 'bind_workspace'
                  ? 'Propojte lekci s jednotkami, tématy a cvičeními ŠVP'
                  : 'Vyberte téma pro generování materiálů nebo testů'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Class Selection Tabs */}
        <div className="px-6 pt-3 flex gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] overflow-x-auto">
          {plans.map((plan) => {
            const isActive = activePlan.classCode === plan.classCode;
            const refCount = draftRefs.filter((r) => r.classCode === plan.classCode).length;
            return (
              <button
                key={plan.id}
                onClick={() => {
                  setActiveClass(plan.classCode);
                  setExpandedUnitId(null);
                }}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[var(--primary)] text-[var(--primary-hover)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="px-1.5 py-0.5 rounded-md bg-[var(--primary-highlight)] text-[var(--primary-hover)] text-xs font-mono border border-[var(--primary)]/20">
                  {plan.classCode}
                </span>
                <span className="truncate max-w-[160px]">{plan.subjectName}</span>
                {mode === 'bind_workspace' && refCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs">
                    {refCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Class Summary Bar with Live Coverage */}
        <div className="px-6 py-2.5 bg-[var(--primary-highlight)] border-b border-[var(--primary)]/15 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[var(--primary-hover)] font-semibold">
            <span>Dotace: {activePlan.hoursTotal} hodin</span>
            <span>·</span>
            <span className="text-[var(--text-secondary)] [font-variant-numeric:tabular-nums]">
              Pokrytí: {coveredHours}/{totalUnitHours}h
              {activePlan.labs.length > 0 ? ` · Cvičení: ${coveredLabs}/${activePlan.labs.length}` : ''}
            </span>
          </div>
          {mode === 'bind_workspace' && (
            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
              Vybráno vazeb: {draftRefs.length}
            </span>
          )}
        </div>

        {/* Syllabus Units & CVIČENÍ List */}
        <div className="p-6 space-y-3 overflow-y-auto flex-1">
          {activePlan.units.map((unit) => {
            const isExpanded = expandedUnitId === unit.id;
            const unitBound = isRefSelected({ unitId: unit.id });
            return (
              <div
                key={unit.id}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] overflow-hidden transition-all"
              >
                <div className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-[var(--bg-inset)] transition-colors">
                  <button
                    type="button"
                    onClick={() => setExpandedUnitId(isExpanded ? null : unit.id)}
                    className="flex-1 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-1 text-xs font-mono [font-variant-numeric:tabular-nums] text-[var(--text-secondary)] bg-[var(--bg-surface)] px-2 py-0.5 rounded-md border border-[var(--border-subtle)] shrink-0">
                      <Clock className="w-3 h-3" />
                      {unit.period} · {unit.allocatedHours}h
                    </span>
                    <span className="text-sm font-bold text-[var(--text-primary)]">{unit.title}</span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {mode === 'bind_workspace' && (
                      <button
                        type="button"
                        onClick={() => toggleRef({ unitId: unit.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer flex items-center gap-1 ${
                          unitBound
                            ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        {unitBound && <Check className="w-3.5 h-3.5" />}
                        {unitBound ? 'Propojeno' : 'Propojit jednotku'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedUnitId(isExpanded ? null : unit.id)}
                      className="p-1 cursor-pointer"
                    >
                      <ChevronRight
                        className={`w-4 h-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                          isExpanded ? 'rotate-90 text-[var(--primary-hover)]' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 pb-3 pt-1 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-2">
                      Dílčí témata výuky:
                    </p>
                    {unit.topics.map((topic) => {
                      const topicBound = isRefSelected({ unitId: unit.id, topicId: topic.id });
                      return (
                        <div
                          key={topic.id}
                          className="group flex items-center justify-between p-2 rounded-lg hover:bg-[var(--primary-highlight)] border border-transparent hover:border-[var(--primary)]/30 transition-all cursor-pointer"
                          onClick={() => {
                            if (mode === 'bind_workspace') {
                              toggleRef({ unitId: unit.id, topicId: topic.id });
                            } else {
                              onSelectTopic(topic.title, activeClassInfo, unit.title);
                              onClose();
                            }
                          }}
                        >
                          <div className="flex items-start gap-2.5">
                            <CheckCircle2
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                topicBound
                                  ? 'text-emerald-700 dark:text-emerald-300 opacity-100'
                                  : 'text-[var(--primary-hover)] opacity-75 group-hover:opacity-100'
                              }`}
                            />
                            <span className="text-xs text-[var(--text-primary)] group-hover:text-[var(--primary-hover)] font-medium leading-relaxed">
                              {topic.title}
                            </span>
                          </div>
                          {mode === 'bind_workspace' ? (
                            <span className="text-xs font-bold text-[var(--primary-hover)]">
                              {topicBound ? 'Vybráno' : '+ Připojit'}
                            </span>
                          ) : (
                            <button className="opacity-0 group-hover:opacity-100 px-2 py-1 rounded-md bg-[var(--primary)] text-[var(--primary-text-on)] text-xs font-bold flex items-center gap-1 transition-opacity">
                              <ArrowRight className="w-3.5 h-3.5" /> Zvolit téma
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Praktická cvičení (CVIČENÍ) */}
          {activePlan.labs.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                Praktická cvičení (CVIČENÍ — {activePlan.labs.length})
              </div>
              <div className="space-y-1.5">
                {activePlan.labs.map((lab) => {
                  const labBound = isRefSelected({ labId: lab.id });
                  return (
                    <div
                      key={lab.id}
                      onClick={() => {
                        if (mode === 'bind_workspace') {
                          toggleRef({ labId: lab.id });
                        } else {
                          onSelectTopic(
                            `Cvičení ${lab.displayNumber} ${lab.title}`,
                            activeClassInfo,
                            lab.title
                          );
                          onClose();
                        }
                      }}
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        labBound
                          ? 'bg-emerald-500/10 border-emerald-500/30'
                          : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:border-[var(--primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                          {lab.displayNumber}
                        </span>
                        <span className="text-[var(--text-primary)] font-medium">{lab.title}</span>
                      </div>
                      <span className="text-xs font-bold text-[var(--primary-hover)] shrink-0">
                        {mode === 'bind_workspace'
                          ? labBound
                            ? 'Propojeno ✓'
                            : '+ Propojit'
                          : 'Zvolit'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex justify-end gap-2">
          <button onClick={onClose} className="btn-secondary px-4 py-1.5 text-xs cursor-pointer">
            {mode === 'bind_workspace' ? 'Zrušit' : 'Zavřít'}
          </button>
          {mode === 'bind_workspace' && onSaveRefs && (
            <button
              type="button"
              onClick={() => {
                onSaveRefs(draftRefs);
                onClose();
              }}
              className="btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer"
            >
              Uložit vazby ({draftRefs.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
