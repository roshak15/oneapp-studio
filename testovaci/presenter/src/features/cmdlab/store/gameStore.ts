import { create } from 'zustand';
import {
  ContentPack,
  Block,
  StudentPackProgress,
  StudentTaskProgress,
} from '../types/content';
import { SupportedLang } from '../types/i18n';
import { validateCommand, ValidationResult } from '../engine/validator';
import { LocalAdapter } from '../types/sync';

const syncAdapter = new LocalAdapter();

export interface GameState {
  currentPack: ContentPack | null;
  currentTaskIndex: number;
  assembledBlocks: Block[];
  availableBlocks: Block[];
  hintsRevealed: number;
  taskScore: number;
  totalScore: number;
  streak: number;
  attempts: number;
  validationResult: ValidationResult | null;
  simulatedOutput: string[] | null;
  isSafetyModalOpen: boolean;
  safetyQuizError: string | null;
  isTaskCompleted: boolean;
  lang: SupportedLang;
  studentName: string;
  activeView: 'game' | 'packs' | 'teacher' | 'scorecard';
  isLoadingPack: boolean;
  packError: string | null;
  isOnline: boolean;
  showResumedToast: boolean;
  isDragging: boolean;
  
  // Actions
  setLang: (lang: SupportedLang) => void;
  setStudentName: (name: string) => void;
  setActiveView: (view: 'game' | 'packs' | 'teacher' | 'scorecard') => void;
  loadPack: (packId: string) => Promise<void>;
  loadCustomPack: (pack: ContentPack) => void;
  selectTask: (index: number) => void;
  addBlockToTerminal: (block: Block) => void;
  removeBlockFromTerminal: (blockId: string) => void;
  reorderTerminal: (newBlocks: Block[]) => void;
  resetLine: () => void;
  revealHint: () => void;
  verify: () => boolean;
  nextTask: () => void;
  answerSafetyQuiz: (selectedIndex: number) => void;
  clearSafetyQuizError: () => void;
  closeSafetyModal: () => void;
  setDragging: (dragging: boolean) => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  currentPack: null,
  currentTaskIndex: 0,
  assembledBlocks: [],
  availableBlocks: [],
  hintsRevealed: 0,
  taskScore: 100,
  totalScore: 0,
  streak: 0,
  attempts: 0,
  validationResult: null,
  simulatedOutput: null,
  isSafetyModalOpen: false,
  safetyQuizError: null,
  isTaskCompleted: false,
  lang: 'cs',
  studentName: 'Student',
  activeView: 'game',
  isLoadingPack: false,
  packError: null,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  showResumedToast: false,
  isDragging: false,

  setLang: (lang) => set({ lang }),
  setStudentName: (studentName) => set({ studentName }),
  setActiveView: (activeView) => set({ activeView }),
  setDragging: (isDragging) => set({ isDragging }),

  loadPack: async (packId: string) => {
    set({ isLoadingPack: true, packError: null, safetyQuizError: null });
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}content/${packId}.json`);
      if (!response.ok) {
        throw new Error(`Failed to load pack: ${response.statusText}`);
      }
      const pack: ContentPack = await response.json();
      
      // Check saved progress
      const saved = await syncAdapter.getProgress(packId);
      const startTaskIdx = saved?.currentTaskIndex && saved.currentTaskIndex < pack.tasks.length
        ? saved.currentTaskIndex
        : 0;

      const firstTask = pack.tasks[startTaskIdx] || pack.tasks[0];
      const initialBlocks = firstTask ? [...firstTask.blocks].sort(() => Math.random() - 0.5) : [];

      set({
        currentPack: pack,
        currentTaskIndex: startTaskIdx,
        availableBlocks: initialBlocks,
        assembledBlocks: [],
        hintsRevealed: 0,
        taskScore: 100,
        totalScore: saved?.totalScore || 0,
        attempts: 0,
        validationResult: null,
        simulatedOutput: null,
        isTaskCompleted: false,
        isLoadingPack: false,
        showResumedToast: !!saved && startTaskIdx > 0,
      });

      if (saved && startTaskIdx > 0) {
        setTimeout(() => set({ showResumedToast: false }), 4000);
      }
    } catch (e: unknown) {
      console.error('Error loading pack:', e);
      const message = e instanceof Error ? e.message : 'Nepodařilo se načíst balík úloh.';
      set({ isLoadingPack: false, packError: message || 'Nepodařilo se načíst balík úloh.' });
    }
  },

  loadCustomPack: (pack: ContentPack) => {
    const firstTask = pack.tasks[0];
    const initialBlocks = firstTask ? [...firstTask.blocks].sort(() => Math.random() - 0.5) : [];
    set({
      currentPack: pack,
      currentTaskIndex: 0,
      availableBlocks: initialBlocks,
      assembledBlocks: [],
      hintsRevealed: 0,
      taskScore: 100,
      totalScore: 0,
      attempts: 0,
      validationResult: null,
      simulatedOutput: null,
      isTaskCompleted: false,
      isSafetyModalOpen: false,
      safetyQuizError: null,
      activeView: 'game',
    });
  },

  selectTask: (index: number) => {
    const { currentPack } = get();
    if (!currentPack || !currentPack.tasks[index]) return;
    const task = currentPack.tasks[index];
    set({
      currentTaskIndex: index,
      availableBlocks: [...task.blocks].sort(() => Math.random() - 0.5),
      assembledBlocks: [],
      hintsRevealed: 0,
      taskScore: 100,
      attempts: 0,
      validationResult: null,
      simulatedOutput: null,
      isTaskCompleted: false,
      isSafetyModalOpen: false,
      safetyQuizError: null,
    });
  },

  addBlockToTerminal: (block: Block) => {
    const { availableBlocks, assembledBlocks } = get();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate(10); } catch { /* Vibrace není dostupná */ }
    }
    set({
      availableBlocks: availableBlocks.filter((b) => b.id !== block.id),
      assembledBlocks: [...assembledBlocks, block],
      validationResult: null,
    });
  },

  removeBlockFromTerminal: (blockId: string) => {
    const { availableBlocks, assembledBlocks } = get();
    const removed = assembledBlocks.find((b) => b.id === blockId);
    if (!removed) return;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate(10); } catch { /* Vibrace není dostupná */ }
    }
    set({
      assembledBlocks: assembledBlocks.filter((b) => b.id !== blockId),
      availableBlocks: [...availableBlocks, removed],
      validationResult: null,
    });
  },

  reorderTerminal: (newBlocks: Block[]) => {
    set({ assembledBlocks: newBlocks, validationResult: null });
  },

  resetLine: () => {
    const { currentPack, currentTaskIndex } = get();
    if (!currentPack) return;
    const task = currentPack.tasks[currentTaskIndex];
    set({
      availableBlocks: [...task.blocks].sort(() => Math.random() - 0.5),
      assembledBlocks: [],
      validationResult: null,
    });
  },

  revealHint: () => {
    const { hintsRevealed, taskScore } = get();
    if (hintsRevealed >= 4) return;
    set({
      hintsRevealed: hintsRevealed + 1,
      taskScore: Math.max(10, taskScore - 15),
    });
  },

  verify: () => {
    const {
      currentPack,
      currentTaskIndex,
      assembledBlocks,
      attempts,
      taskScore,
      totalScore,
      streak,
      studentName,
    } = get();
    if (!currentPack) return false;
    const task = currentPack.tasks[currentTaskIndex];

    // Check safety gate
    if (task.safety === 'destructive') {
      const res = validateCommand(assembledBlocks, task);
      if (res.valid) {
        set({ isSafetyModalOpen: true, safetyQuizError: null });
        return true;
      }
    }

    const res = validateCommand(assembledBlocks, task);
    const newAttempts = attempts + 1;

    if (res.valid) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate([15, 50, 15]); } catch { /* Vibrace není dostupná */ }
      }

      // Generate simulated fake output
      let outputLines: string[] = ['[Příkaz úspěšně vykonán s návratovým kódem 0]'];
      if (task.dataset && currentPack.datasets[task.dataset]) {
        outputLines = currentPack.datasets[task.dataset].lines.slice(0, 5);
      }
      if (task.expectedOutput) {
        outputLines = task.expectedOutput;
      }

      const earnedScore = Math.max(20, taskScore - (newAttempts - 1) * 10);
      const newTotal = totalScore + earnedScore;
      const newStreak = streak + 1;

      // Persist progress
      const taskProgress: StudentTaskProgress = {
        taskId: task.id,
        completed: true,
        score: earnedScore,
        stars: earnedScore >= 90 ? 3 : earnedScore >= 60 ? 2 : 1,
        hintsUsed: get().hintsRevealed,
        attempts: newAttempts,
        lastResult: {
          success: true,
          command: assembledBlocks.map((b) => b.text).join(' '),
          output: outputLines,
          timestamp: Date.now(),
        },
        completedAt: Date.now(),
      };

      syncAdapter.getProgress(currentPack.packId).then((existing) => {
        const updated: StudentPackProgress = {
          packId: currentPack.packId,
          studentName: studentName || 'Student',
          startedAt: existing?.startedAt || Date.now(),
          completedAt: currentTaskIndex === currentPack.tasks.length - 1 ? Date.now() : undefined,
          totalScore: newTotal,
          currentTaskIndex: Math.min(currentTaskIndex + 1, currentPack.tasks.length - 1),
          tasks: {
            ...(existing?.tasks || {}),
            [task.id]: taskProgress,
          },
        };
        syncAdapter.saveProgress(updated);
      });

      set({
        validationResult: res,
        simulatedOutput: outputLines,
        isTaskCompleted: true,
        attempts: newAttempts,
        totalScore: newTotal,
        streak: newStreak,
      });
      return true;
    } else {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate(50); } catch { /* Vibrace není dostupná */ }
      }
      set({
        validationResult: res,
        attempts: newAttempts,
        taskScore: Math.max(10, taskScore - 10),
        streak: 0,
      });
      return false;
    }
  },

  nextTask: () => {
    const { currentPack, currentTaskIndex } = get();
    if (!currentPack) return;
    if (currentTaskIndex < currentPack.tasks.length - 1) {
      get().selectTask(currentTaskIndex + 1);
    } else {
      set({ activeView: 'scorecard' });
    }
  },

  answerSafetyQuiz: (selectedIndex: number) => {
    const { currentPack, currentTaskIndex } = get();
    if (!currentPack) return;
    const task = currentPack.tasks[currentTaskIndex];
    const correctIdx = task.safetyQuiz?.correctIndex ?? 0;

    if (selectedIndex === correctIdx) {
      set({ isSafetyModalOpen: false, safetyQuizError: null });
      // Execute the verified destructive command
      const output = ['[PŘÍKAZ VYKONÁN]: Souborový systém upraven dle zadání.'];
      set({
        validationResult: { valid: true },
        simulatedOutput: output,
        isTaskCompleted: true,
      });
    } else {
      set({
        safetyQuizError: 'Nesprávná odpověď! Prostudujte si účinek destruktivního příkazu.',
      });
    }
  },

  clearSafetyQuizError: () => set({ safetyQuizError: null }),

  closeSafetyModal: () => set({ isSafetyModalOpen: false, safetyQuizError: null }),
}));
