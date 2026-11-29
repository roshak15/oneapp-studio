import React, { useState } from 'react';
import {
  X,
  Database,
  Plus,
  Trash2,
  Download,
  Upload,
  Calendar,
  Layers,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { LectureDeck } from '../../core/types/presentation';
import { StudyDocument } from '../../core/types/document';
import {
  listSavedProjects,
  saveProjectSlot,
  loadProjectSlot,
  deleteProjectSlot,
  SavedProjectMeta,
} from '../../services/storage/localProject';
import { useNotifications } from '../../shared/ui/notifications';

interface ProjectStorageModalProps {
  isOpen: boolean;
  onClose: () => void;
  deck: LectureDeck;
  document: StudyDocument;
  onLoadProject: (deck: LectureDeck, doc: StudyDocument) => void;
}

export const ProjectStorageModal: React.FC<ProjectStorageModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <ProjectStorageModalContent {...props} />;
};

const ProjectStorageModalContent: React.FC<ProjectStorageModalProps> = ({
  onClose,
  deck,
  document: doc,
  onLoadProject,
}) => {
  const notifications = useNotifications();
  const [projects, setProjects] = useState<SavedProjectMeta[]>(() => listSavedProjects());
  const [projectName, setProjectName] = useState(() => deck.title || 'Nová prezentace');
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const initial = listSavedProjects();
    return initial.length > 0 ? initial[0].id : null;
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const refreshList = () => {
    const list = listSavedProjects();
    setProjects(list);
    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
  };

  const handleSaveCurrent = (asNew = false) => {
    const targetId = asNew || !selectedId ? `proj-${Date.now()}` : selectedId;
    const name = projectName.trim() || deck.title || 'Uložený projekt';
    saveProjectSlot(targetId, name, deck, doc);
    setSelectedId(targetId);
    refreshList();
    notifications.success(`Projekt „${name}“ byl uložen do prohlížeče!`);
  };

  const handleLoadSelected = (idToLoad: string) => {
    const data = loadProjectSlot(idToLoad);
    if (!data) {
      notifications.error('Nepodařilo se načíst vybraný projekt.');
      return;
    }
    onLoadProject(data.deck, data.document);
    notifications.success(`Projekt „${data.name}“ byl úspěšně načten.`);
    onClose();
  };

  const handleConfirmDelete = (idToDelete: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteProjectSlot(idToDelete);
    const remaining = listSavedProjects();
    setProjects(remaining);
    setConfirmDeleteId(null);
    if (selectedId === idToDelete) {
      setSelectedId(remaining.length > 0 ? remaining[0].id : null);
    }
    notifications.info(`Projekt „${name}“ byl smazán.`);
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString('cs-CZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl w-full max-w-2xl shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)]">
          <div className="flex items-center gap-2.5 text-[var(--primary-hover)]">
            <div className="p-2 rounded-lg bg-[var(--primary-highlight)]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Správce projektů v prohlížeči
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Ulož si rozpracované prezentace lokálně do počítače a kdykoliv se k nim vrať.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sekce: Uložit aktuální */}
        <div className="p-5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
            Název pro uložení aktuálního projektu
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Zadej název prezentace..."
              className="input-field flex-1 px-3 py-2 text-xs rounded-lg"
            />
            <button
              onClick={() => handleSaveCurrent(true)}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Uložit jako nový
            </button>
            {selectedId && (
              <button
                onClick={() => handleSaveCurrent(false)}
                className="btn-secondary px-3 py-2 text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                title="Přepsat aktuálně vybraný slot"
              >
                <Upload className="w-3.5 h-3.5" /> Přepsat vybraný
              </button>
            )}
          </div>
        </div>

        {/* Seznam uložených projektů */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              Uložené projekty ({projects.length})
            </span>
          </div>

          {projects.length === 0 ? (
            <div className="text-center py-10 px-4 rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-inset)] space-y-1.5">
              <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2">
                <Database className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Zatím žádný uložený projekt</span>
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Pomocí formuláře výše můžeš uložit aktuální stav své práce.
              </p>
            </div>
          ) : (
            projects.map((proj) => {
              const isSelected = selectedId === proj.id;
              const isConfirmingDelete = confirmDeleteId === proj.id;
              return (
                <div
                  key={proj.id}
                  onClick={() => setSelectedId(proj.id)}
                  className={`group p-3.5 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--primary-highlight)] border-[var(--primary)] text-[var(--text-primary)] shadow-sm'
                      : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:border-[var(--border-default)]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-[var(--primary)] text-[var(--primary-text-on)]'
                          : 'bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold truncate text-[var(--text-primary)]">
                          {proj.name}
                        </h4>
                        {proj.subject && (
                          <span className="text-xs px-1.5 py-0.5 rounded-md bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                            {proj.subject}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs [font-variant-numeric:tabular-nums] text-[var(--text-secondary)]">
                        <span className="flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5" /> {proj.slidesCount} snímků
                        </span>
                        {proj.sectionsCount > 0 && (
                          <span className="flex items-center gap-1">
                            <FileText className="w-3.5 h-3.5" /> {proj.sectionsCount} kapitol
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" /> {formatDate(proj.updatedAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-3">
                    {isConfirmingDelete ? (
                      <>
                        <button
                          onClick={(e) => handleConfirmDelete(proj.id, proj.name, e)}
                          className="px-2.5 py-1 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer"
                        >
                          Potvrdit smazání
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(null);
                          }}
                          className="btn-ghost px-2 py-1 text-xs cursor-pointer"
                        >
                          Zrušit
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLoadSelected(proj.id);
                          }}
                          className="btn-primary px-3 py-1.5 text-xs flex items-center gap-1 font-semibold cursor-pointer"
                          title="Načíst tento projekt do studia"
                        >
                          <Download className="w-3.5 h-3.5" /> Načíst
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(proj.id);
                          }}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-700 dark:hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                          title="Smazat projekt"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Data zůstávají pouze ve tvém webovém prohlížeči.</span>
          </div>
          <button onClick={onClose} className="btn-secondary px-4 py-1.5 text-xs cursor-pointer">
            Zavřít
          </button>
        </div>
      </div>
    </div>
  );
};
