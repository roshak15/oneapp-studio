import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocxCurriculumPlan } from '../features/curriculum/docxPlanParser';
import {
  computeCurriculumDiff,
  reconcileWorkspaceRefsForPlan,
} from '../features/curriculum/curriculumDiff';
import {
  createInMemoryStorageDriver,
  resetStorageClientForTests,
  setStorageDriverForTests,
} from '../services/storage/idbClient';
import { useCurriculumStore } from '../core/store/useCurriculumStore';
import { createSyncMetadata } from '../core/types/legacy';
import type { WorkspaceSummary } from '../core/types/workspace';

const DOCX_DIR = '/Users/filip/Desktop/OneAPP-krz';

function loadDocxBuffer(fileName: string): Uint8Array {
  return new Uint8Array(readFileSync(`${DOCX_DIR}/${fileName}`));
}

describe('Phase 2 Track B: Client-Side .docx OOXML Curriculum Importer & Diff', () => {
  beforeEach(() => {
    setStorageDriverForTests(createInMemoryStorageDriver());
    useCurriculumStore.getState().resetForTests();
  });

  afterEach(() => {
    resetStorageClientForTests();
  });

  it('parses all 4 real SPŠE .docx thematic plans (2Op, 3Op, 4Op, 4Ky) faithfully', async () => {
    const r2 = await parseDocxCurriculumPlan(loadDocxBuffer('2Op_ict.docx'), {
      sourceFileName: '2Op_ict.docx',
    });
    expect(r2.plan.classCode).toBe('2Op');
    expect(r2.plan.units.length).toBeGreaterThanOrEqual(4);
    expect(r2.stats.topicCount).toBeGreaterThanOrEqual(20);
    expect(r2.plan.labs.length).toBe(0);
    expect(r2.warnings.some((w) => w.code === 'cross_row_unit_continuation')).toBe(true);

    const r3 = await parseDocxCurriculumPlan(loadDocxBuffer('3Op_ict.docx'), {
      sourceFileName: '3Op_ict.docx',
    });
    expect(r3.plan.classCode).toBe('3Op');
    expect(r3.plan.units.length).toBeGreaterThanOrEqual(3);
    expect(r3.stats.topicCount).toBeGreaterThanOrEqual(15);
    expect(r3.plan.labs.length).toBe(10);
    expect(r3.plan.teachers).toContain('Mgr. Filip Hanel');
    expect(r3.plan.teachers).toContain('Ing. Zbyněk Suchý');
    for (const lab of r3.plan.labs) {
      expect(lab.displayNumber).toMatch(/^\d+\.$/);
      expect(lab.title.length).toBeGreaterThan(3);
    }

    const r4op = await parseDocxCurriculumPlan(loadDocxBuffer('4Op_ict.docx'), {
      sourceFileName: '4Op_ict.docx',
    });
    expect(r4op.plan.classCode).toBe('4Op');
    expect(r4op.plan.units.length).toBeGreaterThanOrEqual(3);
    expect(r4op.stats.topicCount).toBeGreaterThanOrEqual(15);
    expect(r4op.plan.labs.length).toBe(10);
    expect(r4op.warnings.some((w) => w.code === 'missing_lab_number')).toBe(true);
    expect(r4op.plan.teachers).toContain('Mgr. Hanel');

    const r4ky = await parseDocxCurriculumPlan(loadDocxBuffer('4Ky_ict.docx'), {
      sourceFileName: '4Ky_ict.docx',
    });
    expect(r4ky.plan.classCode).toBe('4Ky');
    expect(r4ky.plan.units.length).toBeGreaterThanOrEqual(3);
    expect(r4ky.plan.hoursLab).toBe(58);
    expect(r4ky.plan.labs.length).toBe(0);
    expect(r4ky.plan.teachers).toContain('Mgr. Filip Hanel');
    expect(r4ky.warnings.some((w) => w.code === 'hours_mismatch_lecture_vs_weekly')).toBe(true);
  });

  it('extracts teacher names from synthetic word/footer1.xml and resolves numbering.xml', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>TEMATICKÝ PLÁN — 2Op</w:t></w:r></w:p>
          <w:p><w:r><w:t>Operační systémy (2 + 0)</w:t></w:r></w:p>
          <w:tbl>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Tematický celek</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Hodin</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Období</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc>
                <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>1. Procesy a vlákna (6)</w:t></w:r></w:p>
                <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Plánování CPU</w:t></w:r></w:p>
                <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Meziprocesová komunikace</w:t></w:r></w:p>
              </w:tc>
              <w:tc><w:p><w:r><w:t>6</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Září</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
          <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>CVIČENÍ</w:t></w:r></w:p>
          <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr><w:r><w:t>Monitorování procesů v Linuxu</w:t></w:r></w:p>
        </w:body>
      </w:document>`
    );
    zip.file(
      'word/numbering.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:abstractNum w:abstractNumId="10">
          <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl>
        </w:abstractNum>
        <w:abstractNum w:abstractNumId="20">
          <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
        </w:abstractNum>
        <w:num w:numId="1"><w:abstractNumId w:val="10"/></w:num>
        <w:num w:numId="2"><w:abstractNumId w:val="20"/></w:num>
      </w:numbering>`
    );
    zip.file(
      'word/footer1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p><w:r><w:t>Zpracoval: Ing. Karel Dvořák, Ph.D.</w:t></w:r></w:p>
      </w:ftr>`
    );

    const syntheticBuf = await zip.generateAsync({ type: 'uint8array' });
    const parsed = await parseDocxCurriculumPlan(syntheticBuf, {
      sourceFileName: '2Op_synthetic.docx',
    });

    expect(parsed.plan.teachers).toContain('Ing. Karel Dvořák, Ph.D.');
    expect(parsed.plan.units.length).toBe(1);
    expect(parsed.plan.units[0].topics.map((t) => t.title)).toEqual([
      'Plánování CPU',
      'Meziprocesová komunikace',
    ]);
    expect(parsed.plan.labs.length).toBe(1);
    expect(parsed.plan.labs[0].displayNumber).toBe('1.');
    expect(parsed.plan.labs[0].title).toContain('Monitorování procesů');
  });

  it('computes non-destructive diff on re-upload, preserves CurriculumRef IDs, and commits/reverts via useCurriculumStore', async () => {
    await useCurriculumStore.getState().hydratePlans();
    const firstPreview = await useCurriculumStore
      .getState()
      .previewDocxImport(loadDocxBuffer('4Ky_ict.docx'), '4Ky_ict.docx');
    await useCurriculumStore.getState().commitPlanImport(firstPreview.diff);

    const committedPlan = useCurriculumStore.getState().getPlanByClassCode('4Ky')!;
    const keptUnit = committedPlan.units[0];
    const removedUnit = committedPlan.units[committedPlan.units.length - 1];

    // Simulate incoming updated plan: keeps first unit, renames a topic, drops last unit, adds new lab
    const updatedIncoming = {
      ...committedPlan,
      units: [
        {
          ...keptUnit,
          id: 'incoming-temp-unit-id',
          topics: keptUnit.topics.map((t, idx) => ({
            ...t,
            id: `incoming-temp-topic-${idx}`,
          })),
        },
      ],
      labs: [
        ...committedPlan.labs.map((l) => ({ ...l, id: `tmp-${l.id}` })),
        {
          id: 'tmp-new-lab',
          order: committedPlan.labs.length,
          displayNumber: `${committedPlan.labs.length + 1}.`,
          title: 'Nová laboratorní úloha SIEM',
        },
      ],
    };

    const workspaces: WorkspaceSummary[] = [
      {
        id: 'ws-kept',
        title: 'Lekce navázaná na 1. celek',
        subjectTheme: 'cyber',
        authors: ['Učitel'],
        tags: [],
        curriculumRefs: [
          {
            planId: committedPlan.id,
            classCode: '4Ky',
            unitId: keptUnit.id,
            topicId: keptUnit.topics[0]?.id,
          },
        ],
        slidesCount: 4,
        sectionsCount: 2,
        questionsCount: 2,
        sync: createSyncMetadata({ id: 'ws-kept' }),
      },
      {
        id: 'ws-orphan',
        title: 'Lekce na odstraněný celek',
        subjectTheme: 'cyber',
        authors: ['Učitel'],
        tags: [],
        curriculumRefs: [
          {
            planId: committedPlan.id,
            classCode: '4Ky',
            unitId: removedUnit.id,
          },
        ],
        slidesCount: 3,
        sectionsCount: 1,
        questionsCount: 1,
        sync: createSyncMetadata({ id: 'ws-orphan' }),
      },
    ];

    const diff = computeCurriculumDiff(committedPlan, updatedIncoming, workspaces);
    expect(diff.isFirstImport).toBe(false);
    // Matched unit inherits original stable ID
    expect(diff.reconciledPlan.units[0].id).toBe(keptUnit.id);
    expect(diff.summary.preservedWorkspaceRefs).toBe(1);
    expect(diff.summary.orphanedWorkspaceRefs.length).toBe(1);
    expect(diff.summary.addedLabs).toBe(1);

    const remappedRefs = reconcileWorkspaceRefsForPlan(workspaces[1].curriculumRefs, diff, {
      [removedUnit.id]: keptUnit.id,
    });
    expect(remappedRefs[0].unitId).toBe(keptUnit.id);

    // Revert plan back to default works cleanly
    await useCurriculumStore.getState().revertPlanToDefault('4Ky');
    const reverted = useCurriculumStore.getState().getPlanByClassCode('4Ky')!;
    expect(reverted.sourceFileName).toBeUndefined();
  });

  it('reports orphaned topicId (when unitId survives) and orphaned labId in combined { unitId, labId } refs', async () => {
    const r3 = await parseDocxCurriculumPlan(loadDocxBuffer('3Op_ict.docx'), {
      sourceFileName: '3Op_ict.docx',
    });
    const basePlan = r3.plan;
    const unit0 = basePlan.units.find((u) => u.topics.length > 0)!;
    const topic0 = unit0.topics[0];
    const lab5 = basePlan.labs[4];

    // 1. Incoming plan keeps unit0, removes topic0, and removes lab5
    const incomingPlan = {
      ...basePlan,
      units: basePlan.units.map((u) =>
        u.id === unit0.id ? { ...u, topics: u.topics.slice(1) } : u
      ),
      labs: basePlan.labs.filter((l) => l.id !== lab5.id),
    };

    const wsTopicOrphan: WorkspaceSummary = {
      id: 'ws-topic-orphan',
      title: 'Lekce s odstraněným tématem',
      subjectTheme: 'os',
      authors: ['Učitel'],
      tags: [],
      curriculumRefs: [
        {
          planId: basePlan.id,
          classCode: '3Op',
          unitId: unit0.id,
          topicId: topic0.id,
        },
      ],
      slidesCount: 2,
      sectionsCount: 1,
      questionsCount: 0,
      sync: createSyncMetadata({ id: 'ws-topic-orphan' }),
    };

    const wsCombinedLabOrphan: WorkspaceSummary = {
      id: 'ws-combined-lab-orphan',
      title: 'Lekce se sloučeným odkazem celek + cvičení',
      subjectTheme: 'os',
      authors: ['Učitel'],
      tags: [],
      curriculumRefs: [
        {
          planId: basePlan.id,
          classCode: '3Op',
          unitId: unit0.id,
          labId: lab5.id,
        },
      ],
      slidesCount: 2,
      sectionsCount: 1,
      questionsCount: 0,
      sync: createSyncMetadata({ id: 'ws-combined-lab-orphan' }),
    };

    const wsCombinedSurviving: WorkspaceSummary = {
      id: 'ws-combined-surviving',
      title: 'Lekce se zachovaným odkazem celek + cvičení',
      subjectTheme: 'os',
      authors: ['Učitel'],
      tags: [],
      curriculumRefs: [
        {
          planId: basePlan.id,
          classCode: '3Op',
          unitId: unit0.id,
          labId: basePlan.labs[0].id,
        },
      ],
      slidesCount: 2,
      sectionsCount: 1,
      questionsCount: 0,
      sync: createSyncMetadata({ id: 'ws-combined-surviving' }),
    };

    const diff = computeCurriculumDiff(basePlan, incomingPlan, [
      wsTopicOrphan,
      wsCombinedLabOrphan,
      wsCombinedSurviving,
    ]);

    expect(diff.summary.preservedWorkspaceRefs).toBe(1);
    expect(diff.summary.orphanedWorkspaceRefs.length).toBe(2);
    expect(diff.summary.orphanedWorkspaceRefs.map((o) => o.workspaceId).sort()).toEqual([
      'ws-combined-lab-orphan',
      'ws-topic-orphan',
    ]);
    // Unit survived for both, so suggestedFallbackUnitId should not remap the unit
    for (const orphan of diff.summary.orphanedWorkspaceRefs) {
      expect(orphan.suggestedFallbackUnitId).toBeUndefined();
    }

    const reconciledTopicRefs = reconcileWorkspaceRefsForPlan(wsTopicOrphan.curriculumRefs, diff);
    expect(reconciledTopicRefs[0].unitId).toBe(unit0.id);
    expect(reconciledTopicRefs[0].topicId).toBeUndefined();
  });
});
