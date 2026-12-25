import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { CourseData, CourseProgressState, Locale, MathCard } from '../types';
import { MathText } from '../utils/math';
import { getCardText, getLocalizedText } from '../utils/helpers';
import { computeCourseMasterySummary, isExerciseMistake } from '../utils/mastery';
import { ModalShell } from './shared/ModalShell';

export interface StudySheetModalProps {
  isOpen: boolean;
  course: CourseData;
  cardMap: Record<string, MathCard>;
  progress: CourseProgressState;
  locale: Locale;
  t: Record<string, string>;
  onClose: () => void;
}

export function StudySheetModal({
  isOpen,
  course,
  cardMap,
  progress,
  locale,
  t,
  onClose
}: StudySheetModalProps) {
  const [scope, setScope] = useState<'weak' | 'full'>('weak');

  const summary = useMemo(
    () => computeCourseMasterySummary(course, progress),
    [course, progress]
  );

  const unlockedSet = useMemo(() => new Set(progress.unlockedIds), [progress.unlockedIds]);

  const sheetCards = useMemo(() => {
    const weakStageIds = new Set(
      summary.chapterStats
        .filter((ch) => ch.isUnlocked && ch.masteryPct < 75)
        .map((ch) => ch.stage.id)
    );
    const mistakeCardIds = new Set<string>();
    course.exercises.forEach((ex) => {
      if (isExerciseMistake(progress.exerciseMastery[ex.id])) {
        ex.relatedCardIds.forEach((cid) => mistakeCardIds.add(cid));
      }
    });

    return course.cards.filter((c) => {
      if (c.category === 'auxiliary') return false;
      if (!unlockedSet.has(c.id)) return false;
      if (scope === 'full') return true;
      if (mistakeCardIds.has(c.id)) return true;
      const stage = course.chapterStages.find(
        (s) => s.starterCardIds.includes(c.id) || s.theoremIds.includes(c.id)
      );
      return stage ? weakStageIds.has(stage.id) : false;
    });
  }, [course, summary.chapterStats, progress.exerciseMastery, unlockedSet, scope]);

  const isWeakFallback = scope === 'weak' && sheetCards.length === 0;
  const displayCards = sheetCards.length > 0
    ? sheetCards
    : course.cards.filter((c) => c.category !== 'auxiliary' && unlockedSet.has(c.id)).slice(0, 16);

  const visibleNearMisses = useMemo(() => {
    if (progress.sandboxMode) return course.nearMisses;
    return course.nearMisses.filter(
      (nm) => unlockedSet.has(nm.inputs[0]) && unlockedSet.has(nm.inputs[1])
    );
  }, [course.nearMisses, progress.sandboxMode, unlockedSet]);

  if (!isOpen) return null;

  return createPortal(
    <ModalShell
      open={isOpen}
      onClose={onClose}
      ariaLabel={t.studySheetTitle}
      backdropClassName="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:p-4"
      dialogClassName="print-modal-dialog w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden"
    >
        {/* Non-printed Modal Header */}
        <div className="no-print px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-950/90">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm sm:text-base font-bold text-slate-100">
              📄 {t.studySheetTitle}
            </h2>
            <div className="inline-flex rounded-lg bg-slate-900 p-0.5 border border-slate-800">
              <button
                onClick={() => setScope('weak')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                  scope === 'weak'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.studySheetWeakScope}
              </button>
              <button
                onClick={() => setScope('full')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                  scope === 'full'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.studySheetFullScope}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.studySheetPrintBtn}</span>
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable 2-Column Cheat Sheet Content */}
        <div className="print-sheet flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-slate-950/60">
          <div className="border-b border-slate-800 pb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-xl font-display font-bold text-slate-100">
                {getLocalizedText(course.title, locale)} — {t.studySheetTitle}
              </h1>
              <p className="text-xs text-slate-400">
                {scope === 'weak' ? t.studySheetWeakScope : t.studySheetFullScope} ·{' '}
                {displayCards.length} {t.studySheetCards} · {t.readinessGradeLabel}:{' '}
                {summary.swissGrade.toFixed(2)} / 6.00
              </p>
              {isWeakFallback && (
                <p className="mt-1 text-[11px] text-amber-300/90">
                  {t.studySheetFallbackNote}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-3">
            {displayCards.map((card) => {
              const txt = getCardText(card, locale);
              const catLabel =
                card.category === 'axiom'
                  ? t.catAxiom
                  : card.category === 'catalyst'
                  ? t.catCatalyst
                  : card.category === 'theorem'
                  ? t.catTheorem
                  : t.catAuxiliary;
              return (
                <div
                  key={card.id}
                  className="print-card rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-1.5 break-inside-avoid"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-amber-300">
                    <span>{card.chapterRef}</span>
                    <span className="uppercase text-slate-400">{catLabel || card.category}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-slate-100">
                    <MathText content={txt.title} />
                  </div>
                  {card.formulaLatex && (
                    <div className="text-xs text-slate-100 bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 overflow-x-auto">
                      <MathText content={`$$${card.formulaLatex}$$`} />
                    </div>
                  )}
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    <MathText content={txt.shortDesc} />
                  </p>
                </div>
              );
            })}
          </div>

          {visibleNearMisses.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <h2 className="text-xs uppercase tracking-wider font-bold text-rose-300">
                ⚡ {t.ceNearMissGalleryTitle}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-2.5">
                {visibleNearMisses.map((nm, idx) => (
                  <div
                    key={idx}
                    className="print-card rounded-xl bg-slate-900/80 border border-slate-800 p-2.5 text-[11px] text-slate-300 space-y-1 break-inside-avoid"
                  >
                    <div className="font-semibold text-amber-200">
                      <MathText
                        content={`${cardMap[nm.inputs[0]] ? getCardText(cardMap[nm.inputs[0]], locale).title : nm.inputs[0]} ✕ ${cardMap[nm.inputs[1]] ? getCardText(cardMap[nm.inputs[1]], locale).title : nm.inputs[1]}`}
                      />
                    </div>
                    <MathText content={getLocalizedText(nm.explanation, locale)} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
    </ModalShell>,
    document.body
  );
}
