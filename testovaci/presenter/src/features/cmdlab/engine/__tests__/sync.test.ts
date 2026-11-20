import { describe, it, expect } from 'vitest';
import { LocalAdapter } from '../../types/sync';
import { StudentPackProgress } from '../../types/content';

describe('sync and offline token handshake', () => {
  const adapter = new LocalAdapter();

  const mockProgress: StudentPackProgress = {
    packId: 'linux-text-tools',
    studentName: 'Jan Novak',
    startedAt: 1726000000000,
    completedAt: 1726000500000,
    totalScore: 950,
    currentTaskIndex: 10,
    tasks: {
      't-01': {
        taskId: 't-01',
        completed: true,
        score: 100,
        stars: 3,
        hintsUsed: 0,
        attempts: 1,
        lastResult: null,
      },
      't-02': {
        taskId: 't-02',
        completed: true,
        score: 75,
        stars: 2,
        hintsUsed: 1,
        attempts: 2,
        lastResult: null,
      }
    }
  };

  it('encodes and decodes offline teacher handshake token correctly', () => {
    const handshakeToken = adapter.generateOfflineHandshake(mockProgress);
    expect(typeof handshakeToken).toBe('string');
    expect(handshakeToken.length).toBeGreaterThan(10);

    const restored = adapter.parseOfflineHandshake(handshakeToken);
    expect(restored).not.toBeNull();
    expect(restored?.packId).toBe('linux-text-tools');
    expect(restored?.studentName).toBe('Jan Novak');
    expect(restored?.totalScore).toBe(950);
    expect(restored?.tasks['t-01'].completed).toBe(true);
    expect(restored?.tasks['t-01'].score).toBe(100);
    expect(restored?.tasks['t-01'].attempts).toBe(1);
    expect(restored?.tasks['t-02'].hintsUsed).toBe(1);
  });
});
