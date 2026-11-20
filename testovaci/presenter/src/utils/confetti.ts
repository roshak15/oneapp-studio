/**
 * Lazy helper pro odpálení konfet bez statického tahání celé knihovny do initial bundlu.
 */
export type ConfettiOptions = Parameters<typeof import('canvas-confetti')>[0];

export async function fireConfetti(options?: ConfettiOptions): Promise<void> {
  try {
    const confetti = (await import('canvas-confetti')).default;
    confetti(options);
  } catch {
    // V testovacím prostředí nebo při chybě importu ignorujeme
  }
}
