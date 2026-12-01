import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, MapPin, X } from 'lucide-react';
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
    selector: '[data-tour="atelier-workbench"]',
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

export function UiTourOverlay({
  isActive,
  view,
  t,
  onSelectView,
  onFinish
}: UiTourOverlayProps) {
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const step = UI_TOUR_STEPS[stepIdx] || UI_TOUR_STEPS[0];

  // Reset to first step whenever tour is opened
  useEffect(() => {
    if (isActive) setStepIdx(0);
  }, [isActive]);

  // Ensure required view is active for the current step
  useEffect(() => {
    if (!isActive || !step.requiredView) return;
    if (view !== step.requiredView) {
      onSelectView(step.requiredView);
    }
  }, [isActive, step, view, onSelectView]);

  const measureTarget = useCallback(() => {
    if (!isActive) return;
    const el = document.querySelector(step.selector) as HTMLElement | null;
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setRect(null);
      return;
    }
    const pad = 6;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: r.width + pad * 2,
      height: r.height + pad * 2
    });
  }, [isActive, step]);

  useEffect(() => {
    if (!isActive) return;
    measureTarget();
    const timer = window.setTimeout(measureTarget, 120);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isActive, stepIdx, view, measureTarget]);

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
        onFinish();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, onFinish, handleNext, handlePrev]);

  if (!isActive) return null;

  // Position tooltip card cleanly below or above spotlight, clamped inside viewport
  const cardWidth = Math.min(360, window.innerWidth - 24);
  const estCardHeight = 200;
  let cardStyle: React.CSSProperties;
  if (rect) {
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const placeBelow = spaceBelow >= estCardHeight + 16 || rect.top < estCardHeight + 16;
    const rawTop = placeBelow
      ? Math.min(window.innerHeight - estCardHeight - 12, rect.top + rect.height + 12)
      : Math.max(12, rect.top - estCardHeight - 12);
    const centeredLeft = rect.left + rect.width / 2 - cardWidth / 2;
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - cardWidth - 12, centeredLeft));
    cardStyle = {
      position: 'fixed',
      top: `${rawTop}px`,
      left: `${clampedLeft}px`,
      width: `${cardWidth}px`
    };
  } else {
    cardStyle = {
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: `${cardWidth}px`
    };
  }

  const isLast = stepIdx === UI_TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label={t.guideStartTourBtn}
    >
      {/* Dimmed backdrop (click skips tour) */}
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-[1px]" onClick={onFinish} />

      {/* Highlight ring around target element */}
      {rect && (
        <div
          className="fixed pointer-events-none rounded-xl border-2 border-cyan-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.62),0_0_24px_rgba(34,211,238,0.45)] transition-all duration-200"
          style={{
            top: `${rect.top}px`,
            left: `${rect.left}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`
          }}
        />
      )}

      {/* Floating popover card */}
      <div
        style={cardStyle}
        className="z-[61] rounded-2xl bg-slate-900 border border-cyan-400/50 shadow-2xl p-4 space-y-3 animate-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <MapPin className="w-3.5 h-3.5" />
            <span>
              {t.tourStepCounter} {stepIdx + 1} / {UI_TOUR_STEPS.length}
            </span>
          </div>
          <button
            onClick={onFinish}
            className="text-slate-400 hover:text-white p-0.5 rounded transition"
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

        {/* Progress dots */}
        <div className="flex items-center gap-1 pt-0.5">
          {UI_TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => setStepIdx(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIdx
                  ? 'w-5 bg-cyan-400'
                  : idx < stepIdx
                  ? 'w-2 bg-emerald-400/70'
                  : 'w-2 bg-slate-700 hover:bg-slate-600'
              }`}
              aria-label={`${idx + 1}`}
            />
          ))}
        </div>

        {/* Navigation buttons */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800">
          <button
            onClick={onFinish}
            className="text-xs text-slate-400 hover:text-slate-200 font-medium transition"
          >
            {t.tourSkipBtn}
          </button>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                onClick={handlePrev}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t.tourPrevBtn}</span>
              </button>
            )}
            <button
              onClick={handleNext}
              className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition inline-flex items-center gap-1"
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
