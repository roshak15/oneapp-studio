import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Info,
  Layers,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  useCurriculumStore,
  type DocxImportPreviewItem,
} from '../../core/store/useCurriculumStore';
import { useNotifications } from '../../shared/ui/notifications';

interface DocxPlanImportPanelProps {
  onCommitted?: (savedCount: number) => void;
  compact?: boolean;
}

export const DocxPlanImportPanel: React.FC<DocxPlanImportPanelProps> = ({
  onCommitted,
  compact = false,
}) => {
  const notifications = useNotifications();
  const previewDocxImport = useCurriculumStore((s) => s.previewDocxImport);
  const commitPlanImport = useCurriculumStore((s) => s.commitPlanImport);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [items, setItems] = useState<DocxImportPreviewItem[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<Record<string, boolean>>({});
  const [expandedDiffs, setExpandedDiffs] = useState<Record<string, boolean>>({});
  const [remapDecisions, setRemapDecisions] = useState<Record<string, Record<string, string>>>({});
  const [parseErrors, setParseErrors] = useState<string[]>([]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => /\.docx$/i.test(f.name));
    if (files.length === 0) {
      notifications.error('Vyberte prosím jeden nebo více souborů ve formátu .docx.');
      return;
    }

    setIsParsing(true);
    setParseErrors([]);
    try {
      const results = await Promise.all(
        files.map(async (f) => {
          try {
            const preview = await previewDocxImport(f, f.name);
            return { ok: true as const, preview };
          } catch (err) {
            return {
              ok: false as const,
              error: `${f.name}: ${err instanceof Error ? err.message : String(err)}`,
            };
          }
        })
      );

      const loaded: DocxImportPreviewItem[] = [];
      const errors: string[] = [];
      const checked: Record<string, boolean> = {};
      const remaps: Record<string, Record<string, string>> = {};

      for (const r of results) {
        if (r.ok) {
          loaded.push(r.preview);
          checked[r.preview.fileName] = true;
          const fileRemaps: Record<string, string> = {};
          for (const orphan of r.preview.diff.summary.orphanedWorkspaceRefs) {
            if (orphan.ref.unitId && orphan.suggestedFallbackUnitId) {
              fileRemaps[orphan.ref.unitId] = orphan.suggestedFallbackUnitId;
            }
          }
          remaps[r.preview.fileName] = fileRemaps;
        } else {
          errors.push(r.error);
        }
      }

      setItems(loaded);
      setSelectedFiles(checked);
      setRemapDecisions(remaps);
      setParseErrors(errors);
      if (loaded.length > 0) {
        setExpandedDiffs({ [loaded[0].fileName]: true });
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleCommitAll = async () => {
    const chosen = items.filter((item) => selectedFiles[item.fileName]);
    if (chosen.length === 0) return;

    setIsSaving(true);
    try {
      for (const item of chosen) {
        await commitPlanImport(item.diff, remapDecisions[item.fileName]);
      }
      notifications.success(
        `Uloženo ${chosen.length} tematických plánů do knihovny.`
      );
      onCommitted?.(chosen.length);
    } catch (err) {
      notifications.error(
        `Chyba při ukládání plánů: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'max-w-6xl mx-auto px-4 md:px-6 py-6 space-y-6'}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[var(--primary-hover)]" />
            Import tematických plánů (.docx)
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Nahrajte jeden nebo více souborů najednou (např. 2Op_ict.docx, 3Op_ict.docx, 4Op_ict.docx, 4Ky_ict.docx).
            Parser běží lokálně v prohlížeči a zachová stávající vazby lekcí na jednotky.
          </p>
        </div>

        {items.some((item) => selectedFiles[item.fileName]) && (
          <button
            type="button"
            onClick={() => void handleCommitAll()}
            disabled={isSaving}
            className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {isSaving
              ? 'Ukládám plány...'
              : `Uložit plány do knihovny (${items.filter((i) => selectedFiles[i.fileName]).length})`}
          </button>
        )}
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void handleFiles(e.dataTransfer.files);
          }
        }}
        className={`p-6 rounded-xl border-2 border-dashed text-center transition-colors ${
          isDragging
            ? 'border-[var(--primary)] bg-[var(--primary-highlight)]'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".docx"
          onChange={(e) => {
            if (e.target.files?.length) void handleFiles(e.target.files);
          }}
          className="hidden"
        />
        <p className="text-sm font-bold text-[var(--text-primary)] flex items-center justify-center gap-2">
          <Upload className="w-5 h-5 text-[var(--primary-hover)] shrink-0" />
          <span>
            {isParsing
              ? 'Zpracovávám strukturu souboru .docx...'
              : 'Přetáhněte soubory .docx sem nebo je vyberte z disku'}
          </span>
        </p>
        <p className="text-xs text-[var(--text-secondary)] mt-1.5 mb-3">
          Podporuje hromadný výběr všech ročníků (2Op, 3Op, 4Op, 4Ky) včetně sekce CVIČENÍ.
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isParsing}
          className="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
        >
          Vybrat soubory .docx
        </button>
      </div>

      {parseErrors.length > 0 && (
        <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-xs text-red-700 dark:text-red-300 space-y-1">
          {parseErrors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      {/* Parsed previews & Diff */}
      {items.length > 0 && (
        <div className="space-y-4">
          {items.map((item) => {
            const { plan } = item.parsed;
            const { diff } = item;
            const isChecked = !!selectedFiles[item.fileName];
            const isDiffExpanded = !!expandedDiffs[item.fileName];

            return (
              <div
                key={item.fileName}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <div className="p-4 bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)] flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) =>
                        setSelectedFiles((prev) => ({
                          ...prev,
                          [item.fileName]: e.target.checked,
                        }))
                      }
                      className="mt-1 rounded"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[var(--primary-highlight)] text-[var(--primary-hover)] font-mono text-xs font-bold border border-[var(--primary)]/20">
                          {plan.classCode}
                        </span>
                        <span className="text-sm font-bold text-[var(--text-primary)]">
                          {plan.subjectName}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">({item.fileName})</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs [font-variant-numeric:tabular-nums] text-[var(--text-secondary)] mt-1">
                        <span>{plan.units.length} jednotek</span>
                        <span>· {item.parsed.stats.topicCount} podtémat</span>
                        <span>· {plan.labs.length} cvičení</span>
                        <span>
                          · {plan.hoursTotal}h ({plan.hoursLecture}h výklad + {plan.hoursLab}h cvičení)
                        </span>
                        {plan.teachers.length > 0 && (
                          <span>· Autoři: {plan.teachers.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    {diff.summary.preservedWorkspaceRefs > 0 && (
                      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25">
                        Zachováno {diff.summary.preservedWorkspaceRefs} vazeb na lekce
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDiffs((prev) => ({
                          ...prev,
                          [item.fileName]: !prev[item.fileName],
                        }))
                      }
                      className="btn-secondary px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {isDiffExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      Diff náhled
                    </button>
                  </div>
                </div>

                {/* Warnings */}
                {item.warnings.length > 0 && (
                  <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex flex-wrap gap-1.5 bg-[var(--bg-inset)]">
                    {item.warnings.map((w, wIdx) => (
                      <span
                        key={wIdx}
                        title={w.message}
                        className={`px-2 py-0.5 rounded-md text-xs font-medium flex items-center gap-1 border ${
                          w.severity === 'warning'
                            ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                            : 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/25'
                        }`}
                      >
                        {w.severity === 'warning' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Info className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {w.message}
                      </span>
                    ))}
                  </div>
                )}

                {/* Diff Details */}
                {isDiffExpanded && (
                  <div className="p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-bold">
                        + {diff.summary.addedUnits} přidaných jednotek
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 font-bold">
                        ~ {diff.summary.modifiedUnits} upravených
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-red-500/10 text-red-700 dark:text-red-300 font-bold">
                        - {diff.summary.removedUnits} odebraných
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[var(--primary-highlight)] text-[var(--primary-hover)] font-bold flex items-center gap-1">
                        <Wrench className="w-3 h-3" /> +{diff.summary.addedLabs} / ~
                        {diff.summary.modifiedLabs} / -{diff.summary.removedLabs} CVIČENÍ
                      </span>
                    </div>

                    {/* Orphan remap helper if any unit referenced by a lesson was removed */}
                    {diff.summary.orphanedWorkspaceRefs.length > 0 && (
                      <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-2">
                        <div className="font-bold text-amber-800 dark:text-amber-200">
                          Odpojené vazby existujících lekcí ({diff.summary.orphanedWorkspaceRefs.length}):
                        </div>
                        {diff.summary.orphanedWorkspaceRefs.map((orphan, oIdx) => {
                          const oldUnitId = orphan.ref.unitId || '';
                          const currentTarget =
                            remapDecisions[item.fileName]?.[oldUnitId] || '';
                          return (
                            <div
                              key={oIdx}
                              className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-surface)] p-2 rounded-lg"
                            >
                              <span>
                                Lekce <strong>{orphan.workspaceTitle}</strong> odkazovala na{' '}
                                <code>{oldUnitId || orphan.ref.labId}</code>
                              </span>
                              {orphan.ref.unitId && (
                                <select
                                  value={currentTarget}
                                  onChange={(e) =>
                                    setRemapDecisions((prev) => ({
                                      ...prev,
                                      [item.fileName]: {
                                        ...(prev[item.fileName] || {}),
                                        [oldUnitId]: e.target.value,
                                      },
                                    }))
                                  }
                                  className="input-field px-2 py-1 text-xs rounded-lg"
                                >
                                  <option value="">Ponechat odpojenou vazbu</option>
                                  {diff.reconciledPlan.units.map((u) => (
                                    <option key={u.id} value={u.id}>
                                      Přemapovat na: {u.title}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                      {diff.unitDiffs.map((uDiff, uIdx) => {
                        const title =
                          uDiff.incomingUnit?.title || uDiff.existingUnit?.title || 'Jednotka';
                        const badgeClass =
                          uDiff.kind === 'added'
                            ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                            : uDiff.kind === 'modified'
                              ? 'border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300'
                              : uDiff.kind === 'removed'
                                ? 'border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-300'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]';
                        const prefix =
                          uDiff.kind === 'added'
                            ? '+'
                            : uDiff.kind === 'modified'
                              ? '~'
                              : uDiff.kind === 'removed'
                                ? '-'
                                : '•';
                        return (
                          <div
                            key={uIdx}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${badgeClass}`}
                          >
                            <span className="truncate">
                              <strong>{prefix}</strong> {title}
                            </span>
                            {uDiff.incomingUnit && (
                              <span className="text-xs font-mono [font-variant-numeric:tabular-nums] shrink-0">
                                {uDiff.incomingUnit.allocatedHours}h · {uDiff.incomingUnit.topics.length} témat
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {plan.labs.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-subtle)]">
                        <div className="font-bold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[var(--primary-hover)]" />
                          Rozpoznaná CVIČENÍ ({plan.labs.length}):
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {plan.labs.map((lab) => (
                            <span
                              key={lab.id}
                              className="px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs"
                            >
                              <strong>{lab.displayNumber}</strong> {lab.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
