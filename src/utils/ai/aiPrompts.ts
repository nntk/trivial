import type {
  AiTutorContext,
  MathCard,
  PracticeExercise
} from '../../types';
import { getCourseIndex } from '../courseIndex';
import { getCardText, getLocalizedText } from '../helpers';
import { getHighestUnlockedStageIndex } from '../../data/progressionRules';
import { computePrerequisiteDiagnostics } from '../../data/prerequisiteDiagnostics';

export { computePrerequisiteDiagnostics };

/**
 * Returns a copy of `ctx` whose `activeExercise` and `prerequisites` are freshly computed
 * for the given exercise (works even when the AI Tutor drawer is closed).
 */
export function enrichContextForExercise(
  ctx: AiTutorContext,
  exercise: PracticeExercise
): AiTutorContext {
  const unlockedSet = new Set(ctx.unlockedCardIds || []);
  const prerequisites = computePrerequisiteDiagnostics({
    course: ctx.course,
    locale: ctx.locale,
    unlockedSet,
    cardRecall: ctx.cardRecallMap,
    exerciseMastery: ctx.exerciseMasteryMap,
    activeExercise: exercise,
    activeCard: null,
    activeBoss: null
  });
  const stage = ctx.course.chapterStages.find((s) => s.id === exercise.stageId);
  const activeChapterSummary = stage
    ? `${getLocalizedText(stage.shortTitle, ctx.locale)} (${stage.theoremIds.filter((tid) => unlockedSet.has(tid)).length}/${stage.theoremIds.length} theorems unlocked)`
    : ctx.activeChapterSummary;
  const sameExercise = ctx.activeExercise?.id === exercise.id;
  return {
    ...ctx,
    activeExercise: exercise,
    activeCard: null,
    activeDraftText: sameExercise ? ctx.activeDraftText : undefined,
    activeGuidedTier: sameExercise ? ctx.activeGuidedTier : undefined,
    prerequisites,
    activeChapterSummary
  };
}

export interface ProgressiveToolkitSelection {
  totalUnlocked: number;
  selectedCards: MathCard[];
  omittedCount: number;
  chapterSummary: string;
  lockedChapterLabels: string[];
}

/**
 * Prioritizes unlocked concepts for prompts so foundational Ch. 1 definitions, active-chapter
 * theorems, and DAG prerequisites are never evicted once >maxCards concepts are unlocked.
 */
export function selectProgressiveUnlockedToolkit(
  ctx: AiTutorContext,
  maxCards: number = 55
): ProgressiveToolkitSelection {
  const index = getCourseIndex(ctx.course);
  const unlockedSet = new Set(ctx.unlockedCardIds || []);
  const allUnlocked = Array.from(unlockedSet)
    .filter((id) => Object.prototype.hasOwnProperty.call(index.cardById, id))
    .map((id) => index.cardById[id])
    .filter((c): c is MathCard => Boolean(c && c.category !== 'auxiliary'));

  const stageByCardId = new Map<string, string>();
  const stageOrderById = new Map<string, number>();
  const highestUnlockedStageIdx = getHighestUnlockedStageIndex(
    ctx.course,
    unlockedSet,
    Boolean(ctx.sandboxMode)
  );

  ctx.course.chapterStages.forEach((stage, idx) => {
    stageOrderById.set(stage.id, idx);
    for (const cid of stage.starterCardIds) stageByCardId.set(cid, stage.id);
    for (const cid of stage.theoremIds) stageByCardId.set(cid, stage.id);
  });

  // Compute locked future chapters (Chapter Mode only)
  const lockedChapterLabels: string[] = [];
  const chapterSummaryParts: string[] = [];
  ctx.course.chapterStages.forEach((stage, idx) => {
    const done = stage.theoremIds.filter((tid) => unlockedSet.has(tid)).length;
    const total = stage.theoremIds.length;
    const label = getLocalizedText(stage.shortTitle, ctx.locale);
    const isUnlockedStage = Boolean(ctx.sandboxMode) || idx <= highestUnlockedStageIdx || done > 0;
    if (isUnlockedStage) {
      chapterSummaryParts.push(`${label} (${done}/${total})`);
    } else {
      lockedChapterLabels.push(label);
    }
  });

  // Determine the learner's current working stage
  const workingStageId =
    ctx.activeExercise?.stageId ||
    (ctx.activeCard ? stageByCardId.get(ctx.activeCard.id) : undefined) ||
    (ctx.activeAtelierTarget ? stageByCardId.get(ctx.activeAtelierTarget.cardId) : undefined) ||
    ctx.course.chapterStages[highestUnlockedStageIdx]?.id;

  // Priority 1: explicitly referenced prerequisites / active cards
  const priority1Ids = new Set<string>();
  for (const p of ctx.prerequisites || []) {
    if (unlockedSet.has(p.cardId)) priority1Ids.add(p.cardId);
  }
  for (const cid of ctx.activeExercise?.relatedCardIds || []) {
    if (unlockedSet.has(cid)) priority1Ids.add(cid);
  }
  for (const cid of ctx.activeBoss?.requiredTheoremIds || []) {
    if (unlockedSet.has(cid)) priority1Ids.add(cid);
  }
  if (ctx.activeCard && unlockedSet.has(ctx.activeCard.id)) {
    priority1Ids.add(ctx.activeCard.id);
  }

  const chosenIds = new Set<string>();
  const selectedCards: MathCard[] = [];
  const pushCard = (card: MathCard) => {
    if (chosenIds.has(card.id) || selectedCards.length >= maxCards) return;
    chosenIds.add(card.id);
    selectedCards.push(card);
  };

  for (const card of allUnlocked) {
    if (priority1Ids.has(card.id)) pushCard(card);
  }

  // Priority 2: active working chapter
  if (workingStageId) {
    for (const card of allUnlocked) {
      if (stageByCardId.get(card.id) === workingStageId) pushCard(card);
    }
  }

  // Priority 3: remaining unlocked cards ordered from foundational Ch. 1 upward
  const remaining = [...allUnlocked]
    .filter((c) => !chosenIds.has(c.id))
    .sort((a, b) => {
      const sa = stageOrderById.get(stageByCardId.get(a.id) || '') ?? 999;
      const sb = stageOrderById.get(stageByCardId.get(b.id) || '') ?? 999;
      if (sa !== sb) return sa - sb;
      return a.chapterRef.localeCompare(b.chapterRef, undefined, { numeric: true });
    });
  for (const card of remaining) {
    pushCard(card);
  }

  return {
    totalUnlocked: allUnlocked.length,
    selectedCards,
    omittedCount: Math.max(0, allUnlocked.length - selectedCards.length),
    chapterSummary: chapterSummaryParts.join(', '),
    lockedChapterLabels
  };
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
    }`,
    `Current app view: ${ctx.view} | Learning mode: ${
      ctx.sandboxMode ? 'Free Mode (all chapters unlocked)' : 'Chapter Mode (progressive unlock)'
    }.`
  ];

  if (ctx.activeChapterSummary) {
    parts.push(`Active chapter progress: ${ctx.activeChapterSummary}.`);
  }

  if (ctx.unlockedCardIds && ctx.unlockedCardIds.length > 0) {
    const toolkit = selectProgressiveUnlockedToolkit(ctx, 55);
    if (toolkit.chapterSummary) {
      parts.push(`Chapter progression: ${toolkit.chapterSummary}`);
    }
    const unlockedTitles = toolkit.selectedCards.map(
      (c) => `${getCardText(c, ctx.locale).title} (${c.chapterRef})`
    );
    if (unlockedTitles.length > 0) {
      const suffix =
        toolkit.omittedCount > 0 ? ` (+${toolkit.omittedCount} additional unlocked concepts)` : '';
      parts.push(
        `Student's unlocked toolkit (${toolkit.totalUnlocked} concepts${suffix}): ${unlockedTitles.join('; ')}`
      );
    }
    if (!ctx.sandboxMode && toolkit.lockedChapterLabels.length > 0) {
      parts.push(
        `LOCKED FUTURE CHAPTERS (do not cite or spoil theorems from these): ${toolkit.lockedChapterLabels.join(', ')}`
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

  if (ctx.view === 'atelier' && ctx.activeAtelierTarget) {
    const tgt = ctx.activeAtelierTarget;
    parts.push(
      `\nCURRENT ATELIER SYNTHESIS TARGET (${tgt.chapterRef}, hint tier ${tgt.hintTier}/3):`,
      `Title: ${tgt.title}`,
      `Statement: ${tgt.shortDesc}`,
      tgt.formulaLatex ? `Formula: $$${tgt.formulaLatex}$$` : ''
    );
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
