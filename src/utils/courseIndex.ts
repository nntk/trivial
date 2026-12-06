import type {
  CourseData,
  MathCard,
  NearMissCounterexample,
  PracticeExercise,
  SynthesisRecipe
} from '../types';

/** Order-independent canonical key for a 2-card pair. */
export function canonicalPairKey(a: string, b: string): string {
  return a <= b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

export interface CourseIndex {
  cardById: Record<string, MathCard>;
  recipeByOutput: Record<string, SynthesisRecipe>;
  recipeByPair: Map<string, SynthesisRecipe>;
  nearMissByPair: Map<string, NearMissCounterexample>;
  stageIndexByCardId: Record<string, number>;
  incomingByCardId: Map<string, string[]>;
  outgoingByCardId: Map<string, string[]>;
  linkedExerciseCountByCardId: Record<string, number>;
  exercisesByCardId: Map<string, PracticeExercise[]>;
  exercisesByStageId: Map<string, PracticeExercise[]>;
  totalCollectible: number;
}

const indexCache = new WeakMap<CourseData, CourseIndex>();

/** Pre-computes O(1) lookup maps and DAG adjacency lists once per CourseData object. */
export function getCourseIndex(course: CourseData): CourseIndex {
  const cached = indexCache.get(course);
  if (cached) return cached;

  const cardById: Record<string, MathCard> = Object.create(null);
  let totalCollectible = 0;
  for (const c of course.cards) {
    cardById[c.id] = c;
    if (c.category !== 'auxiliary') {
      totalCollectible += 1;
    }
  }

  const recipeByOutput: Record<string, SynthesisRecipe> = Object.create(null);
  const recipeByPair = new Map<string, SynthesisRecipe>();
  const incomingByCardId = new Map<string, string[]>();
  const outgoingByCardId = new Map<string, string[]>();

  for (const r of course.recipes) {
    recipeByOutput[r.outputCardId] = r;
    recipeByPair.set(canonicalPairKey(r.inputs[0], r.inputs[1]), r);

    if (!incomingByCardId.has(r.outputCardId)) {
      incomingByCardId.set(r.outputCardId, []);
    }
    const inc = incomingByCardId.get(r.outputCardId)!;
    for (const inp of r.inputs) {
      if (!inc.includes(inp)) inc.push(inp);
      if (!outgoingByCardId.has(inp)) outgoingByCardId.set(inp, []);
      const out = outgoingByCardId.get(inp)!;
      if (!out.includes(r.outputCardId)) out.push(r.outputCardId);
    }
  }

  const nearMissByPair = new Map<string, NearMissCounterexample>();
  for (const nm of course.nearMisses) {
    nearMissByPair.set(canonicalPairKey(nm.inputs[0], nm.inputs[1]), nm);
  }

  const stageIndexByCardId: Record<string, number> = Object.create(null);
  course.chapterStages.forEach((stage, idx) => {
    for (const sid of stage.starterCardIds) {
      stageIndexByCardId[sid] = idx;
    }
    for (const tid of stage.theoremIds) {
      stageIndexByCardId[tid] = idx;
    }
  });

  const linkedExerciseCountByCardId: Record<string, number> = Object.create(null);
  const exercisesByCardId = new Map<string, PracticeExercise[]>();
  const exercisesByStageId = new Map<string, PracticeExercise[]>();
  for (const ex of course.exercises) {
    if (!exercisesByStageId.has(ex.stageId)) exercisesByStageId.set(ex.stageId, []);
    exercisesByStageId.get(ex.stageId)!.push(ex);
    for (const cid of ex.relatedCardIds) {
      linkedExerciseCountByCardId[cid] = (linkedExerciseCountByCardId[cid] || 0) + 1;
      if (!exercisesByCardId.has(cid)) exercisesByCardId.set(cid, []);
      exercisesByCardId.get(cid)!.push(ex);
    }
  }

  const built: CourseIndex = {
    cardById,
    recipeByOutput,
    recipeByPair,
    nearMissByPair,
    stageIndexByCardId,
    incomingByCardId,
    outgoingByCardId,
    linkedExerciseCountByCardId,
    exercisesByCardId,
    exercisesByStageId,
    totalCollectible
  };
  indexCache.set(course, built);
  return built;
}

/** Computes transitive ancestor and descendant sets via BFS over the recipe DAG. */
export function computeNodeLineage(
  focusId: string | null,
  edges: Array<{ from: string; to: string }>
): {
  ancestors: Set<string>;
  descendants: Set<string>;
  upstreamEdges: Set<string>;
  downstreamEdges: Set<string>;
} {
  const ancestors = new Set<string>();
  const descendants = new Set<string>();
  const upstreamEdges = new Set<string>();
  const downstreamEdges = new Set<string>();

  if (!focusId) {
    return { ancestors, descendants, upstreamEdges, downstreamEdges };
  }

  const incomingAdj = new Map<string, string[]>();
  const outgoingAdj = new Map<string, string[]>();
  for (const e of edges) {
    if (!incomingAdj.has(e.to)) incomingAdj.set(e.to, []);
    incomingAdj.get(e.to)!.push(e.from);
    if (!outgoingAdj.has(e.from)) outgoingAdj.set(e.from, []);
    outgoingAdj.get(e.from)!.push(e.to);
  }

  const upQueue = [focusId];
  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    for (const prev of incomingAdj.get(cur) || []) {
      upstreamEdges.add(`${prev}->${cur}`);
      if (!ancestors.has(prev)) {
        ancestors.add(prev);
        upQueue.push(prev);
      }
    }
  }

  const downQueue = [focusId];
  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    for (const next of outgoingAdj.get(cur) || []) {
      downstreamEdges.add(`${cur}->${next}`);
      if (!descendants.has(next)) {
        descendants.add(next);
        downQueue.push(next);
      }
    }
  }

  return { ancestors, descendants, upstreamEdges, downstreamEdges };
}
