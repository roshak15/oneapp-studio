import React, { useState, useEffect } from 'react';
import { MonitorPlay, Sun, Moon, Cpu, Globe, ShieldCheck, ChevronDown, Check, Database, RotateCcw, RotateCw, LogOut } from 'lucide-react';
import { LectureDeck } from '../types/presentation';
import { StudyDocument } from '../types/document';
import { WorkflowStepper, WorkflowStep } from './WorkflowStepper';
import { logout } from '../utils/firebase';
import {
  SUBJECT_THEME_LIST,
  SubjectTheme,
  ColorScheme,
  detectSubjectTheme,
  loadSavedColorScheme,
  loadSavedSubjectTheme,
  applyColorScheme,
  applySubjectTheme,
} from '../theme/subjectTheme';

export type AppViewMode = 'presentation' | 'document' | 'test';

/** Ponecháno pro zpětnou kompatibilitu importů – definice žije v `theme/subjectTheme.ts`. */
export type { SubjectTheme };

interface HeaderProps {
  deck: LectureDeck;
  document: StudyDocument;
  workflowStep: WorkflowStep;
  onWorkflowStepChange: (step: WorkflowStep) => void;
  canProceedToEdit: boolean;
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

export const Header: React.FC<HeaderProps> = ({
  deck,
  document: _doc,
  workflowStep,
  onWorkflowStepChange,
  canProceedToEdit,
  onSubjectThemeChange,
  onOpenStorageModal,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}) => {
  // Výchozí hodnoty se spočítají jen jednou (lazy initializer) – bez setState v efektu
  const [theme, setTheme] = useState<ColorScheme>(
    () => loadSavedColorScheme() || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  );
  // Uložená volba má přednost, jinak se téma odhadne z předmětu prezentace
  const [subjectTheme, setSubjectTheme] = useState<SubjectTheme>(
    () => loadSavedSubjectTheme() || detectSubjectTheme(deck.subject)
  );
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  // Promítnout výchozí témata do <html data-*> při prvním připojení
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
    setIsMenuOpen(false);
    if (onSubjectThemeChange) onSubjectThemeChange(id);
  };

  const currentThemeObj = SUBJECT_THEMES.find((t) => t.id === subjectTheme) || SUBJECT_THEMES[0];

  return (
    <header
      className="sticky top-0 z-40 px-6 py-4"
      style={{
        background: 'var(--header-bg)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
      }}
    >
      <div className="max-w-[1920px] w-full mx-auto grid grid-cols-1 md:grid-cols-3 items-center gap-3">
        {/* Brand (levý sloupec) */}
        <div className="flex items-center gap-3 justify-self-start">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center relative transition-all duration-300"
            style={{
              background: 'linear-gradient(135deg, var(--primary), var(--accent-cyan))',
              boxShadow: 'var(--shadow-primary)',
            }}
          >
            <MonitorPlay className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1
              className="font-bold leading-tight"
              style={{
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-display)',
                fontSize: '1.0625rem',
                letterSpacing: '-0.01em',
              }}
            >
              SPŠE Deck & Notes Studio
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Generátor prezentací a studijních materiálů z JSON od NotebookLM
            </p>
          </div>
        </div>

        {/* Stepper (střední sloupec) */}
        <div className="justify-self-center">
          <WorkflowStepper
            currentStep={workflowStep}
            onStepChange={onWorkflowStepChange}
            canProceedToEdit={canProceedToEdit}
          />
        </div>

        {/* Motiv + Tmavý režim + Avatar (pravý sloupec) */}
        <div className="flex items-center gap-2.5 justify-self-end">
          {/* Přepínač motivu předmětu: OS / Sítě / Kyberbezpečnost */}
          <div className="relative">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full card-hover transition-all text-xs font-semibold"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
              }}
              title="Změnit barevný motiv předmětu (OS / Sítě / Kyberbezpečnost)"
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ background: currentThemeObj.color }}
              />
              <span className="flex items-center gap-1.5">
                {currentThemeObj.icon}
                <span>Motiv: <strong>{currentThemeObj.shortLabel}</strong></span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
            </button>

            {/* Dropdown nabídka motivů */}
            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsMenuOpen(false)}
                />
                <div
                  className="absolute right-0 mt-2 w-64 rounded-2xl p-2 z-50 panel shadow-2xl animate-fade-in-up"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted border-b mb-1" style={{ borderColor: 'var(--border-subtle)' }}>
                    Výběr motivu předmětu
                  </div>
                  <div className="space-y-1">
                    {SUBJECT_THEMES.map((item) => {
                      const isSelected = item.id === subjectTheme;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleSelectSubjectTheme(item.id)}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-medium transition-all"
                          style={{
                            background: isSelected ? 'var(--primary-highlight)' : 'transparent',
                            color: isSelected ? 'var(--primary)' : 'var(--text-primary)',
                          }}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-3 h-3 rounded-full flex-shrink-0"
                              style={{ background: item.color }}
                            />
                            <div className="flex flex-col">
                              <span className="font-semibold flex items-center gap-1.5">
                                {item.icon}
                                {item.label}
                              </span>
                            </div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 ml-2" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 border-r border-[var(--border-subtle)] pr-3 mr-1">
            {onUndo && (
              <button
                onClick={onUndo}
                disabled={!canUndo}
                className="p-1.5 rounded-lg text-xs font-bold btn-secondary disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-all"
                title="Krok zpět (Undo)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            {onRedo && (
              <button
                onClick={onRedo}
                disabled={!canRedo}
                className="p-1.5 rounded-lg text-xs font-bold btn-secondary disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-all"
                title="Krok vpřed (Redo)"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            )}

            {onOpenStorageModal && (
              <button
                onClick={onOpenStorageModal}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[var(--primary-highlight)] text-[var(--primary)] hover:opacity-85 transition-all flex items-center gap-1.5 shadow-sm"
                title="Otevřít správce projektů v prohlížeči (Uložit / Načíst)"
              >
                <Database className="w-3.5 h-3.5" /> Projekty
              </button>
            )}
          </div>

          {/* Přepínač tmavý / světlý režim */}
          <button
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full flex items-center justify-center btn-secondary"
            title="Přepnout tmavý/světlý režim"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
          
          {/* Avatar vyučujícího & menu přihlášení */}
          <div className="relative">
            <button
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95"
              style={{
                background: 'var(--warning-highlight)',
                color: 'var(--warning)',
                border: '2px solid var(--bg-surface)',
                boxShadow: 'var(--shadow-sm)',
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                fontSize: '0.75rem',
              }}
              title={`Přihlášený uživatel: ${deck.author || 'filiphanel-art'} (klikněte pro volby)`}
            >
              FH
            </button>

            {isUserMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsUserMenuOpen(false)} />
                <div className="absolute right-0 mt-2 w-56 rounded-xl shadow-xl z-50 bg-[var(--bg-surface)] border border-[var(--border-default)] p-2">
                  <div className="px-3 py-2 border-b border-[var(--border-subtle)] mb-1">
                    <p className="text-xs font-bold text-[var(--text-primary)]">{deck.author || 'Filip Hanel'}</p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">GitHub: filiphanel-art</p>
                  </div>
                  <button
                    onClick={async () => {
                      localStorage.removeItem('GITHUB_OAUTH_TOKEN');
                      localStorage.removeItem('GITHUB_PAT');
                      localStorage.removeItem('spse_github_pat');
                      await logout();
                      window.location.reload();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-400 hover:bg-[var(--error-highlight)] rounded-lg transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4" /> Odhlásit / Znovu přihlásit
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
