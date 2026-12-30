import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Layers,
  Lightbulb,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import type {
  BossHypothesis,
  CourseData,
  LeanVerification,
  Locale,
  LocalizedCardText,
  MathCard,
  MisconceptionTag,
  ProofBoss
} from '../types';
import { MathText } from '../utils/math';
import { getCardText, getLocalizedText, samePair } from '../utils/helpers';
import { playBossVictory, playFizzle, playPhaseAdvance, playSlotClick } from '../utils/sfx';
import { burstBossVictory } from '../utils/celebrate';
import { deterministicShuffle } from '../utils/shuffle';
import { useWakeLock } from '../utils/pwa';
import { BossDeckCard } from './boss/BossDeckCard';
import { BossMobileDock } from './boss/BossMobileDock';
import { BossPhase1Panel } from './boss/BossPhase1Panel';
import { BossSynthesisSlots } from './boss/BossSynthesisSlots';
import { BossVictoryCard } from './boss/BossVictoryCard';
import type { UiTextMap } from '../i18n';

const LeanReceiptModal = lazy(() =>
  import('./exercises/LeanReceiptModal').then((m) => ({ default: m.LeanReceiptModal }))
);

export interface BossArenaProps {
  boss: ProofBoss;
  course: CourseData;
  cardMap: Record<string, MathCard>;
  unlockedIds: Set<string>;
  isAlreadyDefeated: boolean;
  locale: Locale;
  t: UiTextMap;
  onVictory: (bossId: string) => void;
  onBack: () => void;
  onAskAiBoss?: (prompt?: string) => void;
  onRecordMisconception?: (tag: MisconceptionTag, sourceId: string) => void;
}

export function BossArena({
  boss,
  course,
  cardMap,
  unlockedIds,
  isAlreadyDefeated,
  locale,
  t,
  onVictory,
  onBack,
  onAskAiBoss,
  onRecordMisconception
}: BossArenaProps) {
  const [extractedHypIds, setExtractedHypIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<1 | 2 | 3 | 4>(isAlreadyDefeated ? 4 : 1);
  const [integrity, setIntegrity] = useState<number>(5);
  const [phaseHintTier, setPhaseHintTier] = useState<number>(0);
  const [rejectedDistractorIds, setRejectedDistractorIds] = useState<string[]>([]);
  const [auditCompleted, setAuditCompleted] = useState<boolean>(
    isAlreadyDefeated || !(boss.phase4Audit && boss.phase4Audit.length > 0)
  );
  const [slotA, setSlotA] = useState<string | null>(null);
  const [slotB, setSlotB] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<'A' | 'B' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success' | 'hint'; message: string; key: number } | null>(null);
  const [hintCardId, setHintCardId] = useState<string | null>(null);
  const [deckSearch, setDeckSearch] = useState<string>('');
  const [activeLeanReceipt, setActiveLeanReceipt] = useState<LeanVerification | null>(null);
  const canDrag = useMemo(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches,
    []
  );

  // Keep screen awake while actively battling a Proof Boss
  useWakeLock(phase < 4);

  // Reset arena state when switching bosses or when progress is reset (true -> false),
  // WITHOUT wiping Proof Integrity when `isAlreadyDefeated` flips false -> true on first victory.
  const prevBossIdRef = useRef<string>(boss.id);
  const prevDefeatedRef = useRef<boolean>(isAlreadyDefeated);
  useEffect(() => {
    const bossChanged = prevBossIdRef.current !== boss.id;
    const progressWasReset = prevDefeatedRef.current && !isAlreadyDefeated;
    prevBossIdRef.current = boss.id;
    prevDefeatedRef.current = isAlreadyDefeated;
    if (!bossChanged && !progressWasReset) return;
    setExtractedHypIds([]);
    setPhase(isAlreadyDefeated ? 4 : 1);
    setIntegrity(5);
    setPhaseHintTier(0);
    setRejectedDistractorIds([]);
    setAuditCompleted(isAlreadyDefeated || !(boss.phase4Audit && boss.phase4Audit.length > 0));
    setSlotA(null);
    setSlotB(null);
    setFeedback(null);
    setHintCardId(null);
    setDeckSearch('');
  }, [boss.id, boss.phase4Audit, isAlreadyDefeated]);

  // Build temporary raw hypothesis cards
  const hypothesisCardMap = useMemo(() => {
    const map: Record<string, MathCard> = {};
    boss.phase1Hypotheses.forEach((h, idx) => {
      const deHyp = getLocalizedText(h.text, 'de');
      const text: LocalizedCardText = {
        de: { title: deHyp, shortDesc: 'Extrahierte Hypothese', intuition: deHyp }
      };
      if (h.text.en) {
        text.en = { title: h.text.en, shortDesc: 'Extracted Hypothesis', intuition: h.text.en };
      }
      if (h.text.fr) {
        text.fr = { title: h.text.fr, shortDesc: 'Hypothèse extraite', intuition: h.text.fr };
      }
      if (h.text.it) {
        text.it = { title: h.text.it, shortDesc: 'Ipotesi estratta', intuition: h.text.it };
      }
      map[h.cardId] = {
        id: h.cardId,
        chapterRef: `H${idx + 1}`,
        category: 'auxiliary',
        isStarter: false,
        text
      };
    });
    return map;
  }, [boss]);

  const getAnyCard = useCallback(
    (id: string): MathCard | undefined => {
      return hypothesisCardMap[id] || cardMap[id];
    },
    [hypothesisCardMap, cardMap]
  );

  const handleExtractHypothesis = (hyp: BossHypothesis) => {
    if (phase !== 1) return;
    if (extractedHypIds.includes(hyp.cardId)) return;
    const next = [...extractedHypIds, hyp.cardId];
    setExtractedHypIds(next);
    if (next.length === boss.phase1Hypotheses.length) {
      setPhase(2);
      setPhaseHintTier(0);
      setFeedback(null);
      playPhaseAdvance();
    } else {
      playSlotClick('A');
    }
  };

  const handleRejectDistractor = (distId: string, reason: string, tag?: MisconceptionTag) => {
    if (phase !== 1 || rejectedDistractorIds.includes(distId)) return;
    playFizzle();
    setRejectedDistractorIds((prev) => [...prev, distId]);
    setIntegrity((v) => Math.max(1, v - 1));
    setFeedback({ type: 'error', message: reason, key: Date.now() });
    if (tag) {
      onRecordMisconception?.(tag, boss.id);
    }
  };

  const phase1Items = useMemo(() => {
    const valid = boss.phase1Hypotheses.map((h) => ({ kind: 'valid' as const, id: h.id, hyp: h }));
    const distractors = (boss.phase1Distractors ?? []).map((d) => ({
      kind: 'distractor' as const,
      id: d.id,
      dist: d
    }));
    return deterministicShuffle([...valid, ...distractors], `boss_p1:${boss.id}`);
  }, [boss.id, boss.phase1Hypotheses, boss.phase1Distractors]);

  const evaluateBossPair = useCallback(
    (idA: string, idB: string) => {
      if (idA === idB) {
        playFizzle();
        setFeedback({ type: 'error', message: t.selfCombineError, key: Date.now() });
        setSlotA(null);
        setSlotB(null);
        return;
      }

      if (phase === 2) {
        if (samePair([idA, idB], boss.phase2Target.inputs)) {
          setPhase(3);
          setPhaseHintTier(0);
          setSlotA(boss.phase2Target.auxiliaryCardId);
          setSlotB(null);
          setHintCardId(null);
          playPhaseAdvance();
          setFeedback({
            type: 'success',
            message: `${t.phase2Success} ${getLocalizedText(boss.phase2Target.explanation, locale)}`,
            key: Date.now()
          });
        } else {
          playFizzle();
          setIntegrity((v) => Math.max(1, v - 1));
          const targetSet = new Set(boss.phase2Target.inputs);
          const matchCount = (targetSet.has(idA) ? 1 : 0) + (targetSet.has(idB) ? 1 : 0);
          const partialNote =
            matchCount === 1
              ? ` (${t.bossOneCardMatches || '1/2 cards belong in this step!'})`
              : '';
          setFeedback({
            type: 'error',
            message: `${t.bossWrongPhase2}${partialNote}`,
            key: Date.now()
          });
          setSlotA(null);
          setSlotB(null);
        }
      } else if (phase === 3) {
        if (samePair([idA, idB], boss.phase3Strike.inputs)) {
          const hasAudit = Boolean(boss.phase4Audit && boss.phase4Audit.length > 0);
          setPhase(4);
          setPhaseHintTier(0);
          setSlotA(null);
          setSlotB(null);
          setHintCardId(null);
          setFeedback(null);
          if (hasAudit) {
            setAuditCompleted(false);
            playPhaseAdvance();
          } else {
            setAuditCompleted(true);
            playBossVictory();
            burstBossVictory();
            onVictory(boss.id);
          }
        } else {
          playFizzle();
          setIntegrity((v) => Math.max(1, v - 1));
          setFeedback({ type: 'error', message: t.bossWrongPhase3, key: Date.now() });
          setSlotA(null);
          setSlotB(null);
        }
      }
    },
    [phase, boss, locale, t, onVictory]
  );

  const placeCardInSlot = (cardId: string, preferred?: 'A' | 'B') => {
    if (phase !== 2 && phase !== 3) return;
    if (preferred === 'A') {
      if (slotB) {
        playSlotClick('B');
        evaluateBossPair(cardId, slotB);
      } else {
        playSlotClick('A');
        setSlotA(cardId);
      }
      return;
    }
    if (preferred === 'B') {
      if (slotA) {
        playSlotClick('B');
        evaluateBossPair(slotA, cardId);
      } else {
        playSlotClick('B');
        setSlotB(cardId);
      }
      return;
    }
    // Tap-to-slot auto-placement
    if (slotA === cardId) {
      setSlotA(null);
      return;
    }
    if (slotB === cardId) {
      setSlotB(null);
      return;
    }
    if (!slotA) {
      playSlotClick('A');
      setSlotA(cardId);
    } else if (!slotB) {
      playSlotClick('B');
      evaluateBossPair(slotA, cardId);
    } else {
      playSlotClick('A');
      setSlotA(cardId);
      setSlotB(null);
    }
  };

  const isCardPlayableInArena = useCallback(
    (id: string): boolean => {
      if (extractedHypIds.includes(id)) return true;
      if (phase >= 3 && id === boss.phase2Target.auxiliaryCardId) return true;
      return unlockedIds.has(id) && Boolean(cardMap[id]);
    },
    [extractedHypIds, phase, boss.phase2Target.auxiliaryCardId, unlockedIds, cardMap]
  );

  const handleBossHint = () => {
    if (phase === 2 || phase === 3) {
      const authoredHints = phase === 2 ? boss.phase2Hints : boss.phase3Hints;
      if (authoredHints && authoredHints.length > 0 && phaseHintTier < authoredHints.length) {
        const nextTier = phaseHintTier + 1;
        setPhaseHintTier(nextTier);
        setFeedback({
          type: 'hint',
          message: getLocalizedText(authoredHints[nextTier - 1], locale),
          key: Date.now()
        });
        // Only highlight a specific card on the final tier if authored hints exist
        if (nextTier < authoredHints.length) {
          return;
        }
      }
      const targetPair =
        phase === 2 ? boss.phase2Target.inputs : boss.phase3Strike.inputs;
      const pick =
        slotA === targetPair[0] || slotB === targetPair[0]
          ? targetPair[1]
          : targetPair[0];
      setHintCardId(pick);
      setDeckSearch('');
      if (!authoredHints || authoredHints.length === 0) {
        setFeedback({ type: 'hint', message: t.hintActive, key: Date.now() });
      }
    }
  };

  const bossHandCards = useMemo(() => {
    const list: MathCard[] = [];
    extractedHypIds.forEach((cid) => {
      const c = hypothesisCardMap[cid];
      if (c) list.push(c);
    });
    if (phase >= 3) {
      const aux = cardMap[boss.phase2Target.auxiliaryCardId];
      if (aux) list.push(aux);
    }
    return list;
  }, [extractedHypIds, hypothesisCardMap, phase, cardMap, boss]);

  const availableDeckCards = useMemo(() => {
    const q = deckSearch.trim().toLowerCase();
    return course.cards.filter((c) => {
      if (c.category === 'auxiliary') return false;
      if (!unlockedIds.has(c.id)) return false;
      if (!q) return true;
      const txt = getCardText(c, locale);
      return (
        txt.title.toLowerCase().includes(q) ||
        txt.shortDesc.toLowerCase().includes(q) ||
        c.chapterRef.toLowerCase().includes(q)
      );
    });
  }, [course.cards, unlockedIds, deckSearch, locale]);

  const tierLabel =
    boss.tier === 1 ? t.tier1 : boss.tier === 2 ? t.tier2 : boss.tier === 3 ? t.tier3 : t.tier4;

  const cardA = slotA ? getAnyCard(slotA) : null;
  const cardB = slotB ? getAnyCard(slotB) : null;

  const hasPhase4Audit = Boolean(boss.phase4Audit && boss.phase4Audit.length > 0);
  const totalPhases = hasPhase4Audit ? 4 : 3;

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-4 space-y-4 pb-24 md:pb-12">
      {/* Arena Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-elevated text-ink-secondary hover:text-ink text-xs font-medium border border-line-subtle transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.backToBosses}</span>
        </button>
        <div className="flex items-center gap-2">
          {onAskAiBoss && (
            <button
              type="button"
              onClick={() =>
                onAskAiBoss(
                  phase < 4 || !auditCompleted
                    ? `${t.aiQuickBossPhase} (Phase ${phase}/${totalPhases})`
                    : undefined
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-elevated text-ink-secondary hover:text-ink border border-line-subtle text-xs font-medium transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-axiom" />
              <span>AI</span>
            </button>
          )}
          {(phase === 2 || phase === 3) && (
            <button
              type="button"
              onClick={handleBossHint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-elevated text-brand-text border border-line-subtle text-xs font-medium transition"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{t.bossHint}</span>
            </button>
          )}
          {phase === 4 && (
            <button
              type="button"
              onClick={() => {
                setExtractedHypIds([]);
                setPhase(1);
                setIntegrity(5);
                setPhaseHintTier(0);
                setRejectedDistractorIds([]);
                setAuditCompleted(!(boss.phase4Audit && boss.phase4Audit.length > 0));
                setSlotA(null);
                setSlotB(null);
                setFeedback(null);
                setHintCardId(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-elevated text-ink-secondary hover:text-ink border border-line-subtle text-xs font-medium transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.replayBoss}</span>
            </button>
          )}
        </div>
      </div>

      {/* Boss Title & Unified 3-Phase Progress + Proof Integrity Meter */}
      <div className="rounded-2xl bg-surface border border-line-subtle p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-ink-muted">
              {tierLabel}
            </span>
            <h2 className="text-lg sm:text-xl font-semibold text-ink leading-snug">
              <MathText content={getLocalizedText(boss.title, locale)} />
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {/* Proof Integrity Shield Bar */}
            <div
              title={t.bossIntegrityLabel || 'Proof Integrity'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-subtle border border-line-subtle text-[11px] font-mono text-ink-secondary"
            >
              <ShieldCheck
                className={`w-3.5 h-3.5 ${
                  integrity >= 4
                    ? 'text-success'
                    : integrity >= 2
                    ? 'text-brand'
                    : 'text-danger'
                }`}
              />
              <span>{integrity}/5</span>
            </div>
            {phase === 4 && auditCompleted && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success/15 text-success border border-success/35">
                <Check className="w-3.5 h-3.5" />
                <span>{t.bossDefeated}</span>
              </span>
            )}
          </div>
        </div>

        {/* Single Unified Phase Progress Stepper (3-phase or 4-phase with Proof Audit) */}
        <div className={`grid gap-2 ${hasPhase4Audit ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
          {[
            { num: 1, label: t.phase1Label },
            { num: 2, label: t.phase2Label },
            { num: 3, label: t.phase3Label },
            ...(hasPhase4Audit
              ? [{ num: 4, label: t.bossAuditStepLabel || 'Proof Audit' }]
              : [])
          ].map((step) => {
            const done = step.num === 4 ? phase === 4 && auditCompleted : phase > step.num;
            const active = step.num === 4 ? phase === 4 && !auditCompleted : phase === step.num;
            return (
              <div
                key={step.num}
                className={`rounded-xl px-3 py-2 border text-xs transition space-y-1.5 ${
                  done
                    ? 'bg-success/10 border-success/35 text-success font-medium'
                    : active
                    ? 'bg-elevated border-line-strong text-ink font-semibold'
                    : 'bg-subtle/60 border-line-subtle text-ink-muted'
                }`}
              >
                <div className="h-1 rounded-full overflow-hidden bg-line-subtle/80">
                  <div
                    className={`h-full transition-all duration-300 ${
                      done ? 'w-full bg-success' : active ? 'w-1/2 bg-brand' : 'w-0'
                    }`}
                  />
                </div>
                <div className="flex items-center gap-1.5 truncate">
                  {done ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <span className="font-mono text-[11px]">{step.num}.</span>
                  )}
                  <span className="truncate">{step.label}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Problem Statement */}
        <div className="rounded-xl bg-subtle/80 border border-line-subtle p-4 space-y-1.5">
          <div className="text-[11px] font-medium text-ink-muted">
            {t.problemLabel}
          </div>
          <p className="text-sm sm:text-[15px] text-ink leading-relaxed">
            <MathText content={getLocalizedText(boss.problemStatement, locale)} />
          </p>
        </div>

        {/* Phase 1 Interactive Hypothesis Extraction (with optional distractors) */}
        {phase === 1 && (
          <BossPhase1Panel
            items={phase1Items}
            extractedHypIds={extractedHypIds}
            rejectedDistractorIds={rejectedDistractorIds}
            feedback={feedback}
            locale={locale}
            t={t}
            onExtract={handleExtractHypothesis}
            onRejectDistractor={handleRejectDistractor}
          />
        )}

        {/* Phase 4: Interactive Final Proof Audit + Victory Proof Skeleton */}
        {phase === 4 && (
          <BossVictoryCard
            boss={boss}
            integrity={integrity}
            auditCompleted={auditCompleted}
            locale={locale}
            t={t}
            onAuditMistake={(tag) => {
              setIntegrity((v) => Math.max(1, v - 1));
              if (tag) onRecordMisconception?.(tag, boss.id);
            }}
            onAuditAllPassed={() => {
              setAuditCompleted(true);
              playBossVictory();
              burstBossVictory();
              onVictory(boss.id);
            }}
          />
        )}
      </div>

      {/* Phase 2 & 3 Boss Synthesis Chamber */}
      {(phase === 2 || phase === 3) && (
        <div className="space-y-4">
          <BossSynthesisSlots
            phase={phase}
            cardA={cardA ?? null}
            cardB={cardB ?? null}
            slotA={slotA}
            slotB={slotB}
            dragOverSlot={dragOverSlot}
            feedback={feedback}
            locale={locale}
            t={t}
            onClearA={() => setSlotA(null)}
            onClearB={() => setSlotB(null)}
            onSetDragOver={setDragOverSlot}
            onDropCard={(cid, slot) => {
              if (getAnyCard(cid) && isCardPlayableInArena(cid)) placeCardInSlot(cid, slot);
            }}
          />

          {/* Boss Hand (Extracted Hypotheses & Forged Auxiliary) */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-ink-secondary inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-auxiliary" />
              <span>{t.extractedHand}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {bossHandCards.map((c) => (
                <BossDeckCard
                  key={c.id}
                  card={c}
                  inSlot={slotA === c.id ? 'A' : slotB === c.id ? 'B' : null}
                  isHinted={hintCardId === c.id}
                  canDrag={canDrag}
                  showFormula
                  locale={locale}
                  onPlace={placeCardInSlot}
                />
              ))}
            </div>
          </div>

          {/* Unlocked Course Grimoire for Boss Battle */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink-secondary inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-theorem" />
                <span>{t.availableDeck}</span>
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={deckSearch}
                  onChange={(e) => setDeckSearch(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchPlaceholder}
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-surface border border-line-subtle text-base sm:text-xs text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
                />
                {deckSearch && (
                  <button
                    type="button"
                    onClick={() => setDeckSearch('')}
                    aria-label={t.close}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {availableDeckCards.map((c) => (
                <BossDeckCard
                  key={c.id}
                  card={c}
                  inSlot={slotA === c.id ? 'A' : slotB === c.id ? 'B' : null}
                  isHinted={hintCardId === c.id}
                  canDrag={canDrag}
                  locale={locale}
                  onPlace={placeCardInSlot}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sticky mobile synthesis dock during Phase 2/3 so Slot A/B stay visible while scrolling deck */}
      {(phase === 2 || phase === 3) && (
        <BossMobileDock
          cardA={cardA}
          cardB={cardB}
          slotA={slotA}
          slotB={slotB}
          locale={locale}
          t={t}
          onClearA={() => setSlotA(null)}
          onClearB={() => setSlotB(null)}
          onClearBoth={() => {
            setSlotA(null);
            setSlotB(null);
          }}
        />
      )}

      {boss.verification && phase === 4 && auditCompleted && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setActiveLeanReceipt(boss.verification!)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-medium transition"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t.leanVerifiedBadge}</span>
          </button>
        </div>
      )}

      {activeLeanReceipt && (
        <Suspense fallback={null}>
          <LeanReceiptModal
            receipt={activeLeanReceipt}
            t={t}
            onClose={() => setActiveLeanReceipt(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
