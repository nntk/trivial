import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  AppView,
  CourseData,
  CourseProgressState,
  Locale,
  MathCard,
  PracticeExercise,
  ProofBoss
} from '../types';
import type { CourseMasterySummary } from '../utils/mastery';
import { getCardText, getLocalizedText } from '../utils/helpers';
import {
  AI_CONFIG_STORAGE_KEY,
  computePrerequisiteDiagnostics,
  loadAiTutorConfig,
  saveAiTutorConfig
} from '../utils/aiTutor';

export interface LiveProofSnapshot {
  exerciseId: string | null;
  draftText: string;
  imageDataUrl: string | null;
}

interface UseAiTutorContextParams {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  activeProgress: CourseProgressState;
  masterySummary: CourseMasterySummary;
  locale: Locale;
  view: AppView;
  sandboxMode: boolean;
  activeStageIndex: number;
  unlockedIds: string[];
  unlockedSet: Set<string>;
  slotA: string | null;
  slotB: string | null;
  activeTargetCard: MathCard | null;
  atelierHintTier: 0 | 1 | 2 | 3;
  activeBoss: ProofBoss | null;
  drawerCardId: string | null;
  onStorageError: () => void;
}

export function useAiTutorContext(params: UseAiTutorContextParams) {
  const {
    course,
    cardMap,
    activeProgress,
    masterySummary,
    locale,
    view,
    sandboxMode,
    activeStageIndex,
    unlockedIds,
    unlockedSet,
    slotA,
    slotB,
    activeTargetCard,
    atelierHintTier,
    activeBoss,
    drawerCardId,
    onStorageError
  } = params;

  const [aiConfig, setAiConfig] = useState<AiTutorConfig>(() => loadAiTutorConfig());
  const liveProofRef = useRef<LiveProofSnapshot>({
    exerciseId: null,
    draftText: '',
    imageDataUrl: null
  });
  const [liveProofNonce, setLiveProofNonce] = useState<number>(0);
  const [aiDrawerOpen, setAiDrawerOpen] = useState<boolean>(false);
  const [aiActiveExerciseId, setAiActiveExerciseId] = useState<string | null>(null);
  const [aiActiveCardId, setAiActiveCardId] = useState<string | null>(null);
  const [aiPendingPrompt, setAiPendingPrompt] = useState<string | null>(null);
  const [aiPendingHandoff, setAiPendingHandoff] = useState<AiTutorHandoffPayload | null>(null);

  const setAiActiveExercise = useCallback((ex: PracticeExercise | null) => {
    setAiActiveExerciseId(ex ? ex.id : null);
  }, []);

  const setAiActiveCard = useCallback((card: MathCard | null) => {
    setAiActiveCardId(card ? card.id : null);
  }, []);

  const handleUpdateAiConfig = useCallback(
    (next: AiTutorConfig) => {
      setAiConfig(next);
      if (!saveAiTutorConfig(next)) {
        onStorageError();
      }
    },
    [onStorageError]
  );

  // Multi-tab sync for AI Tutor settings
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === AI_CONFIG_STORAGE_KEY || e.key === null) {
        setAiConfig(loadAiTutorConfig());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const clearLiveProof = useCallback(() => {
    if (liveProofRef.current.exerciseId !== null) {
      liveProofRef.current = { exerciseId: null, draftText: '', imageDataUrl: null };
      setLiveProofNonce((n) => n + 1);
    }
  }, []);

  const resetAiTransientContext = useCallback(() => {
    setAiActiveExercise(null);
    setAiActiveCard(null);
    setAiPendingPrompt(null);
    setAiPendingHandoff(null);
    liveProofRef.current = { exerciseId: null, draftText: '', imageDataUrl: null };
    setLiveProofNonce((n) => n + 1);
  }, [setAiActiveExercise, setAiActiveCard]);

  const handleDraftSnapshotChange = useCallback(
    (snap: { exerciseId: string; draftText: string; imageDataUrl: string | null }) => {
      liveProofRef.current = snap;
      setLiveProofNonce((n) => n + 1);
    },
    []
  );

  const getLiveProofSnapshot = useCallback((expectedExerciseId?: string | null) => {
    if (
      expectedExerciseId !== undefined &&
      (!expectedExerciseId || liveProofRef.current.exerciseId !== expectedExerciseId)
    ) {
      return { draftText: '', imageDataUrl: null };
    }
    return {
      draftText: liveProofRef.current.draftText,
      imageDataUrl: liveProofRef.current.imageDataUrl
    };
  }, []);

  const activeAiCard = useMemo(
    () => (drawerCardId ? cardMap[drawerCardId] || null : aiActiveCardId ? cardMap[aiActiveCardId] || null : null),
    [drawerCardId, cardMap, aiActiveCardId]
  );

  const resolvedExercise = useMemo(() => {
    if (aiActiveExerciseId) {
      return course.exercises.find((e) => e.id === aiActiveExerciseId) || null;
    }
    if (activeAiCard) {
      return null;
    }
    if (view === 'exercises' && liveProofRef.current.exerciseId) {
      return course.exercises.find((e) => e.id === liveProofRef.current.exerciseId) || null;
    }
    return null;
    // liveProofNonce refreshes resolvedExercise when the student starts drafting in ProofWorkspace
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiActiveExerciseId, activeAiCard, view, course.exercises, liveProofNonce]);

  const aiPrerequisites = useMemo(
    () =>
      computePrerequisiteDiagnostics({
        course,
        locale,
        unlockedSet,
        cardRecall: activeProgress.cardRecall,
        exerciseMastery: activeProgress.exerciseMastery,
        activeExercise: resolvedExercise,
        activeCard: activeAiCard,
        activeBoss
      }),
    [
      course,
      locale,
      unlockedSet,
      activeProgress.cardRecall,
      activeProgress.exerciseMastery,
      resolvedExercise,
      activeAiCard,
      activeBoss
    ]
  );

  const aiRecentMistakeTitles = useMemo(
    () =>
      course.exercises
        .filter((ex) => {
          const rec = activeProgress.exerciseMastery[ex.id];
          return rec && (rec.confidence === 'again' || (rec.attempts > 0 && rec.correctCount === 0));
        })
        .sort(
          (a, b) =>
            (activeProgress.exerciseMastery[b.id]?.lastPracticedAt || 0) -
            (activeProgress.exerciseMastery[a.id]?.lastPracticedAt || 0)
        )
        .slice(0, 4)
        .map((ex) => getLocalizedText(ex.title, locale)),
    [course.exercises, activeProgress.exerciseMastery, locale]
  );

  const misconceptionSummary = useMemo(
    () =>
      Object.entries(activeProgress.misconceptionLog || {})
        .filter(([, rec]) => rec && rec.count > 0)
        .map(([tag, rec]) => ({
          tag: tag as keyof NonNullable<CourseProgressState['misconceptionLog']>,
          count: rec?.count ?? 0,
          lastSeenAt: rec?.lastSeenAt ?? 0
        }))
        .sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt),
    [activeProgress.misconceptionLog]
  );

  const atelierWorkspaceSnapshot = useMemo(() => {
    if (view !== 'atelier' || (!slotA && !slotB)) return undefined;
    const aTitle = slotA && cardMap[slotA] ? getCardText(cardMap[slotA], locale).title : 'empty';
    const bTitle = slotB && cardMap[slotB] ? getCardText(cardMap[slotB], locale).title : 'empty';
    return `Synthesis Atelier slots: Slot A = ${aTitle}, Slot B = ${bTitle}`;
  }, [view, slotA, slotB, cardMap, locale]);

  const aiContext: AiTutorContext = useMemo(() => {
    const weakChapterLabels = masterySummary.chapterStats
      .filter((ch) => ch.isUnlocked && ch.masteryPct < 70)
      .slice(0, 3)
      .map((ch) => getLocalizedText(ch.stage.shortTitle, locale));

    const activeStageObj =
      (resolvedExercise
        ? course.chapterStages.find((st) => st.id === resolvedExercise.stageId)
        : null) ||
      course.chapterStages[activeStageIndex] ||
      null;
    const activeChapterSummary = activeStageObj
      ? `${getLocalizedText(activeStageObj.shortTitle, locale)} (${
          activeStageObj.theoremIds.filter((tid) => unlockedSet.has(tid)).length
        }/${activeStageObj.theoremIds.length} theorems unlocked)`
      : undefined;

    const activeAtelierTarget =
      view === 'atelier' && activeTargetCard
        ? {
            cardId: activeTargetCard.id,
            chapterRef: activeTargetCard.chapterRef,
            title: getCardText(activeTargetCard, locale).title,
            shortDesc: getCardText(activeTargetCard, locale).shortDesc,
            formulaLatex: activeTargetCard.formulaLatex,
            hintTier: atelierHintTier
          }
        : null;

    const activeDraftText =
      resolvedExercise && liveProofRef.current.exerciseId === resolvedExercise.id
        ? liveProofRef.current.draftText.trim() || undefined
        : undefined;

    return {
      course,
      locale,
      view,
      sandboxMode,
      activeChapterSummary,
      activeAtelierTarget,
      activeCard: activeAiCard,
      activeExercise: resolvedExercise,
      activeBoss,
      masteryPct: masterySummary.overallPct,
      weakChapterLabels,
      unlockedCardIds: unlockedIds,
      prerequisites: aiPrerequisites,
      recentMistakeTitles: aiRecentMistakeTitles,
      workspaceSnapshot: atelierWorkspaceSnapshot,
      misconceptionSummary,
      semesterWeek: activeProgress.semesterWeek ?? null,
      activeGuidedTier:
        resolvedExercise?.id && activeProgress.guidedTierByExercise
          ? activeProgress.guidedTierByExercise[resolvedExercise.id]
          : undefined,
      activeDraftText,
      cardRecallMap: activeProgress.cardRecall,
      exerciseMasteryMap: activeProgress.exerciseMastery
    };
    // liveProofNonce refreshes activeDraftText when the student pauses typing in ProofWorkspace
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    course,
    locale,
    view,
    sandboxMode,
    activeStageIndex,
    unlockedSet,
    activeTargetCard,
    atelierHintTier,
    activeAiCard,
    resolvedExercise,
    activeBoss,
    masterySummary,
    unlockedIds,
    aiPrerequisites,
    aiRecentMistakeTitles,
    atelierWorkspaceSnapshot,
    misconceptionSummary,
    activeProgress.semesterWeek,
    activeProgress.guidedTierByExercise,
    activeProgress.cardRecall,
    activeProgress.exerciseMastery,
    liveProofNonce
  ]);

  return {
    aiConfig,
    handleUpdateAiConfig,
    aiDrawerOpen,
    setAiDrawerOpen,
    setAiActiveExercise,
    setAiActiveCard,
    aiPendingPrompt,
    setAiPendingPrompt,
    aiPendingHandoff,
    setAiPendingHandoff,
    activeAiCard,
    resolvedExercise,
    atelierWorkspaceSnapshot,
    aiContext,
    liveProofNonce,
    handleDraftSnapshotChange,
    getLiveProofSnapshot,
    clearLiveProof,
    resetAiTransientContext
  };
}
