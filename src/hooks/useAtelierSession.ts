import { useCallback, useMemo, useState } from 'react';
import type {
  AppView,
  ChapterStage,
  CourseData,
  Locale,
  MathCard,
  SynthesisRecipe
} from '../types';
import type { SynthesisBanner } from '../components/AtelierView';
import type { CourseIndex } from '../utils/courseIndex';
import { getCardText, getLocalizedText } from '../utils/helpers';
import {
  computeDirectionalNearHint,
  evaluateSynthesisPair,
  getCraftableUndiscoveredRecipes,
  pickHintDecision,
  pickSocraticAtelierHint
} from '../utils/synthesis';
import {
  playChapterClear,
  playDiscovery,
  playFizzle,
  playPhaseAdvance,
  playSlotClick
} from '../utils/sfx';
import { burstChapterClear, burstDiscovery } from '../utils/celebrate';
import type { UiTextMap } from '../i18n';

export interface DrawerState {
  cardId: string;
  recipe: SynthesisRecipe | null;
  isNew: boolean;
  unlockedStage?: ChapterStage | null;
  allStagesCleared?: boolean;
}

export interface PendingJustification {
  cardId: string;
  recipe: SynthesisRecipe;
  unlockedStage: ChapterStage | null;
  allStagesCleared: boolean;
}

interface UseAtelierSessionParams {
  course: CourseData;
  courseIndex: CourseIndex;
  cardMap: Record<string, MathCard>;
  unlockedIds: string[];
  unlockedSet: Set<string>;
  sandboxMode: boolean;
  highestUnlockedStageIndex: number;
  activeStageIndex: number;
  allChaptersCleared: boolean;
  locale: Locale;
  t: UiTextMap;
  recordDiscovery: (cardId: string, sandbox: boolean) => void;
  toggleSandboxMode: (nextSandbox: boolean) => void;
  triggerSynthFx: (kind: 'success' | 'fizzle') => void;
  pushXpToast: (text: string, sub?: string) => void;
  setView: (view: AppView) => void;
  setActiveBossId: (id: string | null) => void;
}

export function useAtelierSession(params: UseAtelierSessionParams) {
  const {
    course,
    courseIndex,
    cardMap,
    unlockedIds,
    unlockedSet,
    sandboxMode,
    highestUnlockedStageIndex,
    activeStageIndex,
    allChaptersCleared,
    locale,
    t,
    recordDiscovery,
    toggleSandboxMode,
    triggerSynthFx,
    pushXpToast,
    setView,
    setActiveBossId
  } = params;

  const [recentlyUnlockedIds, setRecentlyUnlockedIds] = useState<string[]>([]);
  const [slotA, setSlotA] = useState<string | null>(null);
  const [slotB, setSlotB] = useState<string | null>(null);
  const [banner, setBanner] = useState<SynthesisBanner>({ kind: 'idle' });
  const [hintCardId, setHintCardId] = useState<string | null>(null);
  const [targetRecipeIdx, setTargetRecipeIdx] = useState<number>(0);
  const [atelierHintTier, setAtelierHintTier] = useState<0 | 1 | 2 | 3>(0);
  const [pendingJustification, setPendingJustification] = useState<PendingJustification | null>(
    null
  );
  const [resetFiltersNonce, setResetFiltersNonce] = useState<number>(0);
  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);

  const craftableRecipes = useMemo(
    () =>
      getCraftableUndiscoveredRecipes({
        course,
        unlockedSet,
        sandboxMode,
        highestUnlockedStageIndex
      }),
    [course, unlockedSet, sandboxMode, highestUnlockedStageIndex]
  );

  const craftableNowCount = useMemo(
    () => new Set(craftableRecipes.map((r) => r.outputCardId)).size,
    [craftableRecipes]
  );

  const activeStageTargets = useMemo(() => {
    if (sandboxMode) return craftableRecipes;
    const inStage = craftableRecipes.filter(
      (r) => (courseIndex.stageIndexByCardId[r.outputCardId] ?? 0) === activeStageIndex
    );
    return inStage.length > 0 ? inStage : craftableRecipes;
  }, [craftableRecipes, courseIndex.stageIndexByCardId, activeStageIndex, sandboxMode]);

  const clampedTargetIdx =
    activeStageTargets.length > 0 ? targetRecipeIdx % activeStageTargets.length : 0;
  const activeTargetRecipe = activeStageTargets[clampedTargetIdx] ?? null;
  const activeTargetCard = activeTargetRecipe ? cardMap[activeTargetRecipe.outputCardId] ?? null : null;

  const atelierHintText = useMemo(() => {
    if (!activeTargetRecipe || !activeTargetCard || atelierHintTier === 0) return null;
    if (atelierHintTier === 1) {
      if (activeTargetRecipe.socraticHint) {
        return getLocalizedText(activeTargetRecipe.socraticHint, locale);
      }
      return getCardText(activeTargetCard, locale).intuition;
    }
    const decision = pickSocraticAtelierHint({
      targetRecipe: activeTargetRecipe,
      tier: atelierHintTier,
      slotA: atelierHintTier === 2 ? null : slotA,
      slotB: atelierHintTier === 2 ? null : slotB
    });
    const hl = decision.highlightCardId ? cardMap[decision.highlightCardId] : null;
    if (!hl) return null;
    return `${t.hintActive || 'Look for:'} ${getCardText(hl, locale).title}`;
  }, [activeTargetRecipe, activeTargetCard, atelierHintTier, slotA, slotB, cardMap, locale, t.hintActive]);

  const handleAdvanceAtelierHint = useCallback(() => {
    if (!activeTargetRecipe) return;
    const nextTier = (atelierHintTier >= 3 ? 3 : atelierHintTier + 1) as 1 | 2 | 3;
    setAtelierHintTier(nextTier);
    const decision = pickSocraticAtelierHint({
      targetRecipe: activeTargetRecipe,
      tier: nextTier,
      slotA,
      slotB
    });
    if (decision.clearIncompatibleSlot) {
      setSlotA(null);
      setSlotB(null);
    }
    if (decision.highlightCardId) {
      setHintCardId(decision.highlightCardId);
      setResetFiltersNonce((n) => n + 1);
    }
    playPhaseAdvance();
  }, [activeTargetRecipe, atelierHintTier, slotA, slotB]);

  const finalizeNewDiscovery = useCallback(
    (payload: PendingJustification) => {
      recordDiscovery(payload.cardId, sandboxMode);
      triggerSynthFx('success');
      if (payload.unlockedStage || payload.allStagesCleared) {
        playChapterClear();
        burstChapterClear();
      } else {
        playDiscovery();
        burstDiscovery();
      }
      setRecentlyUnlockedIds((prev) =>
        [payload.cardId, ...prev.filter((id) => id !== payload.cardId)].slice(0, 8)
      );
      setAtelierHintTier(0);
      setTargetRecipeIdx(0);
      pushXpToast('+25 XP', t.newDiscovery);
      setBanner({
        kind: 'new_discovery',
        cardId: payload.cardId,
        recipe: payload.recipe,
        unlockedStage: payload.unlockedStage,
        allStagesCleared: payload.allStagesCleared,
        key: Date.now()
      });
      setDrawerState({
        cardId: payload.cardId,
        recipe: payload.recipe,
        isNew: true,
        unlockedStage: payload.unlockedStage,
        allStagesCleared: payload.allStagesCleared
      });
    },
    [recordDiscovery, sandboxMode, triggerSynthFx, pushXpToast, t.newDiscovery]
  );

  const downstreamCardsForDrawer = useMemo(() => {
    if (!drawerState) return [];
    const outIds = courseIndex.outgoingByCardId.get(drawerState.cardId) || [];
    return outIds
      .map((id) => cardMap[id])
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.category !== 'auxiliary'))
      .map((c) => ({ card: c, unlocked: unlockedSet.has(c.id) }));
  }, [drawerState, courseIndex, cardMap, unlockedSet]);

  const handleToggleSandboxMode = useCallback(
    (nextSandbox: boolean) => {
      toggleSandboxMode(nextSandbox);
      setSlotA(null);
      setSlotB(null);
      setHintCardId(null);
      setAtelierHintTier(0);
      setTargetRecipeIdx(0);
      setResetFiltersNonce((n) => n + 1);
      setBanner({ kind: 'idle' });
    },
    [toggleSandboxMode]
  );

  const evaluateSynthesis = useCallback(
    (idA: string, idB: string) => {
      setHintCardId(null);
      const result = evaluateSynthesisPair({
        course,
        idA,
        idB,
        unlockedIds,
        sandboxMode,
        allChaptersCleared
      });

      if (result.kind === 'new_discovery') {
        if (!sandboxMode && result.recipe.justificationCheck) {
          setPendingJustification({
            cardId: result.cardId,
            recipe: result.recipe,
            unlockedStage: result.unlockedStage,
            allStagesCleared: result.allStagesCleared
          });
          setSlotA(null);
          setSlotB(null);
          return;
        }
        finalizeNewDiscovery({
          cardId: result.cardId,
          recipe: result.recipe,
          unlockedStage: result.unlockedStage,
          allStagesCleared: result.allStagesCleared
        });
      } else if (result.kind === 'already_known') {
        playSlotClick('B');
        triggerSynthFx('success');
        setBanner({
          kind: 'already_known',
          cardId: result.cardId,
          recipe: result.recipe,
          key: Date.now()
        });
      } else if (result.kind === 'chapter_locked_recipe') {
        playFizzle();
        triggerSynthFx('fizzle');
        setBanner({ kind: 'chapter_locked_recipe', stage: result.stage, key: Date.now() });
      } else if (result.kind === 'near_miss') {
        playFizzle();
        triggerSynthFx('fizzle');
        setBanner({ kind: 'near_miss', nearMiss: result.nearMiss, key: Date.now() });
      } else if (result.kind === 'self_combine') {
        playFizzle();
        triggerSynthFx('fizzle');
        setBanner({ kind: 'self_combine', key: Date.now() });
      } else {
        playFizzle();
        triggerSynthFx('fizzle');
        const dir = computeDirectionalNearHint({
          targetRecipe: activeTargetRecipe,
          idA,
          idB
        });
        if (dir === 'one_matches_target') {
          setBanner({
            kind: 'hint',
            message:
              t.atelierDirectionalMatch ||
              'One of your selected cards belongs in the Active Target theorem, but the other does not match.',
            key: Date.now()
          });
        } else {
          setBanner({ kind: 'no_reaction', key: Date.now() });
        }
      }
      setSlotA(null);
      setSlotB(null);
    },
    [
      course,
      unlockedIds,
      sandboxMode,
      allChaptersCleared,
      activeTargetRecipe,
      finalizeNewDiscovery,
      t.atelierDirectionalMatch,
      triggerSynthFx
    ]
  );

  const handlePlaceInSlot = useCallback(
    (cardId: string, preferred?: 'A' | 'B') => {
      setRecentlyUnlockedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : prev
      );
      if (preferred === 'A') {
        if (slotB) evaluateSynthesis(cardId, slotB);
        else {
          playSlotClick('A');
          setSlotA(cardId);
        }
        return;
      }
      if (preferred === 'B') {
        if (slotA) evaluateSynthesis(slotA, cardId);
        else {
          playSlotClick('B');
          setSlotB(cardId);
        }
        return;
      }
      if (slotA === cardId) {
        playSlotClick('A');
        setSlotA(null);
        return;
      }
      if (slotB === cardId) {
        playSlotClick('B');
        setSlotB(null);
        return;
      }
      if (!slotA) {
        playSlotClick('A');
        setSlotA(cardId);
      } else if (!slotB) {
        evaluateSynthesis(slotA, cardId);
      } else {
        playSlotClick('A');
        setSlotA(cardId);
        setSlotB(null);
      }
    },
    [slotA, slotB, evaluateSynthesis]
  );

  const handleHint = useCallback(() => {
    setView('atelier');
    setActiveBossId(null);
    if (activeTargetRecipe) {
      handleAdvanceAtelierHint();
      return;
    }
    const decision = pickHintDecision({
      course,
      unlockedSet,
      sandboxMode,
      highestUnlockedStageIndex,
      activeStageIndex,
      slotA,
      slotB
    });
    if (!decision) {
      setHintCardId(null);
      setBanner({ kind: 'hint', message: t.allDiscovered, key: Date.now() });
      return;
    }
    if (decision.clearIncompatibleSlot) {
      setSlotA(null);
      setSlotB(null);
    }
    playPhaseAdvance();
    setResetFiltersNonce((n) => n + 1);
    setHintCardId(decision.cardId);
    setBanner({ kind: 'hint', message: t.hintActive, key: Date.now() });
  }, [
    activeTargetRecipe,
    handleAdvanceAtelierHint,
    course,
    unlockedSet,
    sandboxMode,
    highestUnlockedStageIndex,
    activeStageIndex,
    slotA,
    slotB,
    setView,
    setActiveBossId,
    t.allDiscovered,
    t.hintActive
  ]);

  const handleLoadFromConstellation = useCallback(
    (inputA: string, inputB?: string) => {
      setView('atelier');
      setActiveBossId(null);
      setResetFiltersNonce((n) => n + 1);
      setSlotA(inputA);
      setSlotB(null);
      setHintCardId(inputB || null);
      playSlotClick('A');
      setBanner({ kind: 'hint', message: t.hintActive, key: Date.now() });
    },
    [setView, setActiveBossId, t.hintActive]
  );

  const handlePrevTarget = useCallback(() => {
    if (activeStageTargets.length === 0) return;
    setTargetRecipeIdx(
      (i) => (i - 1 + activeStageTargets.length) % activeStageTargets.length
    );
    setAtelierHintTier(0);
    setHintCardId(null);
  }, [activeStageTargets.length]);

  const handleNextTarget = useCallback(() => {
    if (activeStageTargets.length === 0) return;
    setTargetRecipeIdx((i) => (i + 1) % activeStageTargets.length);
    setAtelierHintTier(0);
    setHintCardId(null);
  }, [activeStageTargets.length]);

  const resetAtelierTransientState = useCallback((clearDrawer: boolean) => {
    setSlotA(null);
    setSlotB(null);
    setBanner({ kind: 'idle' });
    setHintCardId(null);
    setTargetRecipeIdx(0);
    setAtelierHintTier(0);
    setPendingJustification(null);
    setRecentlyUnlockedIds([]);
    if (clearDrawer) {
      setDrawerState(null);
    } else {
      setResetFiltersNonce((n) => n + 1);
    }
  }, []);

  return {
    recentlyUnlockedIds,
    slotA,
    slotB,
    setSlotA,
    setSlotB,
    banner,
    setBanner,
    hintCardId,
    atelierHintTier,
    atelierHintText,
    pendingJustification,
    setPendingJustification,
    resetFiltersNonce,
    drawerState,
    setDrawerState,
    craftableNowCount,
    activeStageTargets,
    clampedTargetIdx,
    activeTargetRecipe,
    activeTargetCard,
    downstreamCardsForDrawer,
    handleAdvanceAtelierHint,
    finalizeNewDiscovery,
    handleToggleSandboxMode,
    handlePlaceInSlot,
    handleHint,
    handleLoadFromConstellation,
    handlePrevTarget,
    handleNextTarget,
    resetAtelierTransientState
  };
}
