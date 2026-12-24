import confetti from 'canvas-confetti';

const COZY_COLORS = ['#d66e63', '#5f8d6e', '#c98e32', '#f7e3da', '#e6f0e9'];

/**
 * Triggers a gentle, cozy confetti burst on milestone unlocks and streaks.
 * Respects iOS Reduce Motion automatically.
 */
export function fireCozyConfetti(): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  try {
    void confetti({
      particleCount: 44,
      spread: 62,
      startVelocity: 28,
      gravity: 0.9,
      scalar: 0.85,
      origin: { y: 0.62 },
      colors: COZY_COLORS,
      disableForReducedMotion: true,
    });
  } catch {
    // Celebration is strictly decorative
  }
}
