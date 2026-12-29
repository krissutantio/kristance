import confetti from 'canvas-confetti';

const FALLBACK_COLORS = ['#d66e63', '#5f8d6e', '#c98e32', '#f7e3da', '#e6f0e9'];

function getThemeConfettiColors(): string[] {
  if (typeof document === 'undefined' || !window.getComputedStyle) return FALLBACK_COLORS;
  const style = window.getComputedStyle(document.documentElement);
  const vars = ['--rose', '--sage', '--amber', '--rose-soft', '--sage-soft'];
  const resolved = vars
    .map((name) => style.getPropertyValue(name).trim())
    .filter((val) => val.length > 0 && !val.startsWith('rgba('));
  return resolved.length >= 3 ? resolved : FALLBACK_COLORS;
}

/**
 * Triggers a gentle, cozy theme-matched confetti burst on milestone unlocks and streaks.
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
      colors: getThemeConfettiColors(),
      disableForReducedMotion: true,
    });
  } catch {
    // Celebration is strictly decorative
  }
}
