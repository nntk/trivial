import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  Download,
  FlaskConical,
  HelpCircle,
  Lightbulb,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Volume2,
  VolumeX
} from 'lucide-react';
import type { AiTutorConfig, CourseData, Locale } from '../types';
import { getLocalizedText } from '../utils/helpers';
import { isAiConfigured } from '../utils/aiTutor';
import type { ThemeId } from '../utils/theme';

// NOTE: When adding, removing, or renaming views/controls here, also update
// OnboardingGuideModal.tsx, UiTourOverlay.tsx, and guide*/tour* keys in src/i18n/{de,en,fr,it}.json.
export type AppView = 'atelier' | 'constellation' | 'exercises' | 'bosses' | 'progress';

export interface TopNavBarProps {
  courses: CourseData[];
  course: CourseData;
  view: AppView;
  locale: Locale;
  t: Record<string, string>;
  craftableNowCount: number;
  dueCount: number;
  solvedExerciseCount: number;
  defeatedBossCount: number;
  overallMasteryPct: number;
  swissGrade: number;
  unlockedCollectible: number;
  totalCollectible: number;
  progressPct: number;
  displayXp: number;
  xpPopKey: number;
  comboMultiplier: number;
  aiConfig: AiTutorConfig;
  sfxMuted: boolean;
  theme: ThemeId;
  showSettingsMenu: boolean;
  onSelectCourse: (courseId: string) => void;
  onSelectView: (view: AppView) => void;
  onHint: () => void;
  onOpenAiTutor: () => void;
  onOpenGuide: () => void;
  onStartTour: () => void;
  onToggleSfx: () => void;
  onSetTheme: (theme: ThemeId) => void;
  onToggleSettingsMenu: () => void;
  onCloseSettingsMenu: () => void;
  onSetLocale: (locale: Locale) => void;
  onExportProgress: () => void;
  onImportProgressFile: (file: File) => void;
  onRequestReset: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
}

export function TopNavBar({
  courses,
  course,
  view,
  locale,
  t,
  craftableNowCount,
  dueCount,
  solvedExerciseCount,
  defeatedBossCount,
  overallMasteryPct,
  swissGrade,
  unlockedCollectible,
  totalCollectible,
  progressPct,
  displayXp,
  xpPopKey,
  comboMultiplier,
  aiConfig,
  sfxMuted,
  theme,
  showSettingsMenu,
  onSelectCourse,
  onSelectView,
  onHint,
  onOpenAiTutor,
  onOpenGuide,
  onStartTour,
  onToggleSfx,
  onSetTheme,
  onToggleSettingsMenu,
  onCloseSettingsMenu,
  onSetLocale,
  onExportProgress,
  onImportProgressFile,
  onRequestReset,
  canInstallApp,
  onInstallApp
}: TopNavBarProps) {
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const [courseMenuOpen, setCourseMenuOpen] = useState(false);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const syncHeight = () => {
      document.documentElement.style.setProperty('--nav-height', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!courseMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCourseMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [courseMenuOpen]);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 bg-surface md:bg-surface/90 md:backdrop-blur-md border-b border-line-subtle pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      <div className="max-w-7xl mx-auto px-2.5 sm:px-5 py-2 md:py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 md:gap-2">
        {/* Left: Compact Brand + Course Switcher Dropdown */}
        <div className="relative flex items-center order-1 shrink-0">
          <button
            type="button"
            data-tour="course-switcher"
            onClick={() => {
              if (showSettingsMenu) onCloseSettingsMenu();
              setCourseMenuOpen((o) => !o);
            }}
            aria-expanded={courseMenuOpen}
            aria-haspopup="listbox"
            className={`inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border transition active:scale-[0.98] ${
              courseMenuOpen
                ? 'bg-slate-800 border-amber-400/60 text-amber-200'
                : 'bg-slate-900/90 hover:bg-slate-800/90 border-slate-700/80 text-slate-100'
            }`}
            title={`${t.appTitle} — ${getLocalizedText(course.title, locale)}`}
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-emerald-500 text-slate-950 font-black flex items-center justify-center text-sm shadow-md shadow-amber-500/20 shrink-0">
              ∀
            </span>
            <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
              {getLocalizedText(course.shortLabel, locale)}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                courseMenuOpen ? 'rotate-180 text-amber-300' : ''
              }`}
            />
          </button>

          {courseMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setCourseMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="listbox"
                className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+56px)] sm:absolute sm:inset-x-auto sm:left-0 sm:top-11 z-50 sm:w-72 rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl p-1.5 space-y-1 animate-pop"
              >
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {t.appTitle}
                </div>
                {courses.map((c) => {
                  const active = c.courseId === course.courseId;
                  return (
                    <button
                      key={c.courseId}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onSelectCourse(c.courseId);
                        setCourseMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl border transition flex items-start justify-between gap-2 ${
                        active
                          ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                          : 'bg-transparent border-transparent hover:bg-slate-800/80 text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold truncate">
                          {getLocalizedText(c.title, locale)}
                        </div>
                        <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {getLocalizedText(c.subtitle, locale)}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Center (Desktop) / Row 2 (Mobile): View Toggle (5 views) */}
        <nav
          aria-label="Primary"
          className="order-3 xl:order-2 w-full md:w-auto flex md:inline-flex items-center gap-0.5 rounded-lg bg-slate-900 p-0.5 border border-slate-700/80 overflow-x-auto md:overflow-visible no-scrollbar"
        >
          {(
            [
              {
                id: 'atelier',
                label: t.atelierTab,
                icon: <FlaskConical className="w-3.5 h-3.5" />,
                activeCls: 'text-emerald-300',
                pillCls: 'bg-emerald-600/25 border-emerald-500/45'
              },
              {
                id: 'constellation',
                label: t.constellationNavTab,
                icon: <Compass className="w-3.5 h-3.5" />,
                badge:
                  craftableNowCount > 0 ? (
                    <span className="text-[10px] px-1.5 rounded-full bg-amber-500/25 text-amber-200 border border-amber-400/45 font-bold">
                      ✦ {craftableNowCount}
                    </span>
                  ) : null,
                activeCls: 'text-cyan-200',
                pillCls: 'bg-cyan-500/20 border-cyan-400/45'
              },
              {
                id: 'exercises',
                label: `📝 ${t.exercisesTab}`,
                badge:
                  dueCount > 0 ? (
                    <span className="text-[10px] px-1.5 rounded-full bg-rose-500/30 text-rose-200 border border-rose-400/40 font-bold">
                      ↻ {dueCount}
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 rounded-full bg-slate-800 text-slate-300">
                      {solvedExerciseCount}/{course.exercises.length}
                    </span>
                  ),
                activeCls: 'text-sky-300',
                pillCls: 'bg-sky-600/25 border-sky-500/45'
              },
              {
                id: 'bosses',
                label: `⚔ ${t.bossesTab}`,
                badge: (
                  <span className="text-[10px] px-1.5 rounded-full bg-slate-800 text-slate-300">
                    {defeatedBossCount}/{course.bosses.length}
                  </span>
                ),
                activeCls: 'text-fuchsia-300',
                pillCls: 'bg-fuchsia-600/25 border-fuchsia-500/45'
              },
              {
                id: 'progress',
                label: `📊 ${t.progressTab}`,
                badge: (
                  <span className="text-[10px] px-1.5 rounded-full bg-amber-500/15 text-amber-300 font-mono">
                    {overallMasteryPct}%
                  </span>
                ),
                activeCls: 'text-amber-200',
                pillCls: 'bg-amber-500/25 border-amber-400/50'
              }
            ] as const
          ).map((tab) => {
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                data-tour={`nav-${tab.id}`}
                onClick={() => onSelectView(tab.id)}
                className={`relative px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-md text-xs font-semibold transition flex items-center justify-center gap-1.5 shrink-0 flex-1 md:flex-initial whitespace-nowrap ${
                  active ? tab.activeCls : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="active-nav-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className={`absolute inset-0 rounded-md border ${tab.pillCls}`}
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {'icon' in tab && tab.icon}
                  <span>{tab.label}</span>
                  {'badge' in tab && tab.badge}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right: XP/Mastery Pill + Hint + AI Tutor + Sound + Settings */}
        <div className="order-2 xl:order-3 flex items-center gap-1.5 sm:gap-2 relative shrink-0">
          <motion.button
            key={`xp-pill-${xpPopKey}`}
            initial={xpPopKey > 0 ? { scale: 1.09 } : false}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 450, damping: 22 }}
            onClick={() => onSelectView('progress')}
            className={`hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border text-xs transition ${
              comboMultiplier > 1
                ? 'border-emerald-400/50 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                : 'border-slate-800'
            }`}
            title={`${t.unlocked}: ${unlockedCollectible}/${totalCollectible} · ${swissGrade.toFixed(2)}/6.00`}
          >
            <span className="font-mono font-bold text-amber-300">
              {displayXp.toLocaleString()} XP
            </span>
            {comboMultiplier > 1 && (
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                🔥 {comboMultiplier}×
              </span>
            )}
            <div className="w-12 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </motion.button>

          <div data-tour="header-helpers" className="inline-flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={onHint}
              className="px-2 sm:px-2.5 min-h-[34px] sm:min-h-0 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 text-amber-300 border border-amber-400/35 text-xs font-semibold transition inline-flex items-center gap-1"
              title={`${t.hintBtn} (H)`}
              aria-label={t.hintBtn}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.hintBtn}</span>
            </button>

            <button
              onClick={onOpenAiTutor}
              className="px-2 sm:px-2.5 min-h-[34px] sm:min-h-0 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 active:scale-95 text-sky-200 border border-sky-400/40 text-xs font-semibold transition flex items-center gap-1 sm:gap-1.5"
              title={t.aiTutorTitle}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isAiConfigured(aiConfig) ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI</span>
            </button>
          </div>

          <button
            onClick={onOpenGuide}
            className="hidden sm:flex w-7 h-7 rounded-lg border bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-cyan-300 hover:text-cyan-200 items-center justify-center transition active:scale-95"
            title={`${t.guideBtn} (?)`}
            aria-label={t.guideBtn}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleSfx}
            className={`hidden sm:flex w-7 h-7 rounded-lg border items-center justify-center transition active:scale-95 ${
              sfxMuted
                ? 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-emerald-300'
            }`}
            title={sfxMuted ? t.soundOff : t.soundOn}
            aria-label={sfxMuted ? t.soundOff : t.soundOn}
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            data-tour="header-settings"
            onClick={onToggleSettingsMenu}
            className={`w-9 h-9 sm:w-7 sm:h-7 rounded-lg border flex items-center justify-center text-xs transition active:scale-95 ${
              showSettingsMenu
                ? 'bg-slate-800 border-amber-400/60 text-amber-300'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
            }`}
            title={t.settingsMenuTitle}
            aria-label={t.settingsMenuTitle}
          >
            <Settings className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>

          {showSettingsMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={onCloseSettingsMenu}
                aria-hidden="true"
              />
              <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+56px)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 z-50 sm:w-64 max-h-[calc(100dvh-76px)] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl p-3 space-y-3 animate-pop">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200 border-b border-slate-800 pb-2">
                <span>⚙ {t.settingsMenuTitle}</span>
                <button onClick={onCloseSettingsMenu} className="text-slate-400 hover:text-white">
                  ✕
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">
                  {t.languageLabel}
                </div>
                <div className="grid grid-cols-4 gap-1 bg-subtle p-1 rounded-lg border border-line-subtle">
                  {(['de', 'en', 'fr', 'it'] as Locale[]).map((loc) => (
                    <button
                      key={loc}
                      onClick={() => onSetLocale(loc)}
                      className={`py-1 rounded text-[11px] font-bold uppercase transition ${
                        locale === loc
                          ? 'bg-elevated text-ink shadow-sm'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-line-subtle">
                <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">
                  {t.themeLabel}
                </div>
                <div className="grid grid-cols-2 gap-1 bg-subtle p-1 rounded-lg border border-line-subtle">
                  <button
                    type="button"
                    onClick={() => onSetTheme('dark')}
                    className={`py-1 px-2 rounded text-[11px] font-semibold transition inline-flex items-center justify-center gap-1.5 ${
                      theme === 'dark'
                        ? 'bg-elevated text-ink shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Moon className="w-3 h-3" />
                    <span>{t.themeDark}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetTheme('light')}
                    className={`py-1 px-2 rounded text-[11px] font-semibold transition inline-flex items-center justify-center gap-1.5 ${
                      theme === 'light'
                        ? 'bg-elevated text-ink shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Sun className="w-3 h-3" />
                    <span>{t.themeLight}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-800">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  {t.backupSectionTitle}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={onExportProgress}
                    className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold border border-slate-700 transition"
                  >
                    ⬇ {t.exportSaveBtn}
                  </button>
                  <button
                    onClick={() => importFileRef.current?.click()}
                    className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold border border-slate-700 transition"
                  >
                    ⬆ {t.importSaveBtn}
                  </button>
                </div>
                <input
                  ref={importFileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportProgressFile(f);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Mobile-only Sound toggle (moved out of compact Row 1 bar) */}
              <div className="sm:hidden pt-1 border-t border-slate-800">
                <button
                  onClick={onToggleSfx}
                  className={`w-full py-2 px-2.5 rounded-lg border text-xs font-semibold transition inline-flex items-center justify-between ${
                    sfxMuted
                      ? 'bg-slate-950/70 border-slate-800 text-slate-400'
                      : 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{sfxMuted ? t.soundOff : t.soundOn}</span>
                  </span>
                </button>
              </div>

              <div className="pt-1 border-t border-slate-800 grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    onCloseSettingsMenu();
                    onOpenGuide();
                  }}
                  className="py-1.5 px-2 rounded-lg bg-cyan-950/50 hover:bg-cyan-900/50 border border-cyan-500/35 text-cyan-200 text-[11px] font-semibold transition inline-flex items-center justify-center gap-1"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>{t.guideOpenBtn}</span>
                </button>
                <button
                  onClick={() => {
                    onCloseSettingsMenu();
                    onStartTour();
                  }}
                  className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold transition"
                >
                  {t.guideStartTourBtn}
                </button>
              </div>

              {canInstallApp && onInstallApp && (
                <div className="pt-1 border-t border-slate-800">
                  <button
                    onClick={() => {
                      onCloseSettingsMenu();
                      onInstallApp();
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-xs font-semibold transition inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.installAppBtn}</span>
                  </button>
                </div>
              )}

              <div className="pt-1 border-t border-slate-800">
                <button
                  onClick={() => {
                    onCloseSettingsMenu();
                    onRequestReset();
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 text-xs font-semibold transition"
                >
                  ↺ {t.resetBtn}
                </button>
              </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
