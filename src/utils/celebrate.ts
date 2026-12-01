import confetti from 'canvas-confetti';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Emerald + gold arcane spark burst from the Synthesis Chamber area. */
export function burstDiscovery(): void {
  if (prefersReducedMotion()) return;
  try {
    confetti({
      particleCount: 42,
      spread: 68,
      startVelocity: 32,
      gravity: 0.9,
      scalar: 0.85,
      origin: { x: 0.5, y: 0.28 },
      colors: ['#34d399', '#fbbf24', '#38bdf8', '#fde68a'],
      disableForReducedMotion: true
    });
  } catch {
    // ignore in headless environments without canvas support
  }
}

/** Dual-cannon celebratory fanfare on Chapter Clear. */
export function burstChapterClear(): void {
  if (prefersReducedMotion()) return;
  try {
    confetti({
      particleCount: 55,
      angle: 60,
      spread: 58,
      origin: { x: 0.08, y: 0.62 },
      colors: ['#fbbf24', '#34d399', '#f59e0b', '#a7f3d0'],
      disableForReducedMotion: true
    });
    confetti({
      particleCount: 55,
      angle: 120,
      spread: 58,
      origin: { x: 0.92, y: 0.62 },
      colors: ['#fbbf24', '#34d399', '#38bdf8', '#fde68a'],
      disableForReducedMotion: true
    });
  } catch {
    // ignore
  }
}

/** Grand fuchsia + gold + emerald Q.E.D. fireworks on Proof Boss victory. */
export function burstBossVictory(): void {
  if (prefersReducedMotion()) return;
  try {
    confetti({
      particleCount: 80,
      spread: 85,
      startVelocity: 40,
      origin: { x: 0.5, y: 0.45 },
      colors: ['#e879f9', '#fbbf24', '#34d399', '#f472b6', '#38bdf8'],
      disableForReducedMotion: true
    });
    window.setTimeout(() => {
      try {
        confetti({
          particleCount: 45,
          spread: 110,
          startVelocity: 28,
          origin: { x: 0.5, y: 0.32 },
          colors: ['#fbbf24', '#34d399', '#ffffff'],
          disableForReducedMotion: true
        });
      } catch {
        // ignore
      }
    }, 180);
  } catch {
    // ignore
  }
}

/** Compact golden sparkle for mastery level-ups & combo milestones. */
export function burstMasteryUp(): void {
  if (prefersReducedMotion()) return;
  try {
    confetti({
      particleCount: 28,
      spread: 55,
      startVelocity: 26,
      scalar: 0.8,
      origin: { x: 0.5, y: 0.55 },
      colors: ['#fbbf24', '#fde68a', '#34d399'],
      disableForReducedMotion: true
    });
  } catch {
    // ignore
  }
}
