/**
 * Záměrně deaktivováno (klidný technický design bez konfetových efektů);
 * exportovaná signatura zůstává zachována kvůli kompatibilitě volajících.
 */
export type ConfettiOptions = Parameters<typeof import('canvas-confetti')>[0];

export async function fireConfetti(options?: ConfettiOptions): Promise<void> {
  void options;
}
