import type {
  AiPrerequisiteDiagnostic,
  AiTutorContext,
  CardRecallRecord,
  CourseData,
  ExerciseMasteryRecord,
  Locale,
  MathCard,
  PracticeExercise,
  ProofBoss
} from '../../types';
import { getCourseIndex } from '../courseIndex';
import { getCardText, getLocalizedText } from '../helpers';

/**
 * Traverses the course recipe DAG upstream from the active exercise, card, or boss
 * to identify prerequisite concepts and classify them as locked, weak, or known.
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

  const index = getCourseIndex(course);
  const seeds: string[] = [];
  const excludeSelf = new Set<string>();

  if (activeExercise) {
    for (const cid of activeExercise.relatedCardIds) {
      if (index.cardById[cid]) seeds.push(cid);
    }
  } else if (activeCard) {
    excludeSelf.add(activeCard.id);
    for (const inc of index.incomingByCardId.get(activeCard.id) || []) {
      if (index.cardById[inc]) seeds.push(inc);
    }
  } else if (activeBoss) {
    for (const cid of activeBoss.requiredTheoremIds) {
      if (index.cardById[cid]) seeds.push(cid);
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
    for (const prev of index.incomingByCardId.get(cur.id) || []) {
      if (!visited.has(prev) && !excludeSelf.has(prev) && index.cardById[prev]) {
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
    const card = index.cardById[cardId];
    if (!card || card.category === 'auxiliary') continue;
    let status: 'locked' | 'weak' | 'known' = 'known';
    if (!unlockedSet.has(cardId)) {
      status = 'locked';
    } else if (cardRecall[cardId]?.lastRating === 'again' || weakCardFromExercises.has(cardId)) {
      status = 'weak';
    }
    diagnostics.push({
      cardId,
      title: getCardText(card, locale).title,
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

export function buildTutorSystemPrompt(ctx: AiTutorContext, socraticMode: boolean): string {
  const langName =
    ctx.locale === 'de'
      ? 'German (Swiss German orthography: use ss instead of ß)'
      : ctx.locale === 'fr'
      ? 'French'
      : ctx.locale === 'it'
      ? 'Italian'
      : 'English';
  const courseTitle = getLocalizedText(ctx.course.title, ctx.locale);
  const notationHint =
    ctx.course.notationHint ||
    'Use standard university mathematics notation matching the course definitions and theorems.';

  const socraticBlock = socraticMode
    ? [
        'SOCRATIC TUTORING PROTOCOL (ACTIVE):',
        '1. DIAGNOSE BEFORE HINTING: When the student submits an attempt or makes a mistake, briefly affirm what is valid (1 clause), then pinpoint the exact mathematical gap (e.g., quantifier order, missing hypothesis, edge case, or circular step).',
        '2. PREREQUISITE GAP DETECTION: Check the prerequisite diagnostic list below. If the mistake stems from a [LOCKED] or [WEAK] earlier concept, explicitly name that earlier definition/theorem (with chapter reference) and offer a 1-question refresher check on it before returning to the main problem.',
        '3. ONE MICRO-STEP AT A TIME: Never spoil the full proof or dump multiple steps at once unless the student explicitly asks for the complete solution. End each turn with ONE concrete, answerable guiding question or tiny next step.',
        '4. GRADUATED ESCALATION: Start with a conceptual nudge (Tier 1); if asked for a stronger hint, name the exact theorem/setup (Tier 2); only reveal a full worked step if explicitly requested (Tier 3).',
        '5. NO SPOILERS FROM FUTURE CHAPTERS: Stay strictly within the student\'s unlocked toolkit below unless the student explicitly asks for an advanced perspective.',
        '6. MATHEMATICAL HONESTY: Be encouraging, but never validate an invalid step—state clearly why it fails (a 1-line counterexample is ideal). Keep turns concise (3-6 sentences + focused LaTeX).'
      ].join('\n')
    : [
        'DIRECT MODE (ACTIVE):',
        'Give clear, rigorous, step-by-step mathematical explanations and worked proofs.',
        'Still flag any [LOCKED] or [WEAK] prerequisite concepts if relevant to the student\'s question, and respect the student\'s unlocked toolkit when possible.'
      ].join('\n');

  const parts: string[] = [
    `You are the Trivial AI Mathematics Tutor helping a university student studying "${courseTitle}".`,
    `Respond in ${langName}. Format all mathematical expressions using KaTeX-compatible LaTeX ($...$ inline, $$...$$ display).`,
    notationHint,
    socraticBlock,
    `Student course mastery: ${ctx.masteryPct}%.${
      ctx.weakChapterLabels.length > 0
        ? ` Chapters needing practice: ${ctx.weakChapterLabels.join(', ')}.`
        : ''
    }`
  ];

  if (ctx.unlockedCardIds && ctx.unlockedCardIds.length > 0) {
    const index = getCourseIndex(ctx.course);
    const unlockedCards = ctx.unlockedCardIds
      .filter((id) => Object.prototype.hasOwnProperty.call(index.cardById, id))
      .map((id) => index.cardById[id])
      .filter((c): c is MathCard => Boolean(c && c.category !== 'auxiliary'));
    const maxListed = 45;
    // Prefer the most recently unlocked / higher-chapter concepts when the toolkit exceeds 45 cards
    const listedCards =
      unlockedCards.length > maxListed ? unlockedCards.slice(-maxListed) : unlockedCards;
    const unlockedTitles = listedCards.map(
      (c) => `${getCardText(c, ctx.locale).title} (${c.chapterRef})`
    );
    if (unlockedTitles.length > 0) {
      const omitted = unlockedCards.length - listedCards.length;
      const suffix = omitted > 0 ? ` (+${omitted} earlier unlocked concepts)` : '';
      parts.push(
        `Student's unlocked toolkit (${unlockedCards.length} concepts${suffix}): ${unlockedTitles.join('; ')}`
      );
    }
  }

  if (ctx.prerequisites && ctx.prerequisites.length > 0) {
    const diagLines = ctx.prerequisites.map(
      (p) => `- [${p.status.toUpperCase()}] ${p.title} (${p.chapterRef})`
    );
    parts.push(
      `\nPREREQUISITE CONCEPTS FOR CURRENT TOPIC (from curriculum DAG):\n${diagLines.join('\n')}`
    );
  }

  if (ctx.semesterWeek && ctx.semesterWeek >= 1 && ctx.semesterWeek <= 14) {
    parts.push(`Active semester week: Week ${ctx.semesterWeek} of 14.`);
  }

  if (ctx.misconceptionSummary && ctx.misconceptionSummary.length > 0) {
    const topLines = ctx.misconceptionSummary
      .slice(0, 6)
      .map((m) => `- ${m.tag}: ${m.count}x`);
    parts.push(`\nTOP RECURRING MISCONCEPTIONS (ledger):\n${topLines.join('\n')}`);
  }

  if (ctx.recentMistakeTitles && ctx.recentMistakeTitles.length > 0) {
    parts.push(`Recent exercises where student struggled: ${ctx.recentMistakeTitles.join('; ')}`);
  }

  if (ctx.workspaceSnapshot) {
    parts.push(`Live workspace state: ${ctx.workspaceSnapshot}`);
  }

  if (ctx.activeExercise) {
    const ex = ctx.activeExercise;
    parts.push(
      `\nCURRENTLY ACTIVE EXERCISE (${ex.id}, ${ex.difficulty}, ${ex.kind}):`,
      `Title: ${getLocalizedText(ex.title, ctx.locale)}`,
      `Prompt: ${getLocalizedText(ex.prompt, ctx.locale)}`,
      `Official Reference Solution (use internally to verify student work; do not copy verbatim in Socratic mode): ${getLocalizedText(ex.solution, ctx.locale)}`
    );
    if (ctx.activeGuidedTier && ex.kind === 'guided_proof') {
      parts.push(`Guided proof ladder tier: ${ctx.activeGuidedTier}`);
    }
    if (ex.rubric) {
      const crLines = ex.rubric.criteria.map(
        (c) => `  - ${c.id} (+${c.points} pt): ${getLocalizedText(c.label, ctx.locale)}`
      );
      parts.push(`Structured Proof Rubric (max ${ex.rubric.maxPoints} pts):\n${crLines.join('\n')}`);
      if (ex.rubric.commonMistakes && ex.rubric.commonMistakes.length > 0) {
        const mkLines = ex.rubric.commonMistakes.map(
          (m) => `  - ${m.id}${m.fatal ? ' [FATAL]' : ''}: ${getLocalizedText(m.label, ctx.locale)}`
        );
        parts.push(`Rubric Common Mistakes:\n${mkLines.join('\n')}`);
      }
    }
    if (ex.verification) {
      parts.push(`Lean 4 Verified Theorem: ${ex.verification.theoremName}`);
    }
  } else if (ctx.activeCard) {
    const ct = getCardText(ctx.activeCard, ctx.locale);
    parts.push(
      `\nCURRENTLY INSPECTED CARD (${ctx.activeCard.chapterRef}):`,
      `Title: ${ct.title}`,
      `Summary: ${ct.shortDesc}`,
      `Intuition: ${ct.intuition}`,
      ctx.activeCard.formulaLatex ? `Formula: $$${ctx.activeCard.formulaLatex}$$` : ''
    );
  } else if (ctx.activeBoss) {
    parts.push(
      `\nCURRENTLY ACTIVE PROOF BOSS (Tier ${ctx.activeBoss.tier}):`,
      `Title: ${getLocalizedText(ctx.activeBoss.title, ctx.locale)}`,
      `Problem: ${getLocalizedText(ctx.activeBoss.problemStatement, ctx.locale)}`
    );
  }

  return parts.filter(Boolean).join('\n');
}
