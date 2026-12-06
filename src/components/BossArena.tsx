import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, ShieldOff } from 'lucide-react';
import type { BossHypothesis, CourseData, Locale, LocalizedCardText, MathCard, ProofBoss } from '../types';
import { MathText } from '../utils/math';
import { getCardText, getCategoryStyles, getLocalizedText, samePair } from '../utils/helpers';
import { playBossVictory, playFizzle, playPhaseAdvance, playSlotClick } from '../utils/sfx';
import { burstBossVictory } from '../utils/celebrate';
import { useWakeLock } from '../utils/pwa';

export interface BossArenaProps {
  boss: ProofBoss;
  course: CourseData;
  cardMap: Record<string, MathCard>;
  unlockedIds: Set<string>;
  isAlreadyDefeated: boolean;
  locale: Locale;
  t: Record<string, string>;
  onVictory: (bossId: string) => void;
  onBack: () => void;
  onAskAiBoss?: (prompt?: string) => void;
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
  onAskAiBoss
}: BossArenaProps) {
  const [extractedHypIds, setExtractedHypIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<1 | 2 | 3 | 4>(isAlreadyDefeated ? 4 : 1);
  const [slotA, setSlotA] = useState<string | null>(null);
  const [slotB, setSlotB] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<'A' | 'B' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success' | 'hint'; message: string; key: number } | null>(null);
  const [hintCardId, setHintCardId] = useState<string | null>(null);
  const [deckSearch, setDeckSearch] = useState<string>('');
  const canDrag = useMemo(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches,
    []
  );

  // Keep screen awake while actively battling a Proof Boss
  useWakeLock(phase < 4);

  // Reset arena state when switching bosses or when progress is reset while inside a defeated boss
  useEffect(() => {
    setExtractedHypIds([]);
    setPhase(isAlreadyDefeated ? 4 : 1);
    setSlotA(null);
    setSlotB(null);
    setFeedback(null);
    setHintCardId(null);
    setDeckSearch('');
  }, [boss.id, isAlreadyDefeated]);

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
      setFeedback(null);
      playPhaseAdvance();
    } else {
      playSlotClick('A');
    }
  };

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
          setFeedback({ type: 'error', message: t.bossWrongPhase2, key: Date.now() });
          setSlotA(null);
          setSlotB(null);
        }
      } else if (phase === 3) {
        if (samePair([idA, idB], boss.phase3Strike.inputs)) {
          setPhase(4);
          setSlotA(null);
          setSlotB(null);
          setHintCardId(null);
          setFeedback(null);
          playBossVictory();
          burstBossVictory();
          onVictory(boss.id);
        } else {
          playFizzle();
          setFeedback({ type: 'error', message: t.bossWrongPhase3, key: Date.now() });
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
      const targetPair =
        phase === 2 ? boss.phase2Target.inputs : boss.phase3Strike.inputs;
      const pick =
        slotA === targetPair[0] || slotB === targetPair[0]
          ? targetPair[1]
          : targetPair[0];
      setHintCardId(pick);
      setDeckSearch('');
      setFeedback({ type: 'hint', message: t.hintActive, key: Date.now() });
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

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 space-y-4 pb-12">
      {/* Arena Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-medium border border-slate-700 transition"
        >
          ← {t.backToBosses}
        </button>
        <div className="flex items-center gap-2">
          {onAskAiBoss && (
            <button
              onClick={() =>
                onAskAiBoss(
                  phase <= 3 ? `${t.aiQuickBossPhase} (Phase ${phase}/3)` : undefined
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/40 text-xs sm:text-sm font-semibold transition"
            >
              ✦ AI
            </button>
          )}
          {(phase === 2 || phase === 3) && (
            <button
              onClick={handleBossHint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-400/40 text-xs sm:text-sm font-semibold transition"
            >
              💡 {t.bossHint}
            </button>
          )}
          {phase === 4 && (
            <button
              onClick={() => {
                setExtractedHypIds([]);
                setPhase(1);
                setSlotA(null);
                setSlotB(null);
                setFeedback(null);
                setHintCardId(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs sm:text-sm font-medium transition"
            >
              ↻ {t.replayBoss}
            </button>
          )}
        </div>
      </div>

      {/* Boss Title & 3-Phase Progress */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-700/80 p-4 sm:p-5 space-y-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-block text-[11px] uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-400/35 mb-1.5">
              {tierLabel}
            </span>
            <h2 className="text-lg sm:text-2xl font-bold text-slate-100">
              <MathText content={getLocalizedText(boss.title, locale)} />
            </h2>
          </div>
          {phase === 4 && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
              ✓ {t.bossDefeated}
            </span>
          )}
        </div>

        {/* Boss Proof Shield Integrity Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-fuchsia-300">
              {phase === 4 ? <ShieldOff className="w-3.5 h-3.5 text-emerald-400" /> : <Shield className="w-3.5 h-3.5" />}
              <span>{t.bossShieldLabel}</span>
            </span>
            <span className="font-mono text-slate-400">
              {Math.max(0, 4 - phase)} / 3
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((seg) => {
              const intact = phase <= seg;
              return (
                <motion.div
                  key={`shield-${seg}`}
                  animate={{
                    opacity: intact ? 1 : 0.22,
                    scaleY: intact ? 1 : 0.65
                  }}
                  transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                  className={`h-2 rounded-full ${
                    intact
                      ? 'bg-gradient-to-r from-fuchsia-500 via-rose-400 to-amber-400 shadow-[0_0_10px_rgba(232,121,249,0.45)]'
                      : 'bg-slate-800'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* 3-Phase Stepper */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { num: 1, label: t.phase1Label },
            { num: 2, label: t.phase2Label },
            { num: 3, label: t.phase3Label }
          ].map((step) => {
            const done = phase > step.num;
            const active = phase === step.num;
            return (
              <div
                key={step.num}
                className={`rounded-lg px-2.5 py-2 border text-xs font-semibold transition ${
                  done
                    ? 'bg-emerald-950/40 border-emerald-500/45 text-emerald-300'
                    : active
                    ? 'bg-amber-950/35 border-amber-400/70 text-amber-200 shadow-md shadow-amber-500/10'
                    : 'bg-slate-950/50 border-slate-800 text-slate-500'
                }`}
              >
                <div className="truncate">{done ? '✓ ' : `${step.num}. `}{step.label}</div>
              </div>
            );
          })}
        </div>

        {/* Problem Statement */}
        <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-4 space-y-2">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
            {t.problemLabel}
          </div>
          <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
            <MathText content={getLocalizedText(boss.problemStatement, locale)} />
          </p>
        </div>

        {/* Phase 1 Interactive Hypothesis Extraction */}
        {phase === 1 && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs sm:text-sm text-amber-200/90 font-medium">{t.phase1Instruction}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {boss.phase1Hypotheses.map((hyp) => {
                const isExtracted = extractedHypIds.includes(hyp.cardId);
                return (
                  <button
                    key={hyp.id}
                    onClick={() => handleExtractHypothesis(hyp)}
                    disabled={isExtracted}
                    className={`text-left rounded-xl p-3.5 border transition ${
                      isExtracted
                        ? 'bg-emerald-950/30 border-emerald-500/50 text-emerald-200 cursor-default'
                        : 'bg-fuchsia-950/25 hover:bg-fuchsia-950/45 border-fuchsia-400/50 hover:border-fuchsia-300 text-slate-100 cursor-pointer shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                        {isExtracted ? `✓ ${t.extracted}` : `✦ ${t.clickToExtract}`}
                      </span>
                    </div>
                    <div className="text-sm font-medium">
                      <MathText content={getLocalizedText(hyp.text, locale)} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Phase 4: Victory Proof Skeleton */}
        {phase === 4 && (
          <div className="animate-pop rounded-xl bg-emerald-950/35 border border-emerald-500/50 p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xl">🏆</span>
              <div>
                <div className="text-base sm:text-lg font-bold text-emerald-300">{t.bossVictoryTitle}</div>
                <div className="text-xs text-emerald-200/80">{t.bossVictorySubtitle}</div>
              </div>
            </div>
            <div className="rounded-lg bg-slate-950/80 border border-emerald-500/25 p-4 text-sm sm:text-base text-slate-100 leading-relaxed space-y-2">
              <MathText content={getLocalizedText(boss.phase3Strike.victoryProofSkeleton, locale)} />
            </div>
          </div>
        )}
      </div>

      {/* Phase 2 & 3 Boss Synthesis Chamber */}
      {(phase === 2 || phase === 3) && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-900/95 border border-slate-700/80 p-4 space-y-3 shadow-xl">
            <p className="text-xs sm:text-sm text-amber-200 font-medium">
              {phase === 2 ? t.phase2Instruction : t.phase3Instruction}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2.5">
              {/* Slot A */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => slotA && setSlotA(null)}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && slotA) {
                    e.preventDefault();
                    setSlotA(null);
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot('A');
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverSlot(null);
                  const cid = e.dataTransfer.getData('text/plain');
                  if (cid && getAnyCard(cid) && isCardPlayableInArena(cid)) placeCardInSlot(cid, 'A');
                }}
                className={`min-h-[72px] rounded-xl border-2 border-dashed p-3 flex flex-col justify-center cursor-pointer transition ${
                  dragOverSlot === 'A'
                    ? 'border-amber-400 bg-amber-500/15'
                    : cardA
                    ? 'border-fuchsia-400/70 bg-slate-800/90'
                    : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 mb-0.5">
                  <span>{t.slotA}</span>
                  {cardA && <span className="text-slate-400">{t.tapToClear}</span>}
                </div>
                {cardA ? (
                  <div className="text-sm font-semibold text-slate-100">
                    <MathText content={getCardText(cardA, locale).title} />
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic">{t.tapOrDrop}</div>
                )}
              </div>

              <div className="text-center text-amber-400 font-bold text-xl select-none">+</div>

              {/* Slot B */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => slotB && setSlotB(null)}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && slotB) {
                    e.preventDefault();
                    setSlotB(null);
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot('B');
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverSlot(null);
                  const cid = e.dataTransfer.getData('text/plain');
                  if (cid && getAnyCard(cid) && isCardPlayableInArena(cid)) placeCardInSlot(cid, 'B');
                }}
                className={`min-h-[72px] rounded-xl border-2 border-dashed p-3 flex flex-col justify-center cursor-pointer transition ${
                  dragOverSlot === 'B'
                    ? 'border-amber-400 bg-amber-500/15'
                    : cardB
                    ? 'border-emerald-400/70 bg-slate-800/90'
                    : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 mb-0.5">
                  <span>{t.slotB}</span>
                  {cardB && <span className="text-slate-400">{t.tapToClear}</span>}
                </div>
                {cardB ? (
                  <div className="text-sm font-semibold text-slate-100">
                    <MathText content={getCardText(cardB, locale).title} />
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic">{t.tapOrDrop}</div>
                )}
              </div>
            </div>

            {/* Boss Feedback Banner */}
            {feedback && (
              <div
                key={feedback.key}
                className={`rounded-xl px-4 py-3 border text-xs sm:text-sm ${
                  feedback.type === 'error'
                    ? 'animate-shake bg-rose-950/45 border-rose-500/50 text-rose-200'
                    : feedback.type === 'success'
                    ? 'animate-pop bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                    : 'bg-amber-950/35 border-amber-400/50 text-amber-200'
                }`}
              >
                <MathText content={feedback.message} />
              </div>
            )}
          </div>

          {/* Boss Hand (Extracted Hypotheses & Forged Auxiliary) */}
          <div className="space-y-2">
            <h3 className="text-xs uppercase tracking-wider font-bold text-fuchsia-300">
              ❖ {t.extractedHand}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {bossHandCards.map((c) => {
                const styles = getCategoryStyles(c.category);
                const inSlot = slotA === c.id ? 'A' : slotB === c.id ? 'B' : null;
                const isHinted = hintCardId === c.id;
                return (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    draggable={canDrag}
                    onDragStart={canDrag ? (e) => e.dataTransfer.setData('text/plain', c.id) : undefined}
                    onClick={() => placeCardInSlot(c.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        placeCardInSlot(c.id);
                      }
                    }}
                    className={`math-card relative cursor-pointer rounded-xl border p-3 select-none ${styles.bg} ${styles.border} ${
                      isHinted ? 'hint-glow' : ''
                    } ${inSlot ? 'ring-2 ring-amber-400/90' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${styles.badge}`}>
                        {styles.icon} {c.chapterRef}
                      </span>
                      {inSlot && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-slate-950">
                          {inSlot}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-100 leading-snug">
                      <MathText content={getCardText(c, locale).title} />
                    </div>
                    {c.formulaLatex && (
                      <div className="mt-1.5 text-xs text-slate-300 overflow-x-auto">
                        <MathText content={`$${c.formulaLatex}$`} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Unlocked Course Grimoire for Boss Battle */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs uppercase tracking-wider font-bold text-slate-300">
                ★ {t.availableDeck}
              </h3>
              <input
                type="text"
                value={deckSearch}
                onChange={(e) => setDeckSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="w-full sm:w-64 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-base sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {availableDeckCards.map((c) => {
                const styles = getCategoryStyles(c.category);
                const inSlot = slotA === c.id ? 'A' : slotB === c.id ? 'B' : null;
                const isHinted = hintCardId === c.id;
                return (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    draggable={canDrag}
                    onDragStart={canDrag ? (e) => e.dataTransfer.setData('text/plain', c.id) : undefined}
                    onClick={() => placeCardInSlot(c.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        placeCardInSlot(c.id);
                      }
                    }}
                    className={`math-card relative cursor-pointer rounded-xl border p-3 select-none ${styles.bg} ${styles.border} ${
                      isHinted ? 'hint-glow' : ''
                    } ${inSlot ? 'ring-2 ring-amber-400/90' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${styles.badge}`}>
                        {styles.icon} {c.chapterRef}
                      </span>
                      {inSlot && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-slate-950">
                          {inSlot}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-100 leading-snug">
                      <MathText content={getCardText(c, locale).title} />
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                      <MathText content={getCardText(c, locale).shortDesc} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
