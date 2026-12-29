/**
 * Shared pure DAG prerequisite diagnostics engine.
 * Node.js 22 native TypeScript compatible (explicit `.ts` extensions, `import type`, zero browser APIs)
 * so AI Tutor prompts, Today's Session, and Node 22 MCP tools share one single source of truth.
 */

import type {
  AiPrerequisiteDiagnostic,
  CardRecallRecord,
  CourseData,
  ExerciseMasteryRecord,
  Locale,
  MathCard,
  PracticeExercise,
  ProofBoss
} from '../types.ts';

interface PrerequisiteCourseGraph {
  cardById: Record<string, MathCard>;
  incomingByCardId: Map<string, string[]>;
}

const graphCache = new WeakMap<CourseData, PrerequisiteCourseGraph>();

function getCourseGraph(course: CourseData): PrerequisiteCourseGraph {
  const cached = graphCache.get(course);
  if (cached) return cached;

  const cardById: Record<string, MathCard> = Object.create(null);
  for (const c of course.cards) {
    cardById[c.id] = c;
  }

  const incomingByCardId = new Map<string, string[]>();
  for (const r of course.recipes) {
    let inc = incomingByCardId.get(r.outputCardId);
    if (!inc) {
      inc = [];
      incomingByCardId.set(r.outputCardId, inc);
    }
    for (const inp of r.inputs) {
      if (!inc.includes(inp)) inc.push(inp);
    }
  }

  const built: PrerequisiteCourseGraph = { cardById, incomingByCardId };
  graphCache.set(course, built);
  return built;
}

function getCardTitleLocalized(card: MathCard, locale: Locale): string {
  const txt =
    card.text[locale] ?? card.text.de ?? card.text.en ?? card.text.fr ?? card.text.it;
  return txt?.title || card.id;
}

/**
 * Traverses the course recipe DAG upstream (depth <= 3) from the active exercise, card, or boss
 * to identify prerequisite concepts and classify them as `locked`, `weak`, or `known`.
 */
export function computePrerequisiteDiagnostics(params: {
  course: CourseData;
  locale: Locale;
  unlockedSet: Set<string>;
  cardRecall?: Record<string, CardRecallRecord>;
  exerciseMastery?: Record<string, ExerciseMasteryRecord>;
  activeExercise?: PracticeExercise | null;
  activeCard?: MathCard | null;
  activeBoss?: ProofBoss | null;
  maxResults?: number;
}): AiPrerequisiteDiagnostic[] {
  const {
    course,
    locale,
    unlockedSet,
    cardRecall = {},
    exerciseMastery = {},
    activeExercise,
    activeCard,
    activeBoss,
    maxResults = 10
  } = params;

  const { cardById, incomingByCardId } = getCourseGraph(course);
  const seeds: string[] = [];
  const excludeSelf = new Set<string>();

  if (activeExercise) {
    for (const cid of activeExercise.relatedCardIds) {
      if (cardById[cid]) seeds.push(cid);
    }
  } else if (activeCard) {
    excludeSelf.add(activeCard.id);
    for (const inc of incomingByCardId.get(activeCard.id) || []) {
      if (cardById[inc]) seeds.push(inc);
    }
  } else if (activeBoss) {
    for (const cid of activeBoss.requiredTheoremIds) {
      if (cardById[cid]) seeds.push(cid);
    }
  }

  if (seeds.length === 0) return [];

  // BFS upstream up to depth 3
  const visited = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [];
  for (const s of seeds) {
    if (!visited.has(s) && !excludeSelf.has(s)) {
      visited.add(s);
      queue.push({ id: s, depth: 0 });
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= 3) continue;
    for (const prev of incomingByCardId.get(cur.id) || []) {
      if (!visited.has(prev) && !excludeSelf.has(prev) && cardById[prev]) {
        visited.add(prev);
        queue.push({ id: prev, depth: cur.depth + 1 });
      }
    }
  }

  // Precompute weak cards from exercise mastery (clearing once recovered to mastered or 2+ streak)
  const weakCardFromExercises = new Set<string>();
  for (const ex of course.exercises) {
    const rec = exerciseMastery[ex.id];
    if (
      rec &&
      (rec.level === 'attempted' ||
        rec.confidence === 'again' ||
        (rec.attempts > 0 &&
          rec.level !== 'mastered' &&
          rec.streak < 2 &&
          rec.correctCount / rec.attempts < 0.5))
    ) {
      for (const cid of ex.relatedCardIds) {
        weakCardFromExercises.add(cid);
      }
    }
  }

  const diagnostics: AiPrerequisiteDiagnostic[] = [];
  for (const cardId of visited) {
    const card = cardById[cardId];
    if (!card || card.category === 'auxiliary') continue;
    let status: AiPrerequisiteDiagnostic['status'] = 'known';
    if (!unlockedSet.has(cardId)) {
      status = 'locked';
    } else if (cardRecall[cardId]?.lastRating === 'again' || weakCardFromExercises.has(cardId)) {
      status = 'weak';
    }
    diagnostics.push({
      cardId,
      title: getCardTitleLocalized(card, locale),
      chapterRef: card.chapterRef,
      status
    });
  }

  const priority: Record<AiPrerequisiteDiagnostic['status'], number> = {
    locked: 0,
    weak: 1,
    known: 2
  };
  diagnostics.sort((a, b) => priority[a.status] - priority[b.status]);
  return diagnostics.slice(0, maxResults);
}
