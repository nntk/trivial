type ConfettiFn = typeof import('canvas-confetti');
type ConfettiRunner = (opts?: Parameters<ConfettiFn>[0]) => unknown;

let cachedConfetti: ConfettiRunner | null = null;
let confettiPromise: Promise<ConfettiRunner | null> | null = null;
let bossSecondBurstTimer: number | null = null;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function loadConfetti(): Promise<ConfettiRunner | null> {
  if (cachedConfetti) return Promise.resolve(cachedConfetti);
  if (confettiPromise) return confettiPromise;
  confettiPromise = import('canvas-confetti')
    .then((mod) => {
      const fn = (mod.default ?? mod) as ConfettiFn;
      // Avoid `blob:` Worker creation so strict CSP `worker-src 'self'` is never violated.
      const runner: ConfettiRunner =
        typeof fn.create === 'function'
          ? fn.create(undefined, { resize: true, useWorker: false })
          : fn;
      cachedConfetti = runner;
      return runner;
    })
    .catch(() => null);
  return confettiPromise;
}

function fire(opts: Parameters<ConfettiFn>[0]): void {
  if (prefersReducedMotion()) return;
  void loadConfetti().then((confetti) => {
    if (!confetti) return;
    try {
      confetti(opts);
    } catch {
      // ignore in headless environments without canvas support
    }
  });
}

/** Emerald + gold arcane spark burst from the Synthesis Chamber area. */
export function burstDiscovery(): void {
  fire({
    particleCount: 42,
    spread: 68,
    startVelocity: 32,
    gravity: 0.9,
    scalar: 0.85,
    origin: { x: 0.5, y: 0.28 },
    colors: ['#34d399', '#fbbf24', '#38bdf8', '#fde68a'],
    disableForReducedMotion: true
  });
}

/** Dual-cannon celebratory fanfare on Chapter Clear. */
export function burstChapterClear(): void {
  fire({
    particleCount: 55,
    angle: 60,
    spread: 58,
    origin: { x: 0.08, y: 0.62 },
    colors: ['#fbbf24', '#34d399', '#f59e0b', '#a7f3d0'],
    disableForReducedMotion: true
  });
  fire({
    particleCount: 55,
    angle: 120,
    spread: 58,
    origin: { x: 0.92, y: 0.62 },
    colors: ['#fbbf24', '#34d399', '#38bdf8', '#fde68a'],
    disableForReducedMotion: true
  });
}

/** Grand fuchsia + gold + emerald Q.E.D. fireworks on Proof Boss victory. */
export function burstBossVictory(): void {
  if (prefersReducedMotion()) return;
  fire({
    particleCount: 80,
    spread: 85,
    startVelocity: 40,
    origin: { x: 0.5, y: 0.45 },
    colors: ['#e879f9', '#fbbf24', '#34d399', '#f472b6', '#38bdf8'],
    disableForReducedMotion: true
  });
  if (bossSecondBurstTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(bossSecondBurstTimer);
  }
  if (typeof window !== 'undefined') {
    bossSecondBurstTimer = window.setTimeout(() => {
      bossSecondBurstTimer = null;
      fire({
        particleCount: 45,
        spread: 110,
        startVelocity: 28,
        origin: { x: 0.5, y: 0.32 },
        colors: ['#fbbf24', '#34d399', '#ffffff'],
        disableForReducedMotion: true
      });
    }, 180);
  }
}

/** Compact golden sparkle for mastery level-ups & combo milestones. */
export function burstMasteryUp(): void {
  fire({
    particleCount: 28,
    spread: 55,
    startVelocity: 26,
    scalar: 0.8,
    origin: { x: 0.5, y: 0.55 },
    colors: ['#fbbf24', '#fde68a', '#34d399'],
    disableForReducedMotion: true
  });
}
