import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, ShieldAlert } from 'lucide-react';
import type { CourseData, Locale, MathCard, MisconceptionTag } from '../../types';
import { MathText } from '../../utils/math';
import { getCardText, getLocalizedText } from '../../utils/helpers';
import { deterministicShuffle } from '../../utils/shuffle';
import { playDiscovery, playFizzle, playSlotClick } from '../../utils/sfx';

export interface CounterexampleLabProps {
  course: CourseData;
  cardMap: Record<string, MathCard>;
  solvedCounterexampleKeys: Set<string>;
  missedCounterexampleKeys?: Set<string>;
  targetDrillSignal?: { drillId: string; hypId?: string; nonce: number } | null;
  locale: Locale;
  t: Record<string, string>;
  onInspectCard: (cardId: string) => void;
  onSolveCounterexample: (key: string, xp: number, label: string) => void;
  onMissCounterexample?: (key: string, tag: MisconceptionTag, sourceId: string) => void;
}

export function CounterexampleLab({
  course,
  cardMap,
  solvedCounterexampleKeys,
  missedCounterexampleKeys,
  targetDrillSignal = null,
  locale,
  t,
  onInspectCard,
  onSolveCounterexample,
  onMissCounterexample
}: CounterexampleLabProps) {
  const drills = useMemo(() => course.counterexampleDrills ?? [], [course.counterexampleDrills]);

  const [selectedChapter, setSelectedChapter] = useState<string>('ALL');
  const [droppedByDrill, setDroppedByDrill] = useState<Record<string, string>>({});
  const [selectedOptByKey, setSelectedOptByKey] = useState<Record<string, string>>({});
  const [missedLocalKeys, setMissedLocalKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSelectedChapter('ALL');
    setDroppedByDrill({});
    setSelectedOptByKey({});
    setMissedLocalKeys({});
  }, [course.courseId]);

  const lastTargetDrillNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!targetDrillSignal || lastTargetDrillNonceRef.current === targetDrillSignal.nonce) return;
    lastTargetDrillNonceRef.current = targetDrillSignal.nonce;
    setSelectedChapter('ALL');
    if (targetDrillSignal.hypId) {
      setDroppedByDrill((prev) => ({
        ...prev,
        [targetDrillSignal.drillId]: targetDrillSignal.hypId!
      }));
    }
    const drillId = targetDrillSignal.drillId;
    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-drill-id="${CSS.escape ? CSS.escape(drillId) : drillId}"]`
      );
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [targetDrillSignal]);

  const { chapterRefs, chapterCounts } = useMemo(() => {
    const counts: Record<string, number> = Object.create(null);
    const list: string[] = [];
    for (const d of drills) {
      if (!counts[d.chapterRef]) {
        list.push(d.chapterRef);
      }
      counts[d.chapterRef] = (counts[d.chapterRef] || 0) + 1;
    }
    const sortRank = (ref: string) => (/^App\b/i.test(ref) ? 1 : 0);
    list.sort((a, b) => {
      const ra = sortRank(a);
      const rb = sortRank(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b, undefined, { numeric: true });
    });
    return { chapterRefs: list, chapterCounts: counts };
  }, [drills]);

  const visibleDrills = useMemo(
    () =>
      selectedChapter === 'ALL'
        ? drills
        : drills.filter((d) => d.chapterRef === selectedChapter),
    [drills, selectedChapter]
  );

  const solvedCountForCourse = useMemo(
    () =>
      drills.reduce(
        (sum, d) =>
          sum + d.hypotheses.filter((h) => solvedCounterexampleKeys.has(`${d.id}:${h.id}`)).length,
        0
      ),
    [drills, solvedCounterexampleKeys]
  );

  const handleSelectOption = (
    drillId: string,
    hypId: string,
    optId: string,
    isCorrect: boolean,
    misconceptionTag: MisconceptionTag = 'missing_hypothesis'
  ) => {
    const key = `${drillId}:${hypId}`;
    const alreadySolved = solvedCounterexampleKeys.has(key);
    const alreadyMissed = Boolean(missedLocalKeys[key] || missedCounterexampleKeys?.has(key));
    setSelectedOptByKey((prev) => ({ ...prev, [key]: optId }));
    if (isCorrect) {
      playDiscovery();
      if (!alreadySolved) {
        // Lock first-attempt XP: wrong first click forfeits the +15 XP reward
        const xpAward = alreadyMissed ? 0 : 15;
        const toast = alreadyMissed
          ? t.ceSolvedRetryToast || 'Counterexample verified (0 XP — retry after miss).'
          : t.ceSolvedToast;
        onSolveCounterexample(key, xpAward, toast);
      }
    } else {
      playFizzle();
      if (!alreadySolved) {
        setMissedLocalKeys((prev) => ({ ...prev, [key]: true }));
        onMissCounterexample?.(key, misconceptionTag, drillId);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-surface border border-line-subtle p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <ShieldAlert className="w-4 h-4 text-danger" />
            <span>{t.ceLabTitle}</span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted">{t.ceLabSubtitle}</p>
        </div>
        <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-subtle border border-line-subtle text-ink-secondary">
          {solvedCountForCourse} / {drills.reduce((sum, d) => sum + d.hypotheses.length, 0)}{' '}
          {t.solvedBadge}
        </span>
      </div>

      {/* Chapter Filter Pills */}
      {chapterRefs.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedChapter('ALL')}
            className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
              selectedChapter === 'ALL'
                ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                : 'bg-surface text-ink-muted border-line-subtle hover:text-ink'
            }`}
          >
            {t.allChapters} ({drills.length})
          </button>
          {chapterRefs.map((ch) => {
            const count = chapterCounts[ch] || 0;
            const active = selectedChapter === ch;
            return (
              <button
                key={ch}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedChapter(ch)}
                className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                  active
                    ? 'bg-elevated text-ink font-semibold border-line shadow-sm'
                    : 'bg-surface text-ink-secondary border-line-subtle hover:border-line hover:text-ink'
                }`}
              >
                {ch} <span className="font-mono text-ink-muted">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Drop-a-Hypothesis Drill Cards */}
      <div className="space-y-4">
        {visibleDrills.length === 0 && (
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-8 text-center text-sm text-slate-400">
            {t.noMatches}
          </div>
        )}
        {visibleDrills.map((drill) => {
          const activeHypId = droppedByDrill[drill.id] || drill.hypotheses[0]?.id;
          const activeHyp =
            drill.hypotheses.find((h) => h.id === activeHypId) || drill.hypotheses[0];
          const answerKey = activeHyp ? `${drill.id}:${activeHyp.id}` : '';
          const pickedId = selectedOptByKey[answerKey];
          const pickedOpt = activeHyp?.options.find((o) => o.id === pickedId);

          return (
            <div
              key={drill.id}
              data-drill-id={drill.id}
              className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                    {drill.chapterRef}
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    <MathText content={getLocalizedText(drill.theoremTitle, locale)} />
                  </h3>
                </div>
                {cardMap[drill.cardId] && (
                  <button
                    onClick={() => onInspectCard(drill.cardId)}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 transition"
                  >
                    {t.inspectBtn} →
                  </button>
                )}
              </div>

              <div className="rounded-xl bg-slate-950/90 border border-slate-700/85 px-4 py-3 text-sm sm:text-base text-slate-100 leading-relaxed">
                <MathText content={getLocalizedText(drill.theoremStatement, locale)} />
              </div>

              {/* Clickable Hypothesis Pills to Drop */}
              <div className="space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-rose-300/90">
                  ⚡ {t.ceDropPrompt}
                </div>
                <div className="flex flex-wrap gap-2">
                  {drill.hypotheses.map((hyp) => {
                    const isDropped = hyp.id === activeHyp?.id;
                    const isDone = solvedCounterexampleKeys.has(`${drill.id}:${hyp.id}`);
                    return (
                      <button
                        key={hyp.id}
                        type="button"
                        aria-pressed={isDropped}
                        onClick={() => {
                          playSlotClick('A');
                          setDroppedByDrill((prev) => ({ ...prev, [drill.id]: hyp.id }));
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition active:scale-95 ${
                          isDropped
                            ? 'bg-rose-500/20 text-rose-200 border-rose-400/70 line-through decoration-rose-400 decoration-2'
                            : isDone
                            ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-950/70 hover:bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        <MathText content={getLocalizedText(hyp.hypothesisLabel, locale)} />
                        {isDone && !isDropped ? ' ✓' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeHyp && (
                <div className="rounded-xl bg-slate-950/75 border border-slate-700/85 p-4 space-y-3">
                  <div className="text-sm sm:text-base font-semibold text-amber-200 leading-relaxed">
                    <MathText content={getLocalizedText(activeHyp.prompt, locale)} />
                  </div>
                  <div className="space-y-2">
                    {deterministicShuffle(activeHyp.options, `ce:${drill.id}:${activeHyp.id}`).map((opt) => {
                      const isSelected = pickedId === opt.id;
                      let cls =
                        'w-full text-left px-3.5 py-2.5 rounded-xl border text-sm sm:text-[15px] leading-relaxed transition ';
                      if (isSelected) {
                        cls += opt.isCorrect
                          ? 'bg-emerald-950/60 border-emerald-400 text-emerald-50'
                          : 'bg-rose-950/60 border-rose-400 text-rose-50';
                      } else {
                        cls +=
                          'bg-slate-900/90 hover:bg-slate-800 border-slate-700 hover:border-amber-400/60 text-slate-100';
                      }
                      return (
                        <button
                          key={opt.id}
                          onClick={() =>
                            handleSelectOption(
                              drill.id,
                              activeHyp.id,
                              opt.id,
                              opt.isCorrect,
                              activeHyp.misconceptionTag ?? 'missing_hypothesis'
                            )
                          }
                          className={cls}
                        >
                          <MathText content={getLocalizedText(opt.text, locale)} />
                        </button>
                      );
                    })}
                  </div>
                  {(missedLocalKeys[answerKey] || missedCounterexampleKeys?.has(answerKey)) && (
                    <div className="text-[11px] font-medium text-amber-300/90">
                      {t.ceXpLockedNotice ||
                        'First-attempt XP locked after a miss — study the explanation and log the right counterexample.'}
                    </div>
                  )}
                  {pickedOpt && (
                    <div
                      className={`rounded-lg px-3.5 py-2.5 text-sm leading-relaxed animate-pop border ${
                        pickedOpt.isCorrect
                          ? 'bg-emerald-950/50 border-emerald-400/50 text-emerald-100'
                          : 'bg-rose-950/50 border-rose-400/50 text-rose-100'
                      }`}
                    >
                      <MathText content={getLocalizedText(pickedOpt.explanation, locale)} />
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Existing Course Near-Miss Counterexamples Gallery */}
      {course.nearMisses.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-amber-300">
            <Flame className="w-4 h-4" />
            <span>
              {t.ceNearMissGalleryTitle} ({course.nearMisses.length})
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {course.nearMisses.map((nm, idx) => {
              const cA = cardMap[nm.inputs[0]];
              const cB = cardMap[nm.inputs[1]];
              return (
                <div
                  key={`${nm.inputs[0]}-${nm.inputs[1]}-${idx}`}
                  className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-200 border border-slate-700">
                      <MathText content={cA ? getCardText(cA, locale).title : nm.inputs[0]} />
                    </span>
                    <span className="text-rose-400 font-bold">✕</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-200 border border-slate-700">
                      <MathText content={cB ? getCardText(cB, locale).title : nm.inputs[1]} />
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <MathText content={getLocalizedText(nm.explanation, locale)} />
                  </p>
                  {nm.counterexampleLatex && (
                    <div className="rounded-lg bg-slate-950/90 border border-rose-500/25 px-2.5 py-1.5 text-xs text-rose-200 overflow-x-auto">
                      <MathText content={`$${nm.counterexampleLatex}$`} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
