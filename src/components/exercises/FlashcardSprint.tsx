import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Bug,
  Flame,
  Layers,
  Lightbulb,
  PenTool,
  Puzzle,
  RotateCcw,
  RotateCw,
  Sparkles,
  Wrench
} from 'lucide-react';
import type {
  CardRecallRecord,
  CourseData,
  FlashcardMasteryStage,
  Locale,
  MathCard,
  MisconceptionTag,
  SelfCheckConfidence
} from '../../types';
import {
  computeNextFlashcardStage,
  inferFlashcardMisconceptionTag,
  resolveSmartSprintDrill
} from '../../utils/flashcards/smartSprint';
import { MathText } from '../../utils/math';
import { getCardText } from '../../utils/helpers';
import { isCardRecallDue } from '../../utils/mastery';
import { playExerciseResult, playSlotClick } from '../../utils/sfx';
import {
  buildClozeDrill,
  buildMutationDrill,
  buildReverseChoices,
  deriveAutoFormalNegation,
  formatScratchpadPreview,
  normalizeLatexChip
} from '../../utils/flashcardDrills';
import type { FlashcardStudyMode, OperationalPromptTab } from './flashcards/flashcardHelpers';
import { ClozeBuilderPanel } from './flashcards/ClozeBuilderPanel';
import { BugDrillPanel } from './flashcards/BugDrillPanel';
import { ScratchpadPanel } from './flashcards/ScratchpadPanel';
import { OperationalPromptCard } from './flashcards/OperationalPromptCard';
import { ReverseChoicePanel } from './flashcards/ReverseChoicePanel';
import { FlashcardBackPanel, type FlashcardAuditChecks } from './flashcards/FlashcardBackPanel';
import type { UiTextMap } from '../../i18n';

export type { FlashcardStudyMode };

export interface FlashcardSprintProps {
  course: CourseData;
  unlockedSet: Set<string>;
  cardRecall: Record<string, CardRecallRecord>;
  flashcardStageByCard?: Record<string, FlashcardMasteryStage>;
  targetCardSignal?: { cardId: string; nonce: number } | null;
  locale: Locale;
  t: UiTextMap;
  onRecordCardRecall: (cardId: string, rating: SelfCheckConfidence) => void;
  onUpdateCardStage?: (cardId: string, nextStage: FlashcardMasteryStage) => void;
  onRecordMisconception?: (tag: MisconceptionTag, sourceId: string) => void;
  onAskAiCard?: (card: MathCard, prompt: string) => void;
}

export function FlashcardSprint({
  course,
  unlockedSet,
  cardRecall,
  flashcardStageByCard = {},
  targetCardSignal = null,
  locale,
  t,
  onRecordCardRecall,
  onUpdateCardStage,
  onRecordMisconception,
  onAskAiCard
}: FlashcardSprintProps) {
  const [selectedMode, setSelectedMode] = useState<FlashcardStudyMode>('smart');
  const [onlyDue, setOnlyDue] = useState<boolean>(true);
  const [catFilter, setCatFilter] = useState<'ALL' | 'axiom' | 'theorem'>('ALL');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [scratchDraft, setScratchDraft] = useState<string>('');
  const [filledBlanks, setFilledBlanks] = useState<Record<string, string>>({});
  const [activeBlankId, setActiveBlankId] = useState<string | null>(null);
  const [clozeChecked, setClozeChecked] = useState<boolean>(false);
  const [selectedReverseId, setSelectedReverseId] = useState<string | null>(null);
  const [bugPickedId, setBugPickedId] = useState<string | 'VALID' | null>(null);
  const [opTab, setOpTab] = useState<OperationalPromptTab>('opener');
  const [showBackOpToolkit, setShowBackOpToolkit] = useState<boolean>(false);
  const [showSymbols, setShowSymbols] = useState<boolean>(false);
  const [auditChecks, setAuditChecks] = useState<FlashcardAuditChecks>({
    quantifiers: false,
    preconditions: false,
    conclusion: false
  });

  const scratchRef = useRef<HTMLTextAreaElement | null>(null);

  const resetCardState = () => {
    setFlipped(false);
    setScratchDraft('');
    setFilledBlanks({});
    setActiveBlankId(null);
    setClozeChecked(false);
    setSelectedReverseId(null);
    setBugPickedId(null);
    setShowBackOpToolkit(false);
    setAuditChecks({ quantifiers: false, preconditions: false, conclusion: false });
  };

  // Reset deck selection and mid-card draft state when switching courses
  useEffect(() => {
    setSelectedCardId(null);
    resetCardState();
  }, [course.courseId]);

  // Honor explicit card deep-links from Today's Session
  const lastTargetCardNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!targetCardSignal || lastTargetCardNonceRef.current === targetCardSignal.nonce) return;
    lastTargetCardNonceRef.current = targetCardSignal.nonce;
    setSelectedMode('smart');
    setCatFilter('ALL');
    if (!isCardRecallDue(cardRecall[targetCardSignal.cardId])) {
      setOnlyDue(false);
    }
    setSelectedCardId(targetCardSignal.cardId);
    resetCardState();
  }, [targetCardSignal, cardRecall]);

  const deck = useMemo(() => {
    const eligible = course.cards.filter((c) => {
      if (c.category === 'auxiliary' || c.category === 'catalyst') return false;
      if (!unlockedSet.has(c.id)) return false;
      if (catFilter !== 'ALL' && c.category !== catFilter) return false;
      if (onlyDue && !isCardRecallDue(cardRecall[c.id])) return false;
      if (selectedMode === 'reverse' && !c.formulaLatex) return false;
      if (
        selectedMode === 'bug' &&
        (!c.formulaLatex || buildMutationDrill(c.id, c.formulaLatex, 0) === null)
      ) {
        return false;
      }
      if (
        selectedMode === 'operational' &&
        !c.operational &&
        !deriveAutoFormalNegation(c.formulaLatex)
      ) {
        return false;
      }
      return true;
    });
    return eligible.sort((a, b) => {
      if (selectedMode === 'operational') {
        const oa = a.operational ? 0 : 1;
        const ob = b.operational ? 0 : 1;
        if (oa !== ob) return oa - ob;
      }
      const ra = cardRecall[a.id]?.nextReviewAt ?? 0;
      const rb = cardRecall[b.id]?.nextReviewAt ?? 0;
      return ra - rb;
    });
  }, [course.cards, unlockedSet, catFilter, onlyDue, cardRecall, selectedMode]);

  const currentDeckPos = useMemo(() => {
    if (deck.length === 0) return -1;
    if (selectedCardId) {
      const idx = deck.findIndex((c) => c.id === selectedCardId);
      if (idx !== -1) return idx;
    }
    return 0;
  }, [deck, selectedCardId]);

  const currentCard: MathCard | null =
    currentDeckPos >= 0 ? deck[currentDeckPos] : null;
  const currentRec = currentCard ? cardRecall[currentCard.id] : undefined;

  const smartResolution = useMemo(() => {
    if (!currentCard) return null;
    const savedStage = flashcardStageByCard[currentCard.id] ?? 1;
    return resolveSmartSprintDrill(currentCard, savedStage);
  }, [currentCard, flashcardStageByCard]);

  // Concrete drill mode rendered right now (resolves 'smart' via L1..L5 ladder)
  const studyMode: Exclude<FlashcardStudyMode, 'smart'> =
    selectedMode === 'smart'
      ? smartResolution?.concreteMode ?? 'recall'
      : selectedMode;
  const setStudyMode = setSelectedMode;

  // Reset transient card UI whenever the active card changes (including external resets)
  useEffect(() => {
    resetCardState();
  }, [currentCard?.id]);

  const clozeDrill = useMemo(() => {
    if (!currentCard || studyMode !== 'cloze') return null;
    return buildClozeDrill(currentCard.id, currentCard.formulaLatex, currentRec?.streak ?? 0);
  }, [currentCard, studyMode, currentRec?.streak]);

  const mutationDrill = useMemo(() => {
    if (!currentCard || studyMode !== 'bug') return null;
    return buildMutationDrill(currentCard.id, currentCard.formulaLatex, currentRec?.streak ?? 0);
  }, [currentCard, studyMode, currentRec?.streak]);

  const autoNegation = useMemo(() => {
    if (!currentCard || currentCard.operational?.formalNegationLatex) return null;
    return deriveAutoFormalNegation(currentCard.formulaLatex);
  }, [currentCard]);

  const reverseChoices = useMemo(() => {
    if (!currentCard || studyMode !== 'reverse') return [];
    return buildReverseChoices(currentCard, course.cards, locale);
  }, [currentCard, studyMode, course.cards, locale]);

  const effectiveActiveBlankId = useMemo(() => {
    if (!clozeDrill || clozeDrill.blanks.length === 0) return null;
    if (activeBlankId && clozeDrill.blanks.some((b) => b.id === activeBlankId)) {
      return activeBlankId;
    }
    const firstEmpty = clozeDrill.blanks.find((b) => !filledBlanks[b.id]);
    return firstEmpty ? firstEmpty.id : clozeDrill.blanks[0].id;
  }, [clozeDrill, activeBlankId, filledBlanks]);

  const effectiveOpTab: OperationalPromptTab = useMemo(() => {
    if (!currentCard) return 'opener';
    const op = currentCard.operational;
    const hasOpenerOrTheoremCues = Boolean(
      op?.proofOpener ||
        op?.whenToApply ||
        (op?.hypothesisChecklist && op.hypothesisChecklist.length > 0) ||
        op?.typicalTrap
    );
    const hasNeg = Boolean(op?.formalNegationLatex || autoNegation);
    const hasBoundary = Boolean(op?.boundaryExample || op?.boundaryNonExample);
    if (opTab === 'opener' && hasOpenerOrTheoremCues) return 'opener';
    if (opTab === 'negation' && hasNeg) return 'negation';
    if (opTab === 'boundary' && hasBoundary) return 'boundary';
    if (hasOpenerOrTheoremCues) return 'opener';
    if (hasNeg) return 'negation';
    return 'boundary';
  }, [currentCard, opTab, autoNegation]);

  const handleRate = (rating: SelfCheckConfidence) => {
    if (!currentCard) return;
    // Choose the next card by ID BEFORE recording recall, so deck re-sorting never skips cards.
    const nextCardId =
      deck.length > 1 ? deck[(currentDeckPos + 1) % deck.length].id : null;
    if (selectedMode === 'smart') {
      const curStage = smartResolution?.stage ?? flashcardStageByCard[currentCard.id] ?? 1;
      const nextStage = computeNextFlashcardStage({
        currentStage: curStage,
        rating,
        prevStreak: currentRec?.streak ?? 0,
        card: currentCard
      });
      if (nextStage !== curStage) {
        onUpdateCardStage?.(currentCard.id, nextStage);
      }
    }
    if (rating === 'again') {
      onRecordMisconception?.(inferFlashcardMisconceptionTag(studyMode), currentCard.id);
    }
    onRecordCardRecall(currentCard.id, rating);
    resetCardState();
    setSelectedCardId(nextCardId);
  };

  const handleSelectChip = (latex: string) => {
    if (!clozeDrill || !effectiveActiveBlankId || flipped) return;
    playSlotClick('A');
    const nextFilled = { ...filledBlanks, [effectiveActiveBlankId]: latex };
    setFilledBlanks(nextFilled);
    setClozeChecked(false);
    const currentIdx = clozeDrill.blanks.findIndex((b) => b.id === effectiveActiveBlankId);
    const ordered = [
      ...clozeDrill.blanks.slice(currentIdx + 1),
      ...clozeDrill.blanks.slice(0, currentIdx + 1)
    ];
    const nextEmpty = ordered.find((b) => !nextFilled[b.id]);
    if (nextEmpty) {
      setActiveBlankId(nextEmpty.id);
    }
  };

  const handleClickBlank = (blankId: string) => {
    if (flipped) return;
    playSlotClick('B');
    if (filledBlanks[blankId] && activeBlankId === blankId) {
      const copy = { ...filledBlanks };
      delete copy[blankId];
      setFilledBlanks(copy);
      setClozeChecked(false);
    } else if (filledBlanks[blankId] && clozeChecked) {
      const copy = { ...filledBlanks };
      delete copy[blankId];
      setFilledBlanks(copy);
      setClozeChecked(false);
      setActiveBlankId(blankId);
    } else {
      setActiveBlankId(blankId);
    }
  };

  const handleCheckCloze = () => {
    if (!clozeDrill) return;
    setClozeChecked(true);
    const allCorrect = clozeDrill.blanks.every(
      (b) => normalizeLatexChip(filledBlanks[b.id] || '') === normalizeLatexChip(b.answer)
    );
    playExerciseResult(allCorrect, allCorrect ? 2 : 0);
    if (allCorrect) {
      setFlipped(true);
    }
  };

  const handleClearWrongBlanks = () => {
    if (!clozeDrill) return;
    const next: Record<string, string> = {};
    let firstCleared: string | null = null;
    for (const b of clozeDrill.blanks) {
      if (normalizeLatexChip(filledBlanks[b.id] || '') === normalizeLatexChip(b.answer)) {
        next[b.id] = filledBlanks[b.id];
      } else if (!firstCleared) {
        firstCleared = b.id;
      }
    }
    setFilledBlanks(next);
    setClozeChecked(false);
    if (firstCleared) setActiveBlankId(firstCleared);
  };

  const handlePickBugChoice = (choice: string | 'VALID') => {
    if (!mutationDrill || bugPickedId !== null) return;
    setBugPickedId(choice);
    const isCorrect =
      choice === 'VALID'
        ? mutationDrill.isValidStatement
        : mutationDrill.mutatedSegmentIds.includes(choice);
    playExerciseResult(isCorrect, isCorrect ? 2 : 0);
    setFlipped(true);
  };

  const handlePickReverseOption = (optionCardId: string, isCorrect: boolean) => {
    if (selectedReverseId !== null) return;
    setSelectedReverseId(optionCardId);
    playExerciseResult(isCorrect, isCorrect ? 2 : 0);
    setFlipped(true);
  };

  const handleInsertSymbol = (insert: string) => {
    const el = scratchRef.current;
    if (!el) {
      setScratchDraft((prev) => prev + insert);
      return;
    }
    const start = el.selectionStart ?? scratchDraft.length;
    const end = el.selectionEnd ?? scratchDraft.length;
    const next = scratchDraft.slice(0, start) + insert + scratchDraft.slice(end);
    setScratchDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + insert.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleCheckAttemptWithAi = (card: MathCard) => {
    if (!onAskAiCard || !scratchDraft.trim()) return;
    const txt = getCardText(card, locale);
    const taskDesc =
      studyMode === 'operational'
        ? effectiveOpTab === 'negation'
          ? 'formal negation'
          : effectiveOpTab === 'opener'
            ? 'proof opener'
            : 'boundary example / non-example'
        : 'formal statement';
    const canonical =
      studyMode === 'operational' && effectiveOpTab === 'negation'
        ? card.operational?.formalNegationLatex || autoNegation || card.formulaLatex || ''
        : card.formulaLatex || '';
    const prompt = [
      `Please check my flashcard attempt (${taskDesc}) for "${txt.title}" (${card.chapterRef}).`,
      canonical ? `Canonical LaTeX: $${canonical}$` : '',
      `My attempt: ${scratchDraft.trim()}`,
      'Tell me clearly what is mathematically accurate, whether any quantifier order, precondition, or inequality is missing or subtly wrong, and give one concrete tip to make it stick.'
    ]
      .filter(Boolean)
      .join('\n');
    onAskAiCard(card, prompt);
  };

  const totalEligible = useMemo(
    () =>
      course.cards.filter(
        (c) =>
          (c.category === 'axiom' || c.category === 'theorem') && unlockedSet.has(c.id)
      ).length,
    [course.cards, unlockedSet]
  );

  const dueCount = useMemo(
    () =>
      course.cards.filter(
        (c) =>
          (c.category === 'axiom' || c.category === 'theorem') &&
          unlockedSet.has(c.id) &&
          isCardRecallDue(cardRecall[c.id])
      ).length,
    [course.cards, unlockedSet, cardRecall]
  );

  const allClozeFilled =
    !!clozeDrill && clozeDrill.blanks.every((b) => Boolean(filledBlanks[b.id]));
  const allClozeCorrect =
    !!clozeDrill &&
    clozeChecked &&
    clozeDrill.blanks.every(
      (b) => normalizeLatexChip(filledBlanks[b.id] || '') === normalizeLatexChip(b.answer)
    );

  const scratchPreview = useMemo(() => formatScratchpadPreview(scratchDraft), [scratchDraft]);

  const modeTabs: Array<{
    id: FlashcardStudyMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'smart',
      label: t.flashcardModeSmart || 'Smart Sprint',
      icon: <Sparkles className="w-3.5 h-3.5" />
    },
    {
      id: 'cloze',
      label: t.flashcardModeCloze || 'Cloze Build',
      icon: <Puzzle className="w-3.5 h-3.5" />
    },
    {
      id: 'bug',
      label: t.flashcardModeBug || 'Spot the Bug',
      icon: <Bug className="w-3.5 h-3.5" />
    },
    {
      id: 'operational',
      label: t.flashcardModeOperational || 'Work With It',
      icon: <Wrench className="w-3.5 h-3.5" />
    },
    {
      id: 'reverse',
      label: t.flashcardModeReverse || 'Formula → Name',
      icon: <ArrowLeftRight className="w-3.5 h-3.5" />
    },
    {
      id: 'intuition',
      label: t.flashcardModeIntuition || 'Intuition → Formal',
      icon: <Lightbulb className="w-3.5 h-3.5" />
    },
    {
      id: 'recall',
      label: t.flashcardModeRecall || 'Free Recall',
      icon: <PenTool className="w-3.5 h-3.5" />
    }
  ];

  const renderClozeBuilder = () =>
    clozeDrill ? (
      <ClozeBuilderPanel
        clozeDrill={clozeDrill}
        filledBlanks={filledBlanks}
        effectiveActiveBlankId={effectiveActiveBlankId}
        clozeChecked={clozeChecked}
        allClozeFilled={allClozeFilled}
        allClozeCorrect={allClozeCorrect}
        flipped={flipped}
        t={t}
        onClickBlank={handleClickBlank}
        onSelectChip={handleSelectChip}
        onCheckCloze={handleCheckCloze}
        onClearWrongBlanks={handleClearWrongBlanks}
        onFlip={() => {
          playSlotClick('B');
          setFlipped(true);
        }}
      />
    ) : null;

  const renderBugDrill = () =>
    mutationDrill ? (
      <BugDrillPanel
        mutationDrill={mutationDrill}
        bugPickedId={bugPickedId}
        flipped={flipped}
        t={t}
        onPickBugChoice={handlePickBugChoice}
        onFlip={() => {
          playSlotClick('B');
          setFlipped(true);
        }}
      />
    ) : null;

  const renderScratchpad = (placeholderOverride?: string) => (
    <ScratchpadPanel
      scratchRef={scratchRef}
      scratchDraft={scratchDraft}
      scratchPreview={scratchPreview}
      showSymbols={showSymbols}
      placeholder={placeholderOverride}
      t={t}
      onToggleSymbols={() => setShowSymbols((s) => !s)}
      onInsertSymbol={handleInsertSymbol}
      onChangeDraft={setScratchDraft}
    />
  );

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Frameless Compact Controls Strip */}
      <div className="space-y-2">
        {/* Study Mode Selector */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl bg-subtle p-1 border border-line-subtle">
          {modeTabs.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={selectedMode === m.id}
              onClick={() => {
                setStudyMode(m.id);
                setSelectedCardId(null);
                resetCardState();
              }}
              className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                selectedMode === m.id
                  ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
              {m.id === 'smart' && selectedMode === 'smart' && smartResolution && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-brand/15 text-brand-text border border-brand/30">
                  L{smartResolution.stage}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Category & Due Filters (lightweight inline row) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'ALL', label: t.allCategories },
                { id: 'axiom', label: t.catAxiom },
                { id: 'theorem', label: t.catTheorem }
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCatFilter(c.id);
                  setSelectedCardId(null);
                  resetCardState();
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                  catFilter === c.id
                    ? 'bg-elevated text-ink font-semibold border-line'
                    : 'bg-surface text-ink-muted border-line-subtle hover:text-ink'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={onlyDue}
            onClick={() => {
              setOnlyDue((d) => !d);
              setSelectedCardId(null);
              resetCardState();
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1.5 ${
              onlyDue
                ? 'bg-danger/15 text-danger border-danger/35'
                : 'bg-surface text-ink-muted border-line-subtle hover:text-ink'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            <span>
              {t.onlyDueFilter} ({dueCount}/{totalEligible})
            </span>
          </button>
        </div>
      </div>

      {/* Flashcard Stage */}
      {!currentCard ? (
        <div className="rounded-2xl bg-surface border border-line-subtle p-8 text-center space-y-3">
          <Layers className="w-7 h-7 text-success mx-auto" />
          <div className="text-base font-semibold text-ink">{t.flashcardsAllCaughtUp}</div>
          <button
            type="button"
            onClick={() => setOnlyDue(false)}
            className="px-4 py-2 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-xs font-medium text-ink transition"
          >
            {t.flashcardsPracticeAll}
          </button>
        </div>
      ) : (
        (() => {
          const txt = getCardText(currentCard, locale);
          const rec = cardRecall[currentCard.id];
          const hideIdentity = (studyMode === 'reverse' || studyMode === 'intuition') && !flipped;
          const useClozeOnFront = studyMode === 'cloze' && Boolean(clozeDrill);
          const useBugOnFront = studyMode === 'bug' && Boolean(mutationDrill);
          const hasAnyOperational = Boolean(currentCard.operational || autoNegation);
          const accentStripe =
            currentCard.category === 'axiom'
              ? 'border-t-axiom/70'
              : currentCard.category === 'theorem'
              ? 'border-t-theorem/70'
              : 'border-t-brand/70';

          return (
            <motion.div
              key={`${currentCard.id}:${studyMode}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className={`rounded-2xl border border-line-subtle border-t-2 ${accentStripe} bg-surface p-5 sm:p-7 space-y-4 shadow-sm`}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <span className="font-mono font-medium text-ink-secondary">
                    {hideIdentity
                      ? currentCard.category === 'axiom'
                        ? t.catAxiom
                        : t.catTheorem
                      : currentCard.chapterRef}
                  </span>
                  {rec && rec.streak > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-success bg-success/10 border border-success/25 px-2 py-0.5 rounded-full">
                      <Flame className="w-3 h-3" />
                      <span>{rec.streak}</span>
                    </span>
                  )}
                </div>
                <span className="text-xs font-mono text-ink-muted">
                  {currentDeckPos + 1} / {deck.length}
                </span>
              </div>

              {/* FRONT CONTENT BY MODE */}
              {studyMode === 'bug' ? (
                <div className="space-y-3 py-1">
                  <h2 className="text-lg sm:text-2xl font-bold text-slate-100 leading-snug">
                    <MathText content={txt.title} />
                  </h2>
                  {useBugOnFront ? renderBugDrill() : renderScratchpad()}
                </div>
              ) : studyMode === 'operational' ? (
                <OperationalPromptCard
                  card={currentCard}
                  title={txt.title}
                  autoNegation={autoNegation}
                  effectiveOpTab={effectiveOpTab}
                  flipped={flipped}
                  t={t}
                  onSelectTab={setOpTab}
                  renderScratchpad={renderScratchpad}
                />
              ) : studyMode === 'reverse' ? (
                <ReverseChoicePanel
                  card={currentCard}
                  choices={reverseChoices}
                  selectedReverseId={selectedReverseId}
                  flipped={flipped}
                  t={t}
                  onPickOption={handlePickReverseOption}
                />
              ) : studyMode === 'intuition' ? (
                <div className="space-y-3 py-1">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-amber-300/90">
                    {t.flashcardIntuitionPrompt ||
                      'Translate this mathematical intuition into the exact formal statement:'}
                  </div>
                  <div className="rounded-xl bg-slate-950/80 border border-amber-400/35 p-4 text-sm sm:text-base text-slate-100 leading-relaxed">
                    <MathText content={txt.intuition} />
                  </div>
                  {!flipped && renderScratchpad()}
                </div>
              ) : studyMode === 'cloze' ? (
                <div className="space-y-3 py-1">
                  <h2 className="text-lg sm:text-2xl font-bold text-slate-100 leading-snug">
                    <MathText content={txt.title} />
                  </h2>
                  {useClozeOnFront ? renderClozeBuilder() : renderScratchpad()}
                </div>
              ) : (
                /* FREE RECALL MODE */
                <div className="space-y-3 py-1">
                  <div className="space-y-1.5">
                    <div className="text-[11px] uppercase tracking-wider font-bold text-amber-300/90">
                      {t.flashcardRecallPrompt}
                    </div>
                    <h2 className="text-lg sm:text-2xl font-bold text-slate-100 leading-snug">
                      <MathText content={txt.title} />
                    </h2>
                  </div>
                  {!flipped && renderScratchpad()}
                </div>
              )}

              {/* Flip Button (for modes without their own action bar on front) */}
              {!flipped && !useClozeOnFront && !useBugOnFront && (
                <button
                  type="button"
                  onClick={() => {
                    playSlotClick('B');
                    setFlipped(true);
                  }}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500/25 to-emerald-500/25 hover:from-amber-500/35 hover:to-emerald-500/35 border border-amber-400/50 text-amber-100 text-sm font-bold transition inline-flex items-center justify-center gap-2 active:scale-[0.99]"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>{t.flashcardFlipBtn}</span>
                </button>
              )}

              {/* BACK / REVEALED PANEL */}
              {flipped && (
                <FlashcardBackPanel
                  card={currentCard}
                  title={txt.title}
                  shortDesc={txt.shortDesc}
                  intuition={txt.intuition}
                  studyMode={studyMode}
                  autoNegation={autoNegation}
                  hasAnyOperational={hasAnyOperational}
                  scratchPreview={scratchPreview}
                  rec={rec}
                  auditChecks={auditChecks}
                  showBackOpToolkit={showBackOpToolkit}
                  hasAskAi={Boolean(onAskAiCard)}
                  locale={locale}
                  t={t}
                  onChangeAuditChecks={setAuditChecks}
                  onToggleBackOpToolkit={() => setShowBackOpToolkit((v) => !v)}
                  onCheckAttemptWithAi={() => handleCheckAttemptWithAi(currentCard)}
                  onRate={handleRate}
                />
              )}
            </motion.div>
          );
        })()
      )}
    </div>
  );
}
