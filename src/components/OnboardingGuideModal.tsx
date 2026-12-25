import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Compass,
  FlaskConical,
  GraduationCap,
  Keyboard,
  LayoutGrid,
  Lightbulb,
  MapPin,
  Settings,
  Sparkles,
  Swords,
  Trophy,
  X
} from 'lucide-react';
import type { AppView } from '../types';
import { ModalShell } from './shared/ModalShell';

export type GuideTab = 'why' | 'study' | 'ui';

export interface OnboardingGuideModalProps {
  isOpen: boolean;
  t: Record<string, string>;
  onClose: () => void;
  onStartTour: () => void;
  onNavigateView: (view: AppView) => void;
}

export function OnboardingGuideModal({
  isOpen,
  t,
  onClose,
  onStartTour,
  onNavigateView
}: OnboardingGuideModalProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>('why');

  if (!isOpen) return null;

  const jumpTo = (view: AppView) => {
    onClose();
    onNavigateView(view);
  };

  const studySteps: Array<{
    num: number;
    view: AppView;
    title: string;
    body: string;
    accent: string;
    icon: React.ReactNode;
  }> = [
    {
      num: 1,
      view: 'atelier',
      title: t.guideStep1Title,
      body: t.guideStep1Body,
      accent: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
      icon: <FlaskConical className="w-4 h-4 text-emerald-300" />
    },
    {
      num: 2,
      view: 'constellation',
      title: t.guideStep2Title,
      body: t.guideStep2Body,
      accent: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
      icon: <Compass className="w-4 h-4 text-cyan-300" />
    },
    {
      num: 3,
      view: 'exercises',
      title: t.guideStep3Title,
      body: t.guideStep3Body,
      accent: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
      icon: <GraduationCap className="w-4 h-4 text-sky-300" />
    },
    {
      num: 4,
      view: 'bosses',
      title: t.guideStep4Title,
      body: t.guideStep4Body,
      accent: 'border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-300',
      icon: <Swords className="w-4 h-4 text-fuchsia-300" />
    },
    {
      num: 5,
      view: 'progress',
      title: t.guideStep5Title,
      body: t.guideStep5Body,
      accent: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
      icon: <Trophy className="w-4 h-4 text-amber-300" />
    }
  ];

  const uiMapItems: Array<{ badge: React.ReactNode; title: string; desc: string }> = [
    { badge: <span className="font-black text-sm">∀</span>, title: t.guideUiCourseTitle, desc: t.guideUiCourseDesc },
    { badge: <FlaskConical className="w-3.5 h-3.5 text-theorem" />, title: t.atelierTab, desc: t.guideUiAtelierDesc },
    { badge: <Compass className="w-3.5 h-3.5 text-axiom" />, title: t.constellationNavTab, desc: t.guideUiConstellationDesc },
    { badge: <BookOpen className="w-3.5 h-3.5 text-axiom" />, title: t.exercisesTab, desc: t.guideUiExercisesDesc },
    { badge: <Swords className="w-3.5 h-3.5 text-auxiliary" />, title: t.bossesTab, desc: t.guideUiBossesDesc },
    { badge: <BarChart3 className="w-3.5 h-3.5 text-brand" />, title: t.progressTab, desc: t.guideUiProgressDesc },
    { badge: <Sparkles className="w-3.5 h-3.5 text-axiom" />, title: `${t.hintBtn} & ${t.aiTutorTitle}`, desc: t.guideUiHelpersDesc },
    { badge: <Settings className="w-3.5 h-3.5 text-ink-secondary" />, title: t.settingsMenuTitle, desc: t.guideUiSettingsDesc }
  ];

  return (
    <ModalShell
      open={isOpen}
      onClose={onClose}
      ariaLabel={t.guideModalTitle}
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-5"
      dialogClassName="animate-pop w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden"
    >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/70 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-emerald-500 text-slate-950 font-black flex items-center justify-center text-lg shadow-md shadow-amber-500/20 shrink-0">
              ∀
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-slate-100">
                {t.guideModalTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{t.guideModalSubtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-800/80 bg-slate-900/90 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'why', label: t.guideTabWhy, icon: <Sparkles className="w-3.5 h-3.5" /> },
              { id: 'study', label: t.guideTabStudy, icon: <BookOpen className="w-3.5 h-3.5" /> },
              { id: 'ui', label: t.guideTabUi, icon: <LayoutGrid className="w-3.5 h-3.5" /> }
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 border ${
                  active
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {activeTab === 'why' && (
            <>
              <div className="rounded-xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/30 border border-emerald-500/30 p-4 space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  {t.guidePurposeHeading}
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {t.guidePurposeBody}
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <FlaskConical className="w-4 h-4" />
                    <span>{t.guidePillar1Title}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{t.guidePillar1Body}</p>
                </div>

                <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                    <GraduationCap className="w-4 h-4" />
                    <span>{t.guidePillar2Title}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{t.guidePillar2Body}</p>
                </div>

                <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <Trophy className="w-4 h-4" />
                    <span>{t.guidePillar3Title}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{t.guidePillar3Body}</p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 flex items-start gap-2.5 text-xs text-slate-300">
                <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{t.guideOfflineNote}</p>
              </div>
            </>
          )}

          {activeTab === 'study' && (
            <div className="space-y-2.5">
              <p className="text-xs sm:text-sm text-slate-300">{t.guideStudyIntro}</p>
              {studySteps.map((step) => (
                <div
                  key={step.num}
                  className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`w-7 h-7 rounded-lg border text-xs font-black font-mono flex items-center justify-center shrink-0 ${step.accent}`}
                    >
                      {step.num}
                    </span>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-100">
                        {step.icon}
                        <span>{step.title}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{step.body}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => jumpTo(step.view)}
                    className="self-start sm:self-center shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition inline-flex items-center gap-1"
                  >
                    <span>{t.guideGoThereBtn}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'ui' && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-2.5">
                {uiMapItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 flex items-start gap-2.5"
                  >
                    <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-700/80 text-sm flex items-center justify-center shrink-0 text-amber-300">
                      {item.badge}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100">{item.title}</div>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Keyboard className="w-4 h-4 text-cyan-300" />
                  <span>{t.guideShortcutsTitle}</span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs text-slate-300">
                  <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                    <kbd className="font-mono font-bold text-amber-300">/</kbd>{' '}
                    {t.guideShortcutSearch}
                  </span>
                  <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                    <kbd className="font-mono font-bold text-amber-300">H</kbd>{' '}
                    {t.guideShortcutHint}
                  </span>
                  <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                    <kbd className="font-mono font-bold text-amber-300">?</kbd>{' '}
                    {t.guideShortcutGuide}
                  </span>
                  <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                    <kbd className="font-mono font-bold text-amber-300">Alt+T</kbd>{' '}
                    {t.guideShortcutAi}
                  </span>
                  <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                    <kbd className="font-mono font-bold text-amber-300">←/→</kbd>{' '}
                    {t.guideShortcutFocusNav}
                  </span>
                  <span className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700">
                    <kbd className="font-mono font-bold text-amber-300">Esc</kbd>{' '}
                    {t.guideShortcutEsc}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => {
              onClose();
              onStartTour();
            }}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 text-xs sm:text-sm font-semibold transition inline-flex items-center gap-1.5"
          >
            <MapPin className="w-4 h-4" />
            <span>{t.guideStartTourBtn}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition"
          >
            {t.guideGotItBtn}
          </button>
        </div>
    </ModalShell>
  );
}
