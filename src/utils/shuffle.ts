/** Deterministic FNV-1a 32-bit string hash for stable shuffling across renders. */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically shuffles a copy of `items` using an FNV-1a seed + LCG Fisher-Yates pass.
 * Preserves input order immutably and guarantees identical output for the same seed.
 */
export function deterministicShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  if (out.length <= 1) return out;
  let state = hashString(seed) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 0x100000000) * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
