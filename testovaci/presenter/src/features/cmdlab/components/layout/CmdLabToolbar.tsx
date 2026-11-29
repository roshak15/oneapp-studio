import React from 'react';
import {
  Terminal,
  Flame,
  Trophy,
  WifiOff,
  RefreshCw,
  BookOpen,
  GraduationCap,
  LayoutGrid,
  ArrowLeft,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

interface CmdLabToolbarProps {
  onClose?: () => void;
}

export const CmdLabToolbar: React.FC<CmdLabToolbarProps> = ({ onClose }) => {
  const {
    currentPack,
    currentTaskIndex,
    totalScore,
    streak,
    isOnline,
    showResumedToast,
    activeView,
    setActiveView,
    lang,
    setLang,
  } = useGameStore();

  const totalTasks = currentPack?.tasks.length || 0;

  return (
    <div className="w-full bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-4 py-2.5 transition-colors">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Brand and Pack Info */}
        <div className="flex items-center gap-2.5">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Zpět do Studia materiálů"
              className="btn-secondary px-3 py-2 min-h-[40px] flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden md:inline">Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveView('packs')}
            className="flex items-center gap-2 cursor-pointer group text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-[var(--primary-highlight)] border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] transition-colors duration-150 ease-out">
              <Terminal className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-[var(--text-primary)] text-base tracking-tight font-mono">
                  CmdLab
                </span>
                <span className="text-xs uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-default)]">
                  Forge
                </span>
              </div>
              <span className="text-xs text-[var(--text-secondary)] truncate max-w-[150px] md:max-w-xs">
                {currentPack ? currentPack.title : 'Výběr témat'}
              </span>
            </div>
          </button>
        </div>

        {/* Task Counter & Streak */}
        {currentPack && activeView === 'game' && (
          <div className="flex items-center gap-2 md:gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] font-mono tabular-nums">
              <BookOpen className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>Úloha {currentTaskIndex + 1}/{totalTasks}</span>
            </div>

            {streak > 0 && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--warning-highlight)] border border-[var(--warning)]/35 text-[var(--warning)] text-xs font-bold font-mono tabular-nums transition-colors duration-150 ease-out">
                <Flame className="w-4 h-4" />
                <span>{streak}x</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-default)] text-[var(--text-primary)] text-xs font-bold font-mono tabular-nums">
              <Trophy className="w-3.5 h-3.5 text-[var(--warning)]" />
              <span>{totalScore} b</span>
            </div>
          </div>
        )}

        {/* Action icons */}
        <div className="flex items-center gap-2">
          {!isOnline && (
            <span
              title="Aplikace běží v offline režimu"
              className="flex items-center gap-1 text-xs font-mono px-2 py-1 rounded-lg bg-[var(--warning-highlight)] text-[var(--warning)] border border-[var(--warning)]/35"
            >
              <WifiOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Offline</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => setActiveView(activeView === 'packs' ? 'game' : 'packs')}
            title="Výběr sady úloh"
            className={`px-2.5 py-2 rounded-lg border transition-colors duration-150 ease-out min-h-[40px] flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
              activeView === 'packs'
                ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-text-on)]'
                : 'bg-[var(--bg-surface-2)] border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden sm:inline">Témata</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView(activeView === 'teacher' ? 'game' : 'teacher')}
            title="Učitelský režim / Promítnutí QR"
            className={`p-2 rounded-lg border transition-colors duration-150 ease-out min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer ${
              activeView === 'teacher'
                ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-text-on)]'
                : 'bg-[var(--bg-surface-2)] border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <GraduationCap className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'cs' ? 'en' : 'cs')}
            className="px-2.5 py-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-xs font-mono font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors duration-150 ease-out min-h-[40px] flex items-center justify-center cursor-pointer"
          >
            {lang.toUpperCase()}
          </button>
        </div>
      </div>

      {showResumedToast && (
        <div className="max-w-md mx-auto mt-2 px-3 py-1.5 rounded-lg bg-[var(--primary-highlight)] border border-[var(--primary)]/30 text-[var(--text-primary)] text-xs flex items-center justify-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
          <span>Pokračujete v rozpracované úloze z minulé relace.</span>
        </div>
      )}
    </div>
  );
};
