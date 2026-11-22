const workspaceLockQueues = new Map<string, Promise<void>>();

/**
 * Per-workspace FIFO async mutex serializing multi-step IDB read-modify-write
 * and outbox critical sections for the same workspaceId.
 *
 * IMPORTANT:
 * - Never hold this lock across network calls.
 * - Never nest `withWorkspaceStorageLock(id, ...)` for the same `workspaceId`.
 */
export async function withWorkspaceStorageLock<T>(
  workspaceId: string,
  fn: () => Promise<T>
): Promise<T> {
  const key = workspaceId || '__default__';
  const previous = workspaceLockQueues.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  workspaceLockQueues.set(key, current);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (workspaceLockQueues.get(key) === current) {
      workspaceLockQueues.delete(key);
    }
  }
}
