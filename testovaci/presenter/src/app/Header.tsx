import React, { useState, useEffect } from 'react';
import {
  Presentation,
  Upload,
  CheckCircle2,
  Terminal,
  Sparkles,
  Share2,
  BookOpen,
  Sun,
  Moon,
  Cpu,
  Globe,
  ShieldCheck,
  ChevronDown,
  Database,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { LectureDeck } from '../core/types/presentation';
import { StudyDocument } from '../core/types/document';
import { WorkflowStep } from './WorkflowStepper';
import type { CurriculumClassId } from '../features/cmdlab/packCatalog';
import { OP2_BLUE, OP2_LOGO_PNG_DATA_URI } from '../shared/theme/op2Brand';
import {
  SUBJECT_THEME_LIST,
  SubjectTheme,
  ColorScheme,
  detectSubjectTheme,
  loadSavedColorScheme,
  loadSavedSubjectTheme,
  applyColorScheme,
  applySubjectTheme,
} from '../shared/theme/subjectTheme';

export type AppPrimaryMode = 'studio' | 'ingest' | 'quiz' | 'cmdlab' | 'ai' | 'export';
export type AppViewMode = 'presentation' | 'document' | 'test';

/** Ponecháno pro zpětnou kompatibilitu importů – definice žije v `theme/subjectTheme.ts`. */
export type { SubjectTheme };

interface HeaderProps {
  deck: LectureDeck;
  document: StudyDocument;
  workflowStep?: WorkflowStep;
  onWorkflowStepChange?: (step: WorkflowStep) => void;
  canProceedToEdit?: boolean;
  activeMode?: AppPrimaryMode;
  onModeChange?: (mode: AppPrimaryMode) => void;
  selectedClass?: CurriculumClassId;
  onClassChange?: (cls: CurriculumClassId) => void;
  onOpenCurriculumModal?: () => void;
  onSubjectThemeChange?: (theme: SubjectTheme) => void;
  onOpenStorageModal?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

const SUBJECT_THEME_ICONS: Record<SubjectTheme, React.ReactNode> = {
  os: <Cpu className="w-3.5 h-3.5" />,
  net: <Globe className="w-3.5 h-3.5" />,
  cyber: <ShieldCheck className="w-3.5 h-3.5" />,
};

const SUBJECT_THEMES = SUBJECT_THEME_LIST.map((t) => ({
  id: t.id,
  label: t.label,
  shortLabel: t.shortLabel,
  icon: SUBJECT_THEME_ICONS[t.id],
  color: t.palette.primary,
}));

const CLASS_OPTIONS: { code: CurriculumClassId; label: string }[] = [
  { code: '2Op', label: '2.Op: Počítačové sítě (L2/L3)' },
  { code: '3Op', label: '3.Op: Klientské OS & Skripty' },
  { code: '4Op', label: '4.Op: Serverové OS & AD' },
  { code: '4Ky', label: '4.Ky: Kybernetická bezpečnost' },
];

export const Header: React.FC<HeaderProps> = ({
  deck,
  onWorkflowStepChange,
  activeMode = 'studio',
  onModeChange,
  selectedClass = '2Op',
  onClassChange,
  onOpenCurriculumModal,
  onSubjectThemeChange,
  onOpenStorageModal,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}) => {
  const [theme, setTheme] = useState<ColorScheme>(
    () =>
      loadSavedColorScheme() ||
      (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  );
  const [subjectTheme, setSubjectTheme] = useState<SubjectTheme>(
    () => loadSavedSubjectTheme() || detectSubjectTheme(deck.subject)
  );
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isClassMenuOpen, setIsClassMenuOpen] = useState(false);

  useEffect(() => {
    applyColorScheme(theme);
    applySubjectTheme(subjectTheme);
    if (onSubjectThemeChange) onSubjectThemeChange(subjectTheme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleTheme = () => {
    const newTheme: ColorScheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    applyColorScheme(newTheme, true);
  };

  const handleSelectSubjectTheme = (id: SubjectTheme) => {
    setSubjectTheme(id);
    applySubjectTheme(id, true);
    setIsThemeMenuOpen(false);
    if (onSubjectThemeChange) onSubjectThemeChange(id);
  };

  const currentThemeObj = SUBJECT_THEMES.find((t) => t.id === subjectTheme) || SUBJECT_THEMES[0];

  const handleNavClick = (mode: AppPrimaryMode) => {
    if (onModeChange) {
      onModeChange(mode);
    } else if (onWorkflowStepChange) {
      if (mode === 'studio') onWorkflowStepChange('edit');
      else if (mode === 'ingest') onWorkflowStepChange('input');
      else if (mode === 'export') onWorkflowStepChange('export');
    }
  };

  const navItems: { id: AppPrimaryMode; label: string; badge?: string; icon: React.ReactNode }[] = [
    { id: 'studio', label: 'Studio materiálů', icon: <Presentation className="w-3.5 h-3.5" /> },
    { id: 'ingest', label: 'Vstup z Perplexity / Antigravity', icon: <Upload className="w-3.5 h-3.5" /> },
    { id: 'quiz', label: 'Studentský testovač', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    { id: 'cmdlab', label: 'Praktická cvičení', badge: 'CmdLab', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'ai', label: 'AI Generátor', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'export', label: 'Export & Distribuce', icon: <Share2 className="w-3.5 h-3.5" /> },
  ];

  return (
    <header
      className="sticky top-0 z-40 px-4 md:px-6 py-2.5 border-b border-[var(--border-subtle)]"
      style={{
        background: 'var(--header-bg)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
      }}
    >
      <div className="max-w-[1920px] w-full mx-auto flex flex-col lg:flex-row items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-start">
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center p-1.5 shadow-sm overflow-hidden shrink-0"
              style={{ background: OP2_BLUE }}
            >
              <img
                src={OP2_LOGO_PNG_DATA_URI}
                alt="SPŠE Františka Křižíka"
                className="w-full h-full object-contain filter brightness-0 invert"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1
                  className="font-bold leading-tight text-sm md:text-base text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.01em' }}
                >
                  SPŠE Františka Křižíka
                </h1>
                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#1674bb]/10 text-[#1674bb] border border-[#1674bb]/20">
                  OneAPP
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Sjednocená platforma pro výuku a testování
              </p>
            </div>
          </div>

          <div className="lg:hidden flex items-center gap-1">
            {onOpenCurriculumModal && (
              <button
                onClick={onOpenCurriculumModal}
                className="px-2.5 py-1 text-xs rounded-lg bg-[#1674bb]/10 text-[#1674bb] font-bold border border-[#1674bb]/20 flex items-center gap-1"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{selectedClass}</span>
              </button>
            )}
          </div>
        </div>

        {/* 6-tab Navigation */}
        <nav className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] overflow-x-auto max-w-full">
          {navItems.map((item) => {
            const isActive = activeMode === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#1674bb] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase tracking-wider ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Controls */}
        <div className="flex items-center gap-2 w-full lg:w-auto justify-end">
          {/* Class Selector */}
          <div className="relative hidden xl:block">
            <button
              onClick={() => setIsClassMenuOpen(!isClassMenuOpen)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#1674bb] transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1674bb]" />
              <span>{selectedClass}: ŠVP Témata</span>
              <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
            </button>

            {isClassMenuOpen && (
              <div className="absolute right-0 mt-1 w-56 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-xl z-50 animate-in fade-in zoom-in-95">
                {CLASS_OPTIONS.map((cls) => (
                  <button
                    key={cls.code}
                    onClick={() => {
                      if (onClassChange) onClassChange(cls.code);
                      setIsClassMenuOpen(false);
                      if (onOpenCurriculumModal) onOpenCurriculumModal();
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      selectedClass === cls.code
                        ? 'bg-[#1674bb]/10 text-[#1674bb] font-bold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{cls.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {onUndo && onRedo && (
            <div className="flex items-center gap-1 border-r border-[var(--border-subtle)] pr-2">
              <button
                onClick={onUndo}
                disabled={!canUndo}
                title="Zpět (Ctrl+Z)"
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={onRedo}
                disabled={!canRedo}
                title="Vpřed (Ctrl+Y)"
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Subject Theme Picker */}
          <div className="relative">
            <button
              onClick={() => setIsThemeMenuOpen(!isThemeMenuOpen)}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <span style={{ color: currentThemeObj.color }}>{currentThemeObj.icon}</span>
              <span className="hidden sm:inline">{currentThemeObj.shortLabel}</span>
              <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
            </button>

            {isThemeMenuOpen && (
              <div className="absolute right-0 mt-1 w-44 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-xl z-50">
                {SUBJECT_THEMES.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleSelectSubjectTheme(item.id)}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                      subjectTheme === item.id
                        ? 'bg-[var(--bg-surface-2)] font-bold text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
                    }`}
                  >
                    <span style={{ color: item.color }}>{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {onOpenStorageModal && (
            <button
              onClick={onOpenStorageModal}
              title="Uložené projekty"
              className="p-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Database className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
            className="p-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-600" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
