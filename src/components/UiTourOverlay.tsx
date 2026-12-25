import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, MapPin, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { AppView } from './TopNavBar';

export interface UiTourStep {
  id: string;
  selector: string;
  requiredView?: AppView;
  titleKey: string;
  bodyKey: string;
}

export const UI_TOUR_STEPS: UiTourStep[] = [
  {
    id: 'course',
    selector: '[data-tour="course-switcher"]',
    titleKey: 'tourStepCourseTitle',
    bodyKey: 'tourStepCourseBody'
  },
  {
    id: 'atelier',
    selector: '[data-tour="atelier-workbench"], [data-tour="atelier-workbench-mobile"]',
    requiredView: 'atelier',
    titleKey: 'tourStepAtelierTitle',
    bodyKey: 'tourStepAtelierBody'
  },
  {
    id: 'constellation',
    selector: '[data-tour="nav-constellation"]',
    titleKey: 'tourStepConstellationTitle',
    bodyKey: 'tourStepConstellationBody'
  },
  {
    id: 'exercises',
    selector: '[data-tour="nav-exercises"]',
    titleKey: 'tourStepExercisesTitle',
    bodyKey: 'tourStepExercisesBody'
  },
  {
    id: 'bosses',
    selector: '[data-tour="nav-bosses"]',
    titleKey: 'tourStepBossesTitle',
    bodyKey: 'tourStepBossesBody'
  },
  {
    id: 'progress',
    selector: '[data-tour="nav-progress"]',
    titleKey: 'tourStepProgressTitle',
    bodyKey: 'tourStepProgressBody'
  },
  {
    id: 'helpers',
    selector: '[data-tour="header-helpers"]',
    titleKey: 'tourStepHelpersTitle',
    bodyKey: 'tourStepHelpersBody'
  },
  {
    id: 'settings',
    selector: '[data-tour="header-settings"]',
    titleKey: 'tourStepSettingsTitle',
    bodyKey: 'tourStepSettingsBody'
  }
];

export interface UiTourOverlayProps {
  isActive: boolean;
  view: AppView;
  t: Record<string, string>;
  onSelectView: (view: AppView) => void;
  onFinish: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findFirstVisibleTarget(selector: string): HTMLElement | null {
  const candidates = document.querySelectorAll(selector);
  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i] as HTMLElement;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

export function UiTourOverlay({
  isActive,
  view,
  t,
  onSelectView,
  onFinish
}: UiTourOverlayProps) {
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768
  }));
  const [cardHeight, setCardHeight] = useState<number>(210);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const step = UI_TOUR_STEPS[stepIdx] || UI_TOUR_STEPS[0];

  // Reset cleanly on close so re-opening starts at step 0 without flashing a stale step
  useEffect(() => {
    if (!isActive) {
      setStepIdx(0);
      setRect(null);
    }
  }, [isActive]);

  // Ensure required view is active for the current step
  useEffect(() => {
    if (!isActive || !step.requiredView) return;
    if (view !== step.requiredView) {
      onSelectView(step.requiredView);
    }
  }, [isActive, step, view, onSelectView]);

  const measureTarget = useCallback(
    (allowScrollIntoView = false) => {
      if (!isActive) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });

      const el = findFirstVisibleTarget(step.selector);
      if (!el) {
        setRect(null);
        return;
      }

      if (allowScrollIntoView) {
        const pre = el.getBoundingClientRect();
        const isOutHoriz = pre.left < 4 || pre.right > vw - 4;
        const isOutVert = pre.top < 4 || pre.bottom > vh - 4;
        if (isOutHoriz || isOutVert) {
          el.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
        }
      }

      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return;
      }

      const pad = 5;
      const left = Math.max(4, Math.min(vw - 24, r.left - pad));
      const top = Math.max(4, Math.min(vh - 24, r.top - pad));
      const right = Math.min(vw - 4, r.right + pad);
      const bottom = Math.min(vh - 4, r.bottom + pad);
      setRect({
        top,
        left,
        width: Math.max(16, right - left),
        height: Math.max(16, bottom - top)
      });
    },
    [isActive, step]
  );

  useEffect(() => {
    if (!isActive) return;
    measureTarget(true);
    const timer = window.setTimeout(() => measureTarget(true), 120);
    let rafId: number | null = null;
    const onResizeOrScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measureTarget(false);
      });
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.clearTimeout(timer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [isActive, stepIdx, view, measureTarget]);

  // Keep desktop popover height accurate after step content changes
  useEffect(() => {
    if (!isActive || !cardRef.current) return;
    const h = cardRef.current.offsetHeight;
    if (h > 0) setCardHeight(h);
  }, [isActive, stepIdx, viewport.w]);

  const handleNext = useCallback(() => {
    if (stepIdx < UI_TOUR_STEPS.length - 1) {
      setStepIdx((i) => i + 1);
    } else {
      onFinish();
    }
  }, [stepIdx, onFinish]);

  const handlePrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onFinish();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'Enter') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isActive, onFinish, handleNext, handlePrev]);

  useFocusTrap(cardRef, isActive);

  if (!isActive) return null;

  const isMobile = viewport.w < 768;
  const isLast = stepIdx === UI_TOUR_STEPS.length - 1;

  // Mobile (<768px, matching AtelierView's fixed bottom dock): dock sheet opposite the spotlight.
  // Desktop (>=768px): anchored popover above/below spotlight using actual card height.
  let cardStyle: React.CSSProperties;
  let cardPosClass = '';

  if (isMobile) {
    const spotlightInLowerHalf = rect ? rect.top + rect.height / 2 > viewport.h * 0.55 : false;
    cardPosClass = spotlightInLowerHalf
      ? 'fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))]'
      : 'fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))]';
    cardStyle = {};
  } else if (rect) {
    const cardWidth = Math.min(360, viewport.w - 24);
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const placeBelow = spaceBelow >= cardHeight + 16 || rect.top < cardHeight + 16;
    const rawTop = placeBelow
      ? Math.min(viewport.h - cardHeight - 12, rect.top + rect.height + 12)
      : Math.max(12, rect.top - cardHeight - 12);
    const centeredLeft = rect.left + rect.width / 2 - cardWidth / 2;
    const clampedLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, centeredLeft));
    cardStyle = {
      position: 'fixed',
      top: `${rawTop}px`,
      left: `${clampedLeft}px`,
      width: `${cardWidth}px`
    };
  } else {
    const cardWidth = Math.min(360, viewport.w - 24);
    cardStyle = {
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: `${cardWidth}px`
    };
  }

  return (
    <div
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label={t.guideStartTourBtn}
    >
      {/* 4-panel GPU-friendly scrim cutout (keeps highlighted target sharp & un-blurred) */}
      {rect ? (
        <>
          <div
            className="fixed left-0 right-0 top-0 bg-black/60"
            style={{ height: `${rect.top}px` }}
            onClick={onFinish}
          />
          <div
            className="fixed left-0 right-0 bottom-0 bg-black/60"
            style={{ top: `${rect.top + rect.height}px` }}
            onClick={onFinish}
          />
          <div
            className="fixed left-0 bg-black/60"
            style={{
              top: `${rect.top}px`,
              width: `${rect.left}px`,
              height: `${rect.height}px`
            }}
            onClick={onFinish}
          />
          <div
            className="fixed right-0 bg-black/60"
            style={{
              top: `${rect.top}px`,
              left: `${rect.left + rect.width}px`,
              height: `${rect.height}px`
            }}
            onClick={onFinish}
          />
          {/* Block accidental clicks on the highlighted underlying control while keeping it sharp */}
          <div
            className="fixed rounded-xl border-2 border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.45)] transition-all duration-150"
            style={{
              top: `${rect.top}px`,
              left: `${rect.left}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div className="fixed inset-0 bg-black/60" onClick={onFinish} />
      )}

      {/* Floating popover / mobile sheet */}
      <div
        ref={cardRef}
        style={cardStyle}
        className={`${cardPosClass} z-[61] max-h-[65dvh] overflow-y-auto rounded-2xl bg-slate-900 border border-cyan-400/50 shadow-2xl p-4 space-y-3 animate-pop`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          touchStartXRef.current = e.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          touchStartXRef.current = null;
          if (startX === null) return;
          const deltaX = (e.changedTouches[0]?.clientX ?? startX) - startX;
          if (deltaX < -48) handleNext();
          else if (deltaX > 48 && stepIdx > 0) handlePrev();
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <MapPin className="w-3.5 h-3.5" />
            <span>
              {t.tourStepCounter} {stepIdx + 1} / {UI_TOUR_STEPS.length}
            </span>
          </div>
          <button
            onClick={onFinish}
            className="w-8 h-8 sm:w-6 sm:h-6 flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            aria-label={t.tourSkipBtn}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-display font-bold text-slate-100">
            {t[step.titleKey]}
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t[step.bodyKey]}</p>
        </div>

        {/* Progress dots with comfortable touch targets */}
        <div className="flex items-center gap-0.5 pt-0.5">
          {UI_TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => setStepIdx(idx)}
              className="p-1.5 -m-0.5 flex items-center justify-center"
              aria-label={`${idx + 1}`}
            >
              <span
                className={`block h-1.5 rounded-full transition-all ${
                  idx === stepIdx
                    ? 'w-5 bg-cyan-400'
                    : idx < stepIdx
                    ? 'w-2 bg-emerald-400/70'
                    : 'w-2 bg-slate-700 hover:bg-slate-600'
                }`}
              />
            </button>
          ))}
        </div>

        {/* Navigation buttons */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={onFinish}
            className="min-h-[38px] sm:min-h-0 px-2 text-xs text-slate-400 hover:text-slate-200 font-medium transition"
          >
            {t.tourSkipBtn}
          </button>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                onClick={handlePrev}
                className="min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t.tourPrevBtn}</span>
              </button>
            )}
            <button
              onClick={handleNext}
              className="min-h-[38px] sm:min-h-0 px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition inline-flex items-center gap-1"
            >
              <span>{isLast ? t.tourFinishBtn : t.tourNextBtn}</span>
              {isLast ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
