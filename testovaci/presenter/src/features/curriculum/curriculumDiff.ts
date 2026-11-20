/**
 * Diff a zachování vazeb `CurriculumRef[]` při importu / opětovném nahrání `.docx` plánů.
 */

import type {
  ClassCode,
  CurriculumPlan,
  CurriculumRef,
  LabExercise,
  ThematicUnit,
  TopicItem,
} from '../../core/types/curriculum';
import type { WorkspaceSummary } from '../../core/types/workspace';

export type DiffKind = 'added' | 'removed' | 'modified' | 'unchanged';

export interface UnitDiffItem {
  kind: DiffKind;
  existingUnit?: ThematicUnit;
  incomingUnit?: ThematicUnit;
  resolvedUnitId: string;
  affectedWorkspaceCount: number;
  topicChanges: Array<{
    kind: DiffKind;
    existingTopic?: TopicItem;
    incomingTopic?: TopicItem;
    resolvedTopicId: string;
  }>;
}

export interface LabDiffItem {
  kind: DiffKind;
  existingLab?: LabExercise;
  incomingLab?: LabExercise;
  resolvedLabId: string;
  affectedWorkspaceCount: number;
}

export interface OrphanedWorkspaceRef {
  workspaceId: string;
  workspaceTitle: string;
  ref: CurriculumRef;
  suggestedFallbackUnitId?: string;
}

export interface CurriculumPlanDiff {
  planId: string;
  classCode: ClassCode;
  isFirstImport: boolean;
  metadataChanges: Array<{ field: string; before: string; after: string }>;
  unitDiffs: UnitDiffItem[];
  labDiffs: LabDiffItem[];
  summary: {
    addedUnits: number;
    removedUnits: number;
    modifiedUnits: number;
    addedLabs: number;
    removedLabs: number;
    modifiedLabs: number;
    preservedWorkspaceRefs: number;
    orphanedWorkspaceRefs: OrphanedWorkspaceRef[];
  };
  /** Připravený plán s přenesenými stabilními ID z předchozí verze */
  reconciledPlan: CurriculumPlan;
}

function norm(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function tokensOf(text: string): Set<string> {
  return new Set(
    norm(text)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const t of a) {
    if (b.has(t)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function unitMatchScore(existing: ThematicUnit, incoming: ThematicUnit): number {
  const n1 = norm(existing.title);
  const n2 = norm(incoming.title);
  if (n1 && n1 === n2) return 1.0;

  const t1 = tokensOf(`${existing.title} ${existing.topics.map((t) => t.title).join(' ')}`);
  const t2 = tokensOf(`${incoming.title} ${incoming.topics.map((t) => t.title).join(' ')}`);
  const sim = jaccardSimilarity(t1, t2);
  if (sim >= 0.45) return sim;

  if (
    existing.monthIndex !== undefined &&
    incoming.monthIndex !== undefined &&
    existing.monthIndex === incoming.monthIndex &&
    existing.order === incoming.order
  ) {
    return 0.45;
  }

  return 0;
}

function topicMatchScore(existing: TopicItem, incoming: TopicItem): number {
  const n1 = norm(existing.title);
  const n2 = norm(incoming.title);
  if (n1 && n1 === n2) return 1.0;
  const sim = jaccardSimilarity(tokensOf(existing.title), tokensOf(incoming.title));
  return sim >= 0.5 ? sim : 0;
}

function labMatchScore(existing: LabExercise, incoming: LabExercise): number {
  const n1 = norm(existing.title);
  const n2 = norm(incoming.title);
  if (n1 && n1 === n2) return 1.0;
  const sim = jaccardSimilarity(tokensOf(existing.title), tokensOf(incoming.title));
  if (existing.displayNumber === incoming.displayNumber && sim >= 0.35) {
    return 0.5 + sim * 0.4;
  }
  return sim >= 0.55 ? sim : 0;
}

function greedyBipartiteMatch<A, B>(
  existingList: A[],
  incomingList: B[],
  scoreFn: (a: A, b: B) => number,
  threshold = 0.44
): Array<{ existingIndex: number; incomingIndex: number; score: number }> {
  const candidates: Array<{ existingIndex: number; incomingIndex: number; score: number }> = [];
  for (let ei = 0; ei < existingList.length; ei++) {
    for (let ii = 0; ii < incomingList.length; ii++) {
      const score = scoreFn(existingList[ei], incomingList[ii]);
      if (score >= threshold) {
        candidates.push({ existingIndex: ei, incomingIndex: ii, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  const usedExisting = new Set<number>();
  const usedIncoming = new Set<number>();
  const pairs: Array<{ existingIndex: number; incomingIndex: number; score: number }> = [];

  for (const c of candidates) {
    if (usedExisting.has(c.existingIndex) || usedIncoming.has(c.incomingIndex)) continue;
    usedExisting.add(c.existingIndex);
    usedIncoming.add(c.incomingIndex);
    pairs.push(c);
  }
  return pairs;
}

function countWorkspacesReferencingUnit(
  workspaces: WorkspaceSummary[],
  classCode: ClassCode,
  unitId: string
): number {
  return workspaces.filter((ws) =>
    ws.curriculumRefs.some((r) => r.classCode === classCode && r.unitId === unitId)
  ).length;
}

function countWorkspacesReferencingLab(
  workspaces: WorkspaceSummary[],
  classCode: ClassCode,
  labId: string
): number {
  return workspaces.filter((ws) =>
    ws.curriculumRefs.some((r) => r.classCode === classCode && r.labId === labId)
  ).length;
}

export function computeCurriculumDiff(
  existingPlan: CurriculumPlan | null,
  incomingPlan: CurriculumPlan,
  workspaces: WorkspaceSummary[] = [],
  options?: { isFirstImport?: boolean }
): CurriculumPlanDiff {
  const planId = existingPlan?.id || incomingPlan.id;
  const isFirstImport = options?.isFirstImport ?? !existingPlan;

  const metadataChanges: Array<{ field: string; before: string; after: string }> = [];
  if (existingPlan) {
    if (existingPlan.subjectName !== incomingPlan.subjectName) {
      metadataChanges.push({
        field: 'Předmět',
        before: existingPlan.subjectName,
        after: incomingPlan.subjectName,
      });
    }
    if (existingPlan.hoursTotal !== incomingPlan.hoursTotal) {
      metadataChanges.push({
        field: 'Celkem hodin',
        before: String(existingPlan.hoursTotal),
        after: String(incomingPlan.hoursTotal),
      });
    }
    if (existingPlan.teachers.join(', ') !== incomingPlan.teachers.join(', ')) {
      metadataChanges.push({
        field: 'Vyučující',
        before: existingPlan.teachers.join(', '),
        after: incomingPlan.teachers.join(', '),
      });
    }
  }

  const existingUnits = existingPlan?.units || [];
  const unitPairs = greedyBipartiteMatch(existingUnits, incomingPlan.units, unitMatchScore);
  const matchedIncomingUnitMap = new Map<number, number>();
  const matchedExistingUnitSet = new Set<number>();
  for (const pair of unitPairs) {
    matchedIncomingUnitMap.set(pair.incomingIndex, pair.existingIndex);
    matchedExistingUnitSet.add(pair.existingIndex);
  }

  const reconciledUnits: ThematicUnit[] = [];
  const unitDiffs: UnitDiffItem[] = [];

  for (let ii = 0; ii < incomingPlan.units.length; ii++) {
    const incUnit = incomingPlan.units[ii];
    const ei = matchedIncomingUnitMap.get(ii);
    const exUnit = ei !== undefined ? existingUnits[ei] : undefined;
    const resolvedUnitId = exUnit ? exUnit.id : incUnit.id;

    // Reconcile topics inside this unit
    const exTopics = exUnit?.topics || [];
    const topicPairs = greedyBipartiteMatch(exTopics, incUnit.topics, topicMatchScore, 0.5);
    const matchedIncTopicMap = new Map<number, number>();
    const matchedExTopicSet = new Set<number>();
    for (const pair of topicPairs) {
      matchedIncTopicMap.set(pair.incomingIndex, pair.existingIndex);
      matchedExTopicSet.add(pair.existingIndex);
    }

    const reconciledTopics: TopicItem[] = [];
    const topicChanges: UnitDiffItem['topicChanges'] = [];

    for (let ti = 0; ti < incUnit.topics.length; ti++) {
      const incTopic = incUnit.topics[ti];
      const eti = matchedIncTopicMap.get(ti);
      const exTopic = eti !== undefined ? exTopics[eti] : undefined;
      const resolvedTopicId = exTopic ? exTopic.id : incTopic.id;

      reconciledTopics.push({ ...incTopic, id: resolvedTopicId });
      if (!exTopic) {
        topicChanges.push({ kind: 'added', incomingTopic: incTopic, resolvedTopicId });
      } else if (norm(exTopic.title) !== norm(incTopic.title)) {
        topicChanges.push({
          kind: 'modified',
          existingTopic: exTopic,
          incomingTopic: incTopic,
          resolvedTopicId,
        });
      } else {
        topicChanges.push({
          kind: 'unchanged',
          existingTopic: exTopic,
          incomingTopic: incTopic,
          resolvedTopicId,
        });
      }
    }

    for (let eti = 0; eti < exTopics.length; eti++) {
      if (!matchedExTopicSet.has(eti)) {
        topicChanges.push({
          kind: 'removed',
          existingTopic: exTopics[eti],
          resolvedTopicId: exTopics[eti].id,
        });
      }
    }

    const reconciledUnit: ThematicUnit = {
      ...incUnit,
      id: resolvedUnitId,
      topics: reconciledTopics,
    };
    reconciledUnits.push(reconciledUnit);

    const hasUnitChange =
      !exUnit ||
      norm(exUnit.title) !== norm(incUnit.title) ||
      exUnit.allocatedHours !== incUnit.allocatedHours ||
      exUnit.period !== incUnit.period ||
      topicChanges.some((tc) => tc.kind !== 'unchanged');

    unitDiffs.push({
      kind: !exUnit ? 'added' : hasUnitChange ? 'modified' : 'unchanged',
      existingUnit: exUnit,
      incomingUnit: reconciledUnit,
      resolvedUnitId,
      affectedWorkspaceCount: exUnit
        ? countWorkspacesReferencingUnit(workspaces, incomingPlan.classCode, exUnit.id)
        : 0,
      topicChanges,
    });
  }

  for (let ei = 0; ei < existingUnits.length; ei++) {
    if (!matchedExistingUnitSet.has(ei)) {
      const exUnit = existingUnits[ei];
      unitDiffs.push({
        kind: 'removed',
        existingUnit: exUnit,
        resolvedUnitId: exUnit.id,
        affectedWorkspaceCount: countWorkspacesReferencingUnit(
          workspaces,
          incomingPlan.classCode,
          exUnit.id
        ),
        topicChanges: [],
      });
    }
  }

  // Labs (`CVIČENÍ`)
  const existingLabs = existingPlan?.labs || [];
  const labPairs = greedyBipartiteMatch(existingLabs, incomingPlan.labs, labMatchScore, 0.45);
  const matchedIncLabMap = new Map<number, number>();
  const matchedExLabSet = new Set<number>();
  for (const pair of labPairs) {
    matchedIncLabMap.set(pair.incomingIndex, pair.existingIndex);
    matchedExLabSet.add(pair.existingIndex);
  }

  const reconciledLabs: LabExercise[] = [];
  const labDiffs: LabDiffItem[] = [];

  for (let li = 0; li < incomingPlan.labs.length; li++) {
    const incLab = incomingPlan.labs[li];
    const eli = matchedIncLabMap.get(li);
    const exLab = eli !== undefined ? existingLabs[eli] : undefined;
    const resolvedLabId = exLab ? exLab.id : incLab.id;
    const reconciledLab: LabExercise = { ...incLab, id: resolvedLabId };
    reconciledLabs.push(reconciledLab);

    const hasLabChange =
      !exLab ||
      norm(exLab.title) !== norm(incLab.title) ||
      exLab.displayNumber !== incLab.displayNumber;

    labDiffs.push({
      kind: !exLab ? 'added' : hasLabChange ? 'modified' : 'unchanged',
      existingLab: exLab,
      incomingLab: reconciledLab,
      resolvedLabId,
      affectedWorkspaceCount: exLab
        ? countWorkspacesReferencingLab(workspaces, incomingPlan.classCode, exLab.id)
        : 0,
    });
  }

  for (let eli = 0; eli < existingLabs.length; eli++) {
    if (!matchedExLabSet.has(eli)) {
      const exLab = existingLabs[eli];
      labDiffs.push({
        kind: 'removed',
        existingLab: exLab,
        resolvedLabId: exLab.id,
        affectedWorkspaceCount: countWorkspacesReferencingLab(
          workspaces,
          incomingPlan.classCode,
          exLab.id
        ),
      });
    }
  }

  const reconciledPlan: CurriculumPlan = {
    ...incomingPlan,
    id: planId,
    units: reconciledUnits,
    labs: reconciledLabs,
  };

  // Audit Workspace CurriculumRef[] bindings
  const validUnitIds = new Set(reconciledUnits.map((u) => u.id));
  const validTopicIds = new Set(
    reconciledUnits.flatMap((u) => u.topics.map((t) => t.id))
  );
  const validLabIds = new Set(reconciledLabs.map((l) => l.id));
  let preservedWorkspaceRefs = 0;
  const orphanedWorkspaceRefs: OrphanedWorkspaceRef[] = [];

  for (const ws of workspaces) {
    for (const ref of ws.curriculumRefs) {
      if (ref.classCode !== reconciledPlan.classCode && ref.planId !== planId) {
        continue;
      }

      const unitMissing = Boolean(ref.unitId && !validUnitIds.has(ref.unitId));
      const topicMissing = Boolean(ref.topicId && !validTopicIds.has(ref.topicId));
      const labMissing = Boolean(ref.labId && !validLabIds.has(ref.labId));

      if (!unitMissing && !topicMissing && !labMissing) {
        preservedWorkspaceRefs++;
        continue;
      }

      let suggestedFallbackUnitId: string | undefined;
      if (unitMissing && ref.unitId) {
        const oldUnit = existingUnits.find((u) => u.id === ref.unitId);
        let bestUnitId = reconciledUnits[0]?.id;
        let bestScore = -1;
        if (oldUnit) {
          for (const cand of reconciledUnits) {
            const s = unitMatchScore(oldUnit, cand);
            if (s > bestScore) {
              bestScore = s;
              bestUnitId = cand.id;
            }
          }
        }
        suggestedFallbackUnitId = bestUnitId;
      }

      orphanedWorkspaceRefs.push({
        workspaceId: ws.id,
        workspaceTitle: ws.title,
        ref,
        ...(suggestedFallbackUnitId ? { suggestedFallbackUnitId } : {}),
      });
    }
  }

  return {
    planId,
    classCode: reconciledPlan.classCode,
    isFirstImport,
    metadataChanges,
    unitDiffs,
    labDiffs,
    summary: {
      addedUnits: unitDiffs.filter((d) => d.kind === 'added').length,
      removedUnits: unitDiffs.filter((d) => d.kind === 'removed').length,
      modifiedUnits: unitDiffs.filter((d) => d.kind === 'modified').length,
      addedLabs: labDiffs.filter((d) => d.kind === 'added').length,
      removedLabs: labDiffs.filter((d) => d.kind === 'removed').length,
      modifiedLabs: labDiffs.filter((d) => d.kind === 'modified').length,
      preservedWorkspaceRefs,
      orphanedWorkspaceRefs,
    },
    reconciledPlan,
  };
}

export function reconcileWorkspaceRefsForPlan(
  refs: CurriculumRef[],
  diff: CurriculumPlanDiff,
  remapDecisions?: Record<string, string>
): CurriculumRef[] {
  const validUnitIds = new Set(diff.reconciledPlan.units.map((u) => u.id));
  const validTopicIds = new Set(
    diff.reconciledPlan.units.flatMap((u) => u.topics.map((t) => t.id))
  );
  const validLabIds = new Set(diff.reconciledPlan.labs.map((l) => l.id));

  return refs.map((ref) => {
    if (ref.classCode !== diff.classCode && ref.planId !== diff.planId) {
      return ref;
    }
    const nextRef: CurriculumRef = { ...ref, planId: diff.planId };
    if (nextRef.unitId && !validUnitIds.has(nextRef.unitId)) {
      const remapped = remapDecisions?.[nextRef.unitId];
      if (remapped && validUnitIds.has(remapped)) {
        nextRef.unitId = remapped;
        delete nextRef.topicId;
      }
    }
    if (nextRef.topicId && !validTopicIds.has(nextRef.topicId)) {
      delete nextRef.topicId;
    }
    if (nextRef.labId && !validLabIds.has(nextRef.labId)) {
      const remappedLab = remapDecisions?.[nextRef.labId];
      if (remappedLab && validLabIds.has(remappedLab)) {
        nextRef.labId = remappedLab;
      }
    }
    return nextRef;
  });
}
