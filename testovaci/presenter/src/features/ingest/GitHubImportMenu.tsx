import React, { useState, useRef, useEffect } from 'react';
import { CloudDownload, Loader2, FileJson, X, ChevronDown } from 'lucide-react';
import { fetchGitHubJsonFiles, fetchGitHubFileContent, GitHubFile } from '../publish/githubPublisher';
import { useNotifications } from '../../shared/ui/notifications';

interface GitHubImportMenuProps {
  onImportContent: (content: string, sourceName: string) => void;
}

export const GitHubImportMenu: React.FC<GitHubImportMenuProps> = ({ onImportContent }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [files, setFiles] = useState<GitHubFile[]>([]);
  const [folder, setFolder] = useState('main');
  const menuRef = useRef<HTMLDivElement>(null);
  const notifications = useNotifications();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadFiles = async (targetFolder: string) => {
    setIsLoading(true);
    setFolder(targetFolder);
    try {
      const fetchedFiles = await fetchGitHubJsonFiles(targetFolder);
      setFiles(fetchedFiles);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      notifications.error(`Chyba při načítání souborů: ${msg}`);
      setFiles([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle = () => {
    if (!isOpen) {
      loadFiles(folder);
    }
    setIsOpen(!isOpen);
  };

  const handleFileClick = async (file: GitHubFile) => {
    setIsLoading(true);
    try {
      const content = await fetchGitHubFileContent(file.download_url);
      onImportContent(content, file.name);
      setIsOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      notifications.error(`Chyba při stahování ${file.name}: ${msg}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        onClick={handleToggle}
        className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs text-[var(--success)] border-[var(--success)]"
      >
        <CloudDownload className="w-3.5 h-3.5" />
        Z GitHubu
        <ChevronDown className="w-3 h-3 ml-1" />
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl shadow-xl bg-[var(--bg-surface)] border border-[var(--border-default)] max-h-96 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-surface-2)]">
            <select 
              value={folder} 
              onChange={(e) => loadFiles(e.target.value)}
              className="text-xs bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded px-2 py-1 flex-1 mr-2 text-[var(--text-primary)]"
            >
              <option value="main">Hlavní složka</option>
              <option value="2OP">2OP</option>
              <option value="3OP">3OP</option>
              <option value="4OP">4OP</option>
              <option value="4Ky">4Ky</option>
            </select>
            <button onClick={() => setIsOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-1.5">
            {isLoading ? (
              <div className="flex items-center justify-center p-6 text-[var(--text-muted)]">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            ) : files.length === 0 ? (
              <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                V této složce nejsou žádné .json soubory (musí být nahrány přes Učebnu).
              </div>
            ) : (
              <div className="space-y-0.5">
                {files.map(file => (
                  <button
                    key={file.path}
                    onClick={() => handleFileClick(file)}
                    className="w-full text-left px-2.5 py-2 text-xs rounded-lg hover:bg-[var(--bg-inset)] transition-colors flex items-start gap-2.5 group"
                  >
                    <FileJson className="w-4 h-4 text-[var(--text-secondary)] mt-0.5 group-hover:text-[var(--primary)] transition-colors" />
                    <span className="truncate flex-1 text-[var(--text-primary)]">{file.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
