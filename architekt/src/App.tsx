import React, { useEffect } from 'react';
import { useGameStore } from './store/gameStore';
import { Header } from './components/layout/Header';
import { BottomActionBar } from './components/layout/BottomActionBar';
import { CommandBuilderView } from './components/builder/CommandBuilderView';
import { LogForgeView } from './components/logforge/LogForgeView';
import { PackSelector } from './components/common/PackSelector';
import { OnboardingModal } from './components/common/OnboardingModal';
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { ScoreCard } from './components/common/ScoreCard';

export const App: React.FC = () => {
  const {
    currentPack,
    currentTaskIndex,
    activeView,
    loadPack,
    isLoadingPack,
    packError,
  } = useGameStore();

  const currentTask = currentPack?.tasks[currentTaskIndex];
  const isLogForgeMode = currentTask?.mode === 'logforge';

  // Load pack from URL query param ?pack=xxx or default to linux-text-tools
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const packParam = params.get('pack');
    if (packParam) {
      loadPack(packParam);
    } else if (!currentPack) {
      loadPack('linux-text-tools');
    }
  }, [loadPack]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
      <Header />

      <main className="flex-1 flex flex-col">
        {isLoadingPack && (
          <div className="flex-1 flex items-center justify-center p-8 text-slate-400">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
              <p className="font-mono text-sm">Načítání výukového balíku...</p>
            </div>
          </div>
        )}

        {packError && (
          <div className="max-w-md mx-auto my-12 p-6 rounded-2xl bg-rose-950/40 border-2 border-rose-500/60 text-center">
            <h2 className="text-lg font-bold text-rose-300">Chyba při načítání</h2>
            <p className="text-sm text-slate-300 mt-2">{packError}</p>
            <button
              onClick={() => loadPack('linux-text-tools')}
              className="mt-4 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold"
            >
              Zkusit znovu
            </button>
          </div>
        )}

        {!isLoadingPack && !packError && (
          <>
            {activeView === 'packs' && <PackSelector />}
            {activeView === 'game' && (isLogForgeMode ? <LogForgeView /> : <CommandBuilderView />)}
            {activeView === 'teacher' && <TeacherDashboard />}
            {activeView === 'scorecard' && <ScoreCard />}
          </>
        )}
      </main>

      {activeView === 'game' && !isLoadingPack && !packError && <BottomActionBar />}
      <OnboardingModal />
    </div>
  );
};

export default App;
