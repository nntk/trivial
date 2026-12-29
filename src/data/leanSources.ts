const leanSourceLoaders = import.meta.glob<string>(
  '../../factory/lean_project/Generated/*.lean',
  {
    query: '?raw',
    import: 'default'
  }
);

const leanSourceCache = new Map<string, string>();

/**
 * Lazily loads verified Lean 4 source code from `factory/lean_project/Generated/<theoremName>.lean`
 * on demand when a learner opens `LeanReceiptModal`, keeping ~212 KB out of the exercise chunks.
 */
export async function loadLeanSource(theoremName: string): Promise<string | null> {
  if (!theoremName || !/^[A-Za-z0-9_-]+$/.test(theoremName)) return null;
  const cached = leanSourceCache.get(theoremName);
  if (cached !== undefined) return cached;

  const key = `../../factory/lean_project/Generated/${theoremName}.lean`;
  const loader = leanSourceLoaders[key];
  if (!loader) return null;

  const raw = await loader();
  const trimmed = raw.replace(/\r\n/g, '\n').trim();
  leanSourceCache.set(theoremName, trimmed);
  return trimmed;
}
