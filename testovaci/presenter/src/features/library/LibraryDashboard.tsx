import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Copy,
  FileText,
  FolderOpen,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  CURRICULUM_CLASSES,
  type CurriculumClassCode,
  type CurriculumClassInfo,
  type SyllabusItem,
} from '../curriculum/thematicPlans';
import { useLibraryStore } from '../../core/store/useLibraryStore';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { useSettingsStore } from '../../core/store/useSettingsStore';
import { SAMPLE_TEMPLATES, type SampleTemplate } from '../../services/storage/sampleGallery';
import type { WorkspaceSummary } from '../../core/types/workspace';
import type { SubjectTheme } from '../../shared/theme/subjectTheme';
import { StatusBadge, type StatusBadgeVariant } from '../../shared/ui/StatusBadge';
import { useNotifications } from '../../shared/ui/notifications';

type LibraryTab = 'matrix' | 'lessons' | 'templates';

interface LibraryDashboardProps {
  initialTab?: LibraryTab;
}

const SUBJECT_BADGE: Record<SubjectTheme, { label: string; className: string }> = {
  os: {
    label: 'Operační systémy',
    className: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20',
  },
  net: {
    label: 'Počítačové sítě',
    className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  },
  cyber: {
    label: 'Kybernetická bezpečnost',
    className: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20',
  },
};

function resolveWorkspaceBadge(item: WorkspaceSummary): StatusBadgeVariant {
  if (item.sync.syncStatus === 'conflict') return 'conflict';
  if (item.sync.syncStatus === 'synced') return 'synced';
  if (item.curriculumRefs.length === 0 && item.sync.localRevision <= 1) {
    return 'draft_unlinked';
  }
  return 'offline_saved';
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('cs-CZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const LibraryDashboard: React.FC<LibraryDashboardProps> = ({
  initialTab = 'lessons',
}) => {
  const navigate = useNavigate();
  const notifications = useNotifications();

  const items = useLibraryStore((s) => s.items);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const createEmptyLesson = useLibraryStore((s) => s.createEmptyLesson);
  const cloneFromSample = useLibraryStore((s) => s.cloneFromSample);
  const duplicateLesson = useLibraryStore((s) => s.duplicateLesson);
  const deleteLesson = useLibraryStore((s) => s.deleteLesson);

  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const closeWorkspace = useWorkspaceStore((s) => s.closeWorkspace);

  const teacherName = useSettingsStore((s) => s.settings.teacherProfile.displayName || '');
  const defaultSubjectTheme = useSettingsStore((s) => s.settings.defaultSubjectTheme);

  const [activeTab, setActiveTab] = useState<LibraryTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [themeFilter, setThemeFilter] = useState<SubjectTheme | 'all'>('all');
  const [selectedClassFilter, setSelectedClassFilter] = useState<CurriculumClassCode | 'all'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isNewLessonOpen, setIsNewLessonOpen] = useState(false);
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonTheme, setNewLessonTheme] = useState<SubjectTheme>(defaultSubjectTheme);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (themeFilter !== 'all' && item.subjectTheme !== themeFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.authors.some((a) => a.toLowerCase().includes(q)) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.curriculumRefs.some((r) => r.classCode.toLowerCase().includes(q))
      );
    });
  }, [items, searchQuery, themeFilter]);

  const classList = useMemo<CurriculumClassInfo[]>(() => {
    const all = Object.values(CURRICULUM_CLASSES);
    if (selectedClassFilter === 'all') return all;
    return all.filter((c) => c.code === selectedClassFilter);
  }, [selectedClassFilter]);

  const handleCreateLessonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newLessonTitle.trim() || 'Nová lekce';
    const bundle = await createEmptyLesson({
      title,
      subjectTheme: newLessonTheme,
      teacherName: teacherName || undefined,
    });
    await openWorkspace(bundle.workspace.id);
    setNewLessonTitle('');
    setIsNewLessonOpen(false);
    notifications.success(`Lekce „${bundle.workspace.title}“ byla vytvořena a uložena offline.`);
    navigate(`/lessons/${bundle.workspace.id}/edit`);
  };

  const handleOpenLesson = async (id: string, target: 'edit' | 'present' | 'share') => {
    const loaded = await openWorkspace(id);
    if (!loaded) {
      notifications.error('Lekci se nepodařilo načíst z lokálního úložiště.');
      return;
    }
    navigate(`/lessons/${id}/${target}`);
  };

  const handleDuplicate = async (id: string) => {
    const duplicated = await duplicateLesson(id);
    if (!duplicated) {
      notifications.error('Duplikace lekce selhala.');
      return;
    }
    notifications.success(`Vytvořena kopie „${duplicated.workspace.title}“.`);
  };

  const handleDeleteConfirmed = async (id: string, title: string) => {
    if (activeWorkspaceId === id) {
      await closeWorkspace({ clearLastOpened: true });
    }
    await deleteLesson(id);
    setConfirmDeleteId(null);
    notifications.info(`Lekce „${title}“ byla odstraněna.`);
  };

  const handleUseSample = async (tpl: SampleTemplate) => {
    const bundle = await cloneFromSample(tpl.id, teacherName || undefined);
    await openWorkspace(bundle.workspace.id);
    notifications.success(`Šablona „${tpl.title}“ zkopírována jako nová lekce.`);
    navigate(`/lessons/${bundle.workspace.id}/edit`);
  };

  const handleCreateFromSyllabus = async (cls: CurriculumClassInfo, unit: SyllabusItem) => {
    const bundle = await createEmptyLesson({
      title: unit.unit,
      subjectTheme: cls.subjectCode,
      teacherName: teacherName || undefined,
      curriculumRefs: [
        {
          planId: `plan-${cls.code.toLowerCase()}`,
          classCode: cls.code,
          unitId: unit.id,
        },
      ],
    });
    await openWorkspace(bundle.workspace.id);
    notifications.success(`Vytvořena lekce pro ${cls.label}: ${unit.unit}`);
    navigate(`/lessons/${bundle.workspace.id}/edit`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1674bb]/10 text-[#1674bb] border border-[#1674bb]/20">
              Local-First Knihovna
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              VOŠ a SPŠE Františka Křižíka
            </span>
          </div>
          <h1
            className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Plány & Knihovna
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Vaše lekce jsou automaticky ukládány do prohlížeče (IndexedDB). Ukázky najdete odděleně v galerii šablon.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsNewLessonOpen((prev) => !prev)}
            className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Nová lekce
          </button>
          <button
            type="button"
            onClick={() => navigate('/create')}
            className="btn-secondary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Importovat .md / .json
          </button>
        </div>
      </div>

      {/* Inline New Lesson Drawer */}
      {isNewLessonOpen && (
        <form
          onSubmit={handleCreateLessonSubmit}
          className="p-4 rounded-2xl border border-[#1674bb]/30 bg-[var(--bg-surface)] shadow-sm flex flex-col md:flex-row items-stretch md:items-end gap-3"
        >
          <div className="flex-1 space-y-1">
            <label className="text-xs font-bold text-[var(--text-secondary)]">Název nové lekce</label>
            <input
              type="text"
              value={newLessonTitle}
              onChange={(e) => setNewLessonTitle(e.target.value)}
              placeholder="Např. Bash a shell v Linuxu (3 × 45 min)"
              autoFocus
              className="input-field w-full px-3 py-2 text-sm rounded-xl"
            />
          </div>
          <div className="w-full md:w-56 space-y-1">
            <label className="text-xs font-bold text-[var(--text-secondary)]">Předmětové téma</label>
            <select
              value={newLessonTheme}
              onChange={(e) => setNewLessonTheme(e.target.value as SubjectTheme)}
              className="input-field w-full px-3 py-2 text-sm rounded-xl"
            >
              <option value="os">Operační systémy (OS)</option>
              <option value="net">Počítačové sítě (Sítě)</option>
              <option value="cyber">Kybernetická bezpečnost</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="btn-primary px-4 py-2 text-xs font-bold cursor-pointer">
              Vytvořit a otevřít
            </button>
            <button
              type="button"
              onClick={() => setIsNewLessonOpen(false)}
              className="btn-ghost px-3 py-2 text-xs cursor-pointer"
            >
              Zrušit
            </button>
          </div>
        </form>
      )}

      {/* 3 Canonical Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
        <TabButton
          active={activeTab === 'lessons'}
          onClick={() => setActiveTab('lessons')}
          icon={<FolderOpen className="w-4 h-4" />}
          label={`Moje lekce & koncepty (${items.length})`}
        />
        <TabButton
          active={activeTab === 'matrix'}
          onClick={() => setActiveTab('matrix')}
          icon={<BookOpen className="w-4 h-4" />}
          label="Matice tematických plánů"
        />
        <TabButton
          active={activeTab === 'templates'}
          onClick={() => setActiveTab('templates')}
          icon={<Sparkles className="w-4 h-4" />}
          label={`Ukázky & Šablony (${SAMPLE_TEMPLATES.length})`}
        />
      </div>

      {/* TAB 1: Moje lekce & koncepty */}
      {activeTab === 'lessons' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Hledat podle názvu, třídy nebo autora..."
                className="input-field w-full pl-9 pr-3 py-2 text-xs rounded-xl"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: 'Vše' },
                  { id: 'os', label: 'OS' },
                  { id: 'net', label: 'Sítě' },
                  { id: 'cyber', label: 'Kyber' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setThemeFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    themeFilter === chip.id
                      ? 'bg-[#1674bb] text-white'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="p-10 text-center text-sm text-[var(--text-secondary)] animate-pulse">
              Načítám uložené lekce z IndexedDB...
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#1674bb]/10 text-[#1674bb] flex items-center justify-center mx-auto">
                <FolderOpen className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Zatím nemáte žádné vlastní lekce
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Začněte čistou lekcí, naimportujte Markdown či JSON, nebo si zkopírujte připravenou šablonu z galerie ukázek.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewLessonOpen(true)}
                  className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Nová lekce
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/create')}
                  className="btn-secondary px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" /> Importovat .md / .json
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('templates')}
                  className="btn-ghost px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" /> Prohlédnout Ukázky & Šablony
                </button>
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-secondary)]">
              Vyhledávání neodpovídá žádná lekce.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredItems.map((item) => {
                const badge = SUBJECT_BADGE[item.subjectTheme] || SUBJECT_BADGE.os;
                const isConfirming = confirmDeleteId === item.id;
                const isActive = activeWorkspaceId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-5 rounded-2xl border bg-[var(--bg-surface)] flex flex-col justify-between gap-4 transition-all ${
                      isActive
                        ? 'border-[#1674bb] ring-2 ring-[#1674bb]/15 shadow-sm'
                        : 'border-[var(--border-default)] hover:border-[#1674bb]/60'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <StatusBadge variant={resolveWorkspaceBadge(item)} />
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-[var(--text-primary)] line-clamp-2">
                          {item.title}
                        </h3>
                        {item.curriculumRefs.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {item.curriculumRefs.map((ref, idx) => (
                              <span
                                key={`${ref.classCode}-${idx}`}
                                className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
                              >
                                {ref.classCode}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                        <span className="flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5" /> {item.slidesCount} snímků
                        </span>
                        <span className="flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" /> {item.sectionsCount} kapitol
                        </span>
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {item.questionsCount} otázek
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {formatUpdatedAt(item.sync.updatedAt)}
                        </span>
                        {item.authors[0] && <span className="truncate max-w-[120px]">{item.authors[0]}</span>}
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-red-500/10 border border-red-500/20">
                          <span className="text-[11px] font-bold text-red-600 dark:text-red-400">
                            Opravdu smazat?
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteConfirmed(item.id, item.title)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Smazat
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="btn-ghost px-2 py-1 text-[11px] cursor-pointer"
                            >
                              Zrušit
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenLesson(item.id, 'edit')}
                            className="btn-primary flex-1 py-1.5 px-3 text-xs font-bold cursor-pointer"
                          >
                            Otevřít v editoru
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOpenLesson(item.id, 'present')}
                            title="Promítat ve třídě"
                            className="btn-secondary p-1.5 text-xs cursor-pointer"
                          >
                            <Play className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicate(item.id)}
                            title="Duplikovat lekci"
                            className="btn-secondary p-1.5 text-xs cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Smazat lekci"
                            className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-red-500 hover:border-red-500/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Matice tematických plánů */}
      {activeTab === 'matrix' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedClassFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  selectedClassFilter === 'all'
                    ? 'bg-[#1674bb] text-white'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                Vše
              </button>
              {Object.values(CURRICULUM_CLASSES).map((cls) => (
                <button
                  key={cls.code}
                  type="button"
                  onClick={() => setSelectedClassFilter(cls.code)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    selectedClassFilter === cls.code
                      ? 'bg-[#1674bb] text-white'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {cls.code} ({cls.hours}h)
                </button>
              ))}
            </div>

            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
              Import .docx tematického plánu (Fáze 2)
            </span>
          </div>

          <div className="space-y-6">
            {classList.map((cls) => {
              const coveredUnitIds = new Set(
                items.flatMap((ws) =>
                  ws.curriculumRefs
                    .filter((ref) => ref.classCode === cls.code && ref.unitId)
                    .map((ref) => ref.unitId as string)
                )
              );
              const coveredCount = cls.items.filter((u) => coveredUnitIds.has(u.id)).length;
              const progressPct =
                cls.items.length > 0 ? Math.round((coveredCount / cls.items.length) * 100) : 0;

              return (
                <div
                  key={cls.code}
                  className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden"
                >
                  <div className="p-4 bg-[var(--bg-surface-2)] border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#1674bb]/10 text-[#1674bb] font-mono text-xs font-bold">
                          {cls.label}
                        </span>
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {cls.subjectTitle} — {cls.name}
                        </h3>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1">{cls.highlight}</p>
                    </div>

                    <div className="sm:text-right space-y-1 min-w-[200px]">
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Pokrytí: {coveredCount} / {cls.items.length} jednotek ({cls.hours}h)
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--bg-inset)] overflow-hidden border border-[var(--border-subtle)]">
                        <div
                          className="h-full bg-[#1674bb] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)]">
                    {cls.items.map((unit) => {
                      const linkedLessons = items.filter((ws) =>
                        ws.curriculumRefs.some(
                          (ref) => ref.classCode === cls.code && ref.unitId === unit.id
                        )
                      );
                      return (
                        <div
                          key={unit.id}
                          className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[var(--bg-surface-2)]/50 transition-colors"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--text-secondary)]">
                                {unit.period} · {unit.hours}h
                              </span>
                              <span className="text-sm font-bold text-[var(--text-primary)]">
                                {unit.unit}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {unit.topics.map((topic, idx) => (
                                <span
                                  key={idx}
                                  className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-inset)] px-2 py-0.5 rounded border border-[var(--border-subtle)]"
                                >
                                  {topic}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {linkedLessons.map((lesson) => (
                              <button
                                key={lesson.id}
                                type="button"
                                onClick={() => void handleOpenLesson(lesson.id, 'edit')}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 cursor-pointer"
                              >
                                {lesson.title}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => void handleCreateFromSyllabus(cls, unit)}
                              className="btn-secondary px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Vytvořit lekci
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Ukázky & Šablony */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#1674bb]/5 border border-[#1674bb]/20 text-xs text-[var(--text-secondary)]">
            Ukázkové lekce jsou oddělené od vašich projektů a nikdy nepřepíší vaši práci. Kliknutím na{' '}
            <strong>„Použít jako základ“</strong> vytvoříte novou samostatnou kopii s vlastním ID.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SAMPLE_TEMPLATES.map((tpl) => {
              const badge = SUBJECT_BADGE[tpl.subjectTheme] || SUBJECT_BADGE.os;
              return (
                <div
                  key={tpl.id}
                  className="p-5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                        Ukázková šablona · {tpl.recommendedClass}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-[var(--text-primary)]">{tpl.title}</h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {tpl.description}
                    </p>

                    <div className="flex items-center gap-4 text-[11px] text-[var(--text-muted)] pt-1">
                      <span className="flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5" /> {tpl.slidesCount} snímků
                      </span>
                      <span className="flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5" /> {tpl.sectionsCount} kapitol
                      </span>
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {tpl.questionsCount} otázek
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleUseSample(tpl)}
                    className="btn-primary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" /> Použít jako základ
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
        active
          ? 'bg-[#1674bb] text-white shadow-sm'
          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
