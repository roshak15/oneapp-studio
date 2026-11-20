import { StudentPackProgress, StudentTaskProgress } from './content';

export interface SyncAdapter {
  getProgress(packId: string): Promise<StudentPackProgress | null>;
  saveProgress(progress: StudentPackProgress): Promise<void>;
  getAllProgress(): Promise<Record<string, StudentPackProgress>>;
  clearProgress(packId?: string): Promise<void>;
  generateOfflineHandshake(progress: StudentPackProgress): string;
  parseOfflineHandshake(payload: string): StudentPackProgress | null;
}

export class LocalAdapter implements SyncAdapter {
  private prefix = 'cmdlab_progress_';

  async getProgress(packId: string): Promise<StudentPackProgress | null> {
    try {
      const raw = localStorage.getItem(`${this.prefix}${packId}`);
      if (!raw) return null;
      return JSON.parse(raw) as StudentPackProgress;
    } catch (e) {
      console.warn('Failed to load local progress:', e);
      return null;
    }
  }

  async saveProgress(progress: StudentPackProgress): Promise<void> {
    try {
      localStorage.setItem(`${this.prefix}${progress.packId}`, JSON.stringify(progress));
    } catch (e) {
      console.warn('Failed to save local progress:', e);
    }
  }

  async getAllProgress(): Promise<Record<string, StudentPackProgress>> {
    const results: Record<string, StudentPackProgress> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(this.prefix)) {
          const packId = key.replace(this.prefix, '');
          const val = localStorage.getItem(key);
          if (val) {
            results[packId] = JSON.parse(val);
          }
        }
      }
    } catch (e) {
      console.warn('Failed to load all progress:', e);
    }
    return results;
  }

  async clearProgress(packId?: string): Promise<void> {
    try {
      if (packId) {
        localStorage.removeItem(`${this.prefix}${packId}`);
      } else {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(this.prefix)) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
      }
    } catch (e) {
      console.warn('Failed to clear progress:', e);
    }
  }

  /**
   * Compact base64 representation of student result for offline QR handoff to teacher
   */
  generateOfflineHandshake(progress: StudentPackProgress): string {
    const compact = {
      p: progress.packId,
      s: progress.studentName || 'Student',
      sc: progress.totalScore,
      t: progress.completedAt || Date.now(),
      k: Object.entries(progress.tasks).map(([id, t]) => ({
        id,
        c: t.completed ? 1 : 0,
        s: t.score,
        a: t.attempts,
        h: t.hintsUsed,
      })),
    };
    return btoa(unescape(encodeURIComponent(JSON.stringify(compact))));
  }

  parseOfflineHandshake(payload: string): StudentPackProgress | null {
    try {
      const decoded = JSON.parse(decodeURIComponent(escape(atob(payload))));
      if (!decoded.p || !decoded.k) return null;
      const tasks: Record<string, StudentTaskProgress> = {};
      for (const item of decoded.k) {
        tasks[item.id] = {
          taskId: item.id,
          completed: item.c === 1,
          score: item.s,
          stars: item.s >= 90 ? 3 : item.s >= 60 ? 2 : item.s > 0 ? 1 : 0,
          hintsUsed: item.h,
          attempts: item.a,
          lastResult: null,
          completedAt: decoded.t,
        };
      }
      return {
        packId: decoded.p,
        studentName: decoded.s,
        startedAt: decoded.t,
        completedAt: decoded.t,
        totalScore: decoded.sc,
        currentTaskIndex: 0,
        tasks,
      };
    } catch (e) {
      console.warn('Failed to parse offline handshake code:', e);
      return null;
    }
  }
}

export class RemoteAdapter implements SyncAdapter {
  constructor(private endpointUrl?: string, private roomCode?: string) {}

  async getProgress(packId: string): Promise<StudentPackProgress | null> {
    // Falls back to local adapter if remote is not configured
    return new LocalAdapter().getProgress(packId);
  }

  async saveProgress(progress: StudentPackProgress): Promise<void> {
    await new LocalAdapter().saveProgress(progress);
    if (this.endpointUrl && this.roomCode) {
      try {
        await fetch(`${this.endpointUrl}/api/rooms/${this.roomCode}/progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(progress),
        });
      } catch (e) {
        console.warn('Remote progress sync failed, saved locally:', e);
      }
    }
  }

  async getAllProgress(): Promise<Record<string, StudentPackProgress>> {
    return new LocalAdapter().getAllProgress();
  }

  async clearProgress(packId?: string): Promise<void> {
    return new LocalAdapter().clearProgress(packId);
  }

  generateOfflineHandshake(progress: StudentPackProgress): string {
    return new LocalAdapter().generateOfflineHandshake(progress);
  }

  parseOfflineHandshake(payload: string): StudentPackProgress | null {
    return new LocalAdapter().parseOfflineHandshake(payload);
  }
}
