// Procedural Web Audio API sound effects + subtle mobile haptics for Trivial
// Enabled by default; respects mute toggle persisted in localStorage.
import { triggerHaptic } from './pwa';

const MUTE_KEY = 'trivial_sfx_muted';

let audioCtx: AudioContext | null = null;
let mutedState: boolean = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

export function isSfxMuted(): boolean {
  return mutedState;
}

export function setSfxMuted(muted: boolean): void {
  mutedState = muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  if (mutedState) return null;
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  peakGain = 0.08,
  endFreq?: number
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Crisp tactile click when placing a card into Slot A or Slot B. */
export function playSlotClick(slot: 'A' | 'B' = 'A'): void {
  triggerHaptic('tap');
  const ctx = getAudioContext();
  if (!ctx) return;
  const base = slot === 'A' ? 420 : 540;
  playTone(ctx, base, 0, 0.065, 'triangle', 0.075, base * 1.18);
  playTone(ctx, base * 2, 0.005, 0.04, 'sine', 0.03);
}

/** Warm rising pentatonic chime for discovering a new theorem. */
export function playDiscovery(): void {
  triggerHaptic('success');
  const ctx = getAudioContext();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((n, idx) => {
    playTone(ctx, n, idx * 0.065, 0.34, 'triangle', 0.085);
    playTone(ctx, n * 2, idx * 0.065 + 0.01, 0.22, 'sine', 0.028);
  });
}

/** Triumphant crystalline chord sweep for chapter clear or boss victory. */
export function playChapterClear(): void {
  triggerHaptic('victory');
  const ctx = getAudioContext();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]; // Cmaj9 + G6
  notes.forEach((n, idx) => {
    playTone(ctx, n, idx * 0.055, 0.55, 'triangle', 0.08);
    playTone(ctx, n * 1.5, idx * 0.055 + 0.02, 0.35, 'sine', 0.025);
  });
}

export function playBossVictory(): void {
  playChapterClear();
}

/** Arcane unlock chime for Boss Arena phase transitions or hint activation. */
export function playPhaseAdvance(): void {
  triggerHaptic('tap');
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 440, 0, 0.16, 'triangle', 0.075, 554.37);
  playTone(ctx, 659.25, 0.08, 0.26, 'sine', 0.08);
}

/** Soft low pitch-drop for near-miss counterexamples or non-reactions. */
export function playFizzle(): void {
  triggerHaptic('fizzle');
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 210, 0, 0.16, 'sawtooth', 0.045, 118);
  playTone(ctx, 165, 0.04, 0.18, 'triangle', 0.05, 92);
}

/** Crisp combo-scaled ding for exercises, or muted double-thud on incorrect. */
export function playExerciseResult(correct: boolean, comboStreak: number = 0): void {
  triggerHaptic(correct ? 'success' : 'fizzle');
  const ctx = getAudioContext();
  if (!ctx) return;
  if (correct) {
    const semitoneBoost = Math.min(comboStreak, 8);
    const mult = Math.pow(2, semitoneBoost / 12);
    const root = 587.33 * mult; // D5 ascending with combo
    playTone(ctx, root, 0, 0.16, 'triangle', 0.08);
    playTone(ctx, root * 1.25, 0.055, 0.24, 'sine', 0.075);
  } else {
    playTone(ctx, 195, 0, 0.11, 'triangle', 0.06, 155);
    playTone(ctx, 150, 0.09, 0.14, 'triangle', 0.055, 115);
  }
}
