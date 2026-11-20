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
    <div className="w-full bg-slate-950/90 border-b border-slate-800/80 px-4 py-2.5 transition-all">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Brand and Pack Info */}
        <div className="flex items-center gap-2.5">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Zpět do Studia materiálů"
              className="p-2 rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors min-h-[40px] flex items-center gap-1.5 text-xs font-medium cursor-pointer"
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
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
              <Terminal className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-white text-base tracking-tight font-mono">
                  CmdLab
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 border border-sky-500/30">
                  Forge
                </span>
              </div>
              <span className="text-[11px] text-slate-400 truncate max-w-[150px] md:max-w-xs">
                {currentPack ? currentPack.title : 'Výběr témat'}
              </span>
            </div>
          </button>
        </div>

        {/* Task Counter & Streak */}
        {currentPack && activeView === 'game' && (
          <div className="flex items-center gap-2 md:gap-4">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 font-mono">
              <BookOpen className="w-3.5 h-3.5 text-sky-400" />
              <span>Úloha {currentTaskIndex + 1}/{totalTasks}</span>
            </div>

            {streak > 0 && (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-orange-950/60 border border-orange-500/40 text-orange-400 text-xs font-bold font-mono">
                <Flame className="w-4 h-4 animate-bounce" />
                <span>{streak}x</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-300 text-xs font-bold font-mono">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>{totalScore} b</span>
            </div>
          </div>
        )}

        {/* Action icons */}
        <div className="flex items-center gap-2">
          {!isOnline && (
            <span
              title="Aplikace běží v offline režimu"
              className="flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40"
            >
              <WifiOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Offline</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => setActiveView(activeView === 'packs' ? 'game' : 'packs')}
            title="Výběr sady úloh"
            className={`px-2.5 py-2 rounded-xl border transition-colors min-h-[40px] flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
              activeView === 'packs'
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden sm:inline">Témata</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView(activeView === 'teacher' ? 'game' : 'teacher')}
            title="Učitelský režim / Promítnutí QR"
            className={`p-2 rounded-xl border transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer ${
              activeView === 'teacher'
                ? 'bg-purple-600 border-purple-400 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <GraduationCap className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'cs' ? 'en' : 'cs')}
            className="px-2.5 py-1 rounded-xl border border-slate-800 bg-slate-900 text-xs font-mono font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors min-h-[40px] flex items-center justify-center cursor-pointer"
          >
            {lang.toUpperCase()}
          </button>
        </div>
      </div>

      {showResumedToast && (
        <div className="max-w-md mx-auto mt-2 px-3 py-1.5 rounded-xl bg-sky-950/80 border border-sky-500/50 text-sky-200 text-xs flex items-center justify-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Pokračujete v rozpracované úloze z minulé relace.</span>
        </div>
      )}
    </div>
  );
};
