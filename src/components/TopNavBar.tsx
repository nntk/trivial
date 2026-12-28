import { useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  BellOff,
  BookOpen,
  Check,
  ChevronDown,
  Cloud,
  Compass,
  Download,
  FlaskConical,
  Infinity as InfinityIcon,
  Moon,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Swords,
  Upload,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import type { AiTutorConfig, AppView, CourseData, Locale } from '../types';
import { getLocalizedText } from '../utils/helpers';
import { isAiConfigured } from '../utils/aiTutor';
import type { ReminderPermissionStatus, StudyReminderConfig } from '../utils/pwa';
import type { ThemeId } from '../utils/theme';
import { AnimatedXpCounter } from './shared/AnimatedXpCounter';

// NOTE: When adding, removing, or renaming views/controls here, also update
// OnboardingGuideModal.tsx, UiTourOverlay.tsx, and guide*/tour* keys in src/i18n/{de,en,fr,it}.json.
export type { AppView };

export interface TopNavBarProps {
  courses: CourseData[];
  course: CourseData;
  view: AppView;
  locale: Locale;
  t: Record<string, string>;
  craftableNowCount: number;
  dueCount: number;
  swissGrade: number;
  unlockedCollectible: number;
  totalCollectible: number;
  progressPct: number;
  xp: number;
  comboMultiplier: number;
  aiConfig: AiTutorConfig;
  sfxMuted: boolean;
  theme: ThemeId;
  sandboxMode: boolean;
  showSearchToggle?: boolean;
  searchOpen?: boolean;
  searchActiveCount?: number;
  showSettingsMenu: boolean;
  onSelectCourse: (courseId: string) => void;
  onSelectView: (view: AppView) => void;
  onToggleSandboxMode: (nextSandbox: boolean) => void;
  onToggleSearch?: () => void;
  onHint?: () => void;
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
  onOpenSyncModal?: () => void;
  syncActive?: boolean;
  syncIndicator?: 'active' | 'warning' | 'error' | 'off';
  onRequestReset: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
  reminderConfig?: StudyReminderConfig;
  reminderStatus?: ReminderPermissionStatus | null;
  onUpdateReminderConfig?: (next: StudyReminderConfig) => void;
}

export function TopNavBar({
  courses,
  course,
  view,
  locale,
  t,
  craftableNowCount,
  dueCount,
  swissGrade,
  unlockedCollectible,
  totalCollectible,
  progressPct,
  xp,
  comboMultiplier,
  aiConfig,
  sfxMuted,
  theme,
  sandboxMode,
  showSearchToggle = false,
  searchOpen = false,
  searchActiveCount = 0,
  showSettingsMenu,
  onSelectCourse,
  onSelectView,
  onToggleSandboxMode,
  onToggleSearch,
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
  onOpenSyncModal,
  syncActive = false,
  syncIndicator = 'off',
  onRequestReset,
  canInstallApp,
  onInstallApp,
  reminderConfig,
  reminderStatus,
  onUpdateReminderConfig
}: TopNavBarProps) {
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const settingsDialogRef = useRef<HTMLDivElement | null>(null);
  const [courseMenuOpen, setCourseMenuOpen] = useState(false);
  useFocusTrap(settingsDialogRef, showSettingsMenu);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const syncHeight = () => {
      document.documentElement.style.setProperty(
        '--nav-height',
        `${Math.ceil(el.getBoundingClientRect().height)}px`
      );
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!courseMenuOpen && !showSettingsMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (courseMenuOpen) setCourseMenuOpen(false);
        if (showSettingsMenu) onCloseSettingsMenu();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [courseMenuOpen, showSettingsMenu, onCloseSettingsMenu]);

  const navTabs = [
    {
      id: 'atelier' as const,
      label: t.atelierTab,
      shortLabel: t.navShortAtelier || t.atelierTab,
      icon: FlaskConical,
      activeIconCls: 'text-theorem',
      badgeCount: 0,
      badgeCls: ''
    },
    {
      id: 'constellation' as const,
      label: t.constellationNavTab,
      shortLabel: t.navShortConstellation || t.constellationNavTab,
      icon: Compass,
      activeIconCls: 'text-axiom',
      badgeCount: craftableNowCount,
      badgeCls: 'bg-brand/15 text-brand-text'
    },
    {
      id: 'exercises' as const,
      label: t.exercisesTab,
      shortLabel: t.navShortExercises || t.exercisesTab,
      icon: BookOpen,
      activeIconCls: 'text-axiom',
      badgeCount: dueCount,
      badgeCls: 'bg-danger/15 text-danger'
    },
    {
      id: 'bosses' as const,
      label: t.bossesTab,
      shortLabel: t.navShortBosses || t.bossesTab,
      icon: Swords,
      activeIconCls: 'text-auxiliary',
      badgeCount: 0,
      badgeCls: ''
    },
    {
      id: 'progress' as const,
      label: t.progressTab,
      shortLabel: t.navShortProgress || t.progressTab,
      icon: BarChart3,
      activeIconCls: 'text-brand-text',
      badgeCount: 0,
      badgeCls: ''
    }
  ];

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 bg-surface md:bg-surface/92 md:backdrop-blur-md border-b border-line-subtle pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-3 gap-y-2">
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
                ? 'bg-elevated border-line-strong text-ink'
                : 'bg-subtle hover:bg-elevated border-line-subtle text-ink'
            }`}
            title={`${t.appTitle} — ${getLocalizedText(course.title, locale)}`}
          >
            <span className="w-7 h-7 rounded-lg bg-brand text-ink-inverse font-black flex items-center justify-center text-sm shrink-0">
              ∀
            </span>
            <span className="min-[480px]:hidden text-xs font-semibold whitespace-nowrap">
              {course.compactLabel || getLocalizedText(course.shortLabel, locale)}
            </span>
            <span className="hidden min-[480px]:inline text-xs sm:text-sm font-semibold whitespace-nowrap">
              {getLocalizedText(course.shortLabel, locale)}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-ink-muted transition-transform duration-150 ${
                courseMenuOpen ? 'rotate-180 text-ink' : ''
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
                aria-label={t.appTitle}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
                  const opts = Array.from(
                    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]')
                  );
                  if (opts.length === 0) return;
                  e.preventDefault();
                  const idx = opts.indexOf(document.activeElement as HTMLButtonElement);
                  if (e.key === 'Home') opts[0].focus();
                  else if (e.key === 'End') opts[opts.length - 1].focus();
                  else if (e.key === 'ArrowDown') opts[(idx + 1 + opts.length) % opts.length].focus();
                  else opts[(idx - 1 + opts.length) % opts.length].focus();
                }}
                className="fixed left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+56px)] sm:absolute sm:inset-x-auto sm:left-0 sm:top-11 z-50 sm:w-72 max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-76px)] overflow-y-auto rounded-2xl bg-surface border border-line shadow-xl p-1.5 space-y-1 animate-pop"
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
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
                          ? 'bg-elevated border-line text-ink'
                          : 'bg-transparent border-transparent hover:bg-subtle text-ink-secondary hover:text-ink'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold truncate">
                          {getLocalizedText(c.title, locale)}
                        </div>
                        <div className="text-[11px] text-ink-muted line-clamp-1 mt-0.5">
                          {getLocalizedText(c.subtitle, locale)}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-brand shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Center (Desktop) / Row 2 (Mobile 5-col fit-all grid): Unified Primary Navigation */}
        <nav
          aria-label={t.primaryNavLabel}
          className="order-3 lg:order-2 w-full lg:w-auto grid grid-cols-5 sm:flex lg:inline-flex items-center gap-0.5 rounded-xl bg-subtle p-1 border border-line-subtle"
        >
          {navTabs.map((tab) => {
            const active = view === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                data-tour={`nav-${tab.id}`}
                onClick={() => onSelectView(tab.id)}
                className={`relative px-1 sm:px-3 py-1.5 lg:py-1 rounded-lg font-medium transition flex items-center justify-center sm:flex-1 lg:flex-initial min-w-0 ${
                  active ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="active-nav-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-lg bg-elevated border border-line shadow-sm"
                  />
                )}
                <span className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 min-w-0 max-w-full">
                  <Icon className={`w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 ${active ? tab.activeIconCls : ''}`} />
                  <span className="sm:hidden text-[10px] leading-tight truncate max-w-full">
                    {tab.shortLabel}
                  </span>
                  <span className="hidden sm:inline text-xs whitespace-nowrap">
                    {tab.label}
                  </span>
                  {tab.badgeCount > 0 && (
                    <span
                      className={`hidden sm:inline text-[10px] px-1.5 py-0.5 leading-none rounded-full font-mono font-semibold ${tab.badgeCls}`}
                    >
                      {tab.badgeCount}
                    </span>
                  )}
                </span>
                {tab.badgeCount > 0 && (
                  <span
                    className={`sm:hidden absolute top-0.5 right-1 z-10 text-[9px] px-1 py-0.5 leading-tight rounded-full font-mono font-semibold ${tab.badgeCls}`}
                  >
                    {tab.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Contextual Search + XP Counter + AI + Settings */}
        <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 relative shrink-0">
          {showSearchToggle && onToggleSearch && (
            <button
              type="button"
              data-tour="header-search"
              onClick={() => {
                if (courseMenuOpen) setCourseMenuOpen(false);
                if (showSettingsMenu) onCloseSettingsMenu();
                onToggleSearch();
              }}
              aria-expanded={searchOpen}
              aria-label={t.searchToggleLabel || t.searchPlaceholder}
              title={t.searchToggleLabel || t.searchPlaceholder}
              className={`relative w-9 h-9 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center transition active:scale-95 ${
                searchOpen || searchActiveCount > 0
                  ? 'bg-elevated border-line-strong text-ink shadow-sm'
                  : 'bg-subtle hover:bg-elevated border-line-subtle text-ink-secondary hover:text-ink'
              }`}
            >
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              {!searchOpen && searchActiveCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand text-ink-inverse text-[10px] font-mono font-bold leading-none flex items-center justify-center shadow-sm">
                  {searchActiveCount}
                </span>
              )}
            </button>
          )}

          <AnimatedXpCounter
            xp={xp}
            courseId={course.courseId}
            comboMultiplier={comboMultiplier}
            progressPct={progressPct}
            title={`${t.unlocked}: ${unlockedCollectible}/${totalCollectible} · ${swissGrade.toFixed(2)}/6.00`}
            onClick={() => onSelectView('progress')}
          />

          <div data-tour="header-helpers" className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenAiTutor}
              className="px-2.5 min-h-[34px] sm:min-h-0 py-1.5 sm:py-1 rounded-lg bg-subtle hover:bg-elevated active:scale-95 text-ink border border-line-subtle hover:border-line text-xs font-medium transition inline-flex items-center gap-1.5"
              title={t.aiTutorTitle}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isAiConfigured(aiConfig) ? 'bg-success' : 'bg-brand'
                }`}
              />
              <Sparkles className="w-3.5 h-3.5 text-axiom" />
              <span>AI</span>
            </button>
          </div>

          <button
            type="button"
            data-tour="header-settings"
            onClick={() => {
              if (courseMenuOpen) setCourseMenuOpen(false);
              onToggleSettingsMenu();
            }}
            aria-expanded={showSettingsMenu}
            aria-haspopup="dialog"
            className={`w-9 h-9 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center transition active:scale-95 ${
              showSettingsMenu
                ? 'bg-elevated border-line-strong text-ink'
                : 'bg-subtle hover:bg-elevated border-line-subtle text-ink-secondary hover:text-ink'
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
              <div
                ref={settingsDialogRef}
                role="dialog"
                aria-label={t.settingsMenuTitle}
                tabIndex={-1}
                className="fixed left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+56px)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 z-50 sm:w-72 max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-76px)] overflow-y-auto rounded-2xl bg-surface border border-line shadow-xl p-3.5 space-y-3.5 animate-pop"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-ink border-b border-line-subtle pb-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Settings className="w-3.5 h-3.5 text-ink-muted" />
                    <span>{t.settingsMenuTitle}</span>
                  </span>
                  <button
                    type="button"
                    onClick={onCloseSettingsMenu}
                    aria-label={t.close}
                    className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-subtle transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Language */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-ink-muted">{t.languageLabel}</div>
                  <div className="grid grid-cols-4 gap-1 bg-subtle p-1 rounded-lg border border-line-subtle">
                    {(['de', 'en', 'fr', 'it'] as Locale[]).map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => onSetLocale(loc)}
                        className={`py-1 rounded-md text-[11px] font-semibold uppercase transition ${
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

                {/* Learning Mode (Chapter Mode vs. Free Mode) */}
                <div className="space-y-1.5 pt-2 border-t border-line-subtle">
                  <div className="text-[11px] font-medium text-ink-muted">
                    {t.learningModeLabel || 'Learning Mode'}
                  </div>
                  <div className="grid grid-cols-2 gap-1 bg-subtle p-1 rounded-lg border border-line-subtle">
                    <button
                      type="button"
                      aria-pressed={!sandboxMode}
                      onClick={() => onToggleSandboxMode(false)}
                      className={`py-1 px-2 rounded-md text-[11px] font-medium transition inline-flex items-center justify-center gap-1.5 ${
                        !sandboxMode
                          ? 'bg-elevated text-ink shadow-sm font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <BookOpen className="w-3 h-3 shrink-0" />
                      <span className="truncate">{t.campaignMode}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={sandboxMode}
                      onClick={() => onToggleSandboxMode(true)}
                      className={`py-1 px-2 rounded-md text-[11px] font-medium transition inline-flex items-center justify-center gap-1.5 ${
                        sandboxMode
                          ? 'bg-elevated text-ink shadow-sm font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <InfinityIcon className="w-3 h-3 shrink-0" />
                      <span className="truncate">{t.freeMode}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-ink-muted leading-snug">
                    {t.learningModeHint ||
                      'Chapter Mode locks later chapters; Free Mode unlocks all chapters & exercises.'}
                  </p>
                </div>

                {/* Theme + Sound */}
                <div className="space-y-2 pt-2 border-t border-line-subtle">
                  <div className="text-[11px] font-medium text-ink-muted">{t.themeLabel}</div>
                  <div className="grid grid-cols-2 gap-1 bg-subtle p-1 rounded-lg border border-line-subtle">
                    <button
                      type="button"
                      onClick={() => onSetTheme('dark')}
                      className={`py-1 px-2 rounded-md text-[11px] font-medium transition inline-flex items-center justify-center gap-1.5 ${
                        theme === 'dark'
                          ? 'bg-elevated text-ink shadow-sm font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Moon className="w-3 h-3" />
                      <span>{t.themeDark}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetTheme('light')}
                      className={`py-1 px-2 rounded-md text-[11px] font-medium transition inline-flex items-center justify-center gap-1.5 ${
                        theme === 'light'
                          ? 'bg-elevated text-ink shadow-sm font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Sun className="w-3 h-3" />
                      <span>{t.themeLight}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleSfx}
                    className={`w-full py-1.5 px-2.5 rounded-lg border text-xs font-medium transition inline-flex items-center justify-between ${
                      sfxMuted
                        ? 'bg-subtle border-line-subtle text-ink-muted hover:text-ink'
                        : 'bg-elevated border-line text-ink'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {sfxMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-ink-muted" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-success" />
                      )}
                      <span>{sfxMuted ? t.soundOff : t.soundOn}</span>
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        sfxMuted ? 'bg-line-strong' : 'bg-success'
                      }`}
                    />
                  </button>
                </div>

                {/* Study Reminders */}
                {reminderConfig && onUpdateReminderConfig && (
                  <div className="space-y-2 pt-2 border-t border-line-subtle">
                    <div className="text-[11px] font-medium text-ink-muted">
                      {t.studyRemindersSectionTitle || t.studyReminderToggle}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateReminderConfig({
                            ...reminderConfig,
                            enabled: !reminderConfig.enabled
                          })
                        }
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                          reminderConfig.enabled
                            ? 'bg-success/15 border-success/40 text-success'
                            : 'bg-subtle border-line-subtle text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {reminderConfig.enabled ? (
                          <Bell className="w-3.5 h-3.5" />
                        ) : (
                          <BellOff className="w-3.5 h-3.5" />
                        )}
                        <span className="truncate">{t.studyReminderToggle}</span>
                      </button>

                      <select
                        aria-label={t.studyReminderTimeLabel}
                        value={reminderConfig.hour}
                        onChange={(e) =>
                          onUpdateReminderConfig({
                            ...reminderConfig,
                            hour: Number(e.target.value)
                          })
                        }
                        className="rounded-lg bg-subtle border border-line-subtle px-2 py-1.5 text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
                      >
                        {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => (
                          <option key={h} value={h}>
                            {String(h).padStart(2, '0')}:00
                          </option>
                        ))}
                      </select>
                    </div>
                    {reminderConfig.enabled && (
                      <p className="text-[11px] text-ink-muted leading-snug">
                        {reminderStatus === 'denied'
                          ? t.studyReminderDeniedHint
                          : reminderStatus === 'badge_only'
                          ? t.studyReminderBadgeOnlyHint
                          : t.studyReminderActiveHint}
                      </p>
                    )}
                  </div>
                )}

                {/* Progress Backup */}
                <div className="space-y-1.5 pt-2 border-t border-line-subtle">
                  <div className="text-[11px] font-medium text-ink-muted">
                    {t.backupSectionTitle}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={onExportProgress}
                      className="py-1.5 px-2 rounded-lg bg-subtle hover:bg-elevated text-ink-secondary hover:text-ink text-[11px] font-medium border border-line-subtle transition inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3 h-3" />
                      <span>{t.exportSaveBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => importFileRef.current?.click()}
                      className="py-1.5 px-2 rounded-lg bg-subtle hover:bg-elevated text-ink-secondary hover:text-ink text-[11px] font-medium border border-line-subtle transition inline-flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{t.importSaveBtn}</span>
                    </button>
                  </div>
                  {onOpenSyncModal && (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseSettingsMenu();
                        onOpenSyncModal();
                      }}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-subtle hover:bg-elevated text-ink-secondary hover:text-ink text-[11px] font-medium border border-line-subtle transition inline-flex items-center justify-center gap-1.5"
                    >
                      <Cloud className="w-3 h-3 text-axiom" />
                      <span>{t.syncModalTitle || 'Cloud & MCP Sync'}</span>
                      {(syncIndicator !== 'off' || syncActive) && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            syncIndicator === 'error'
                              ? 'bg-danger'
                              : syncIndicator === 'warning'
                              ? 'bg-brand'
                              : 'bg-success'
                          }`}
                        />
                      )}
                    </button>
                  )}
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

                {/* Guide & Tour */}
                <div className="pt-2 border-t border-line-subtle grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSettingsMenu();
                      onOpenGuide();
                    }}
                    className="py-1.5 px-2 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-[11px] font-medium transition inline-flex items-center justify-center gap-1.5"
                  >
                    <BookOpen className="w-3 h-3 text-axiom" />
                    <span>{t.guideOpenBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSettingsMenu();
                      onStartTour();
                    }}
                    className="py-1.5 px-2 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-[11px] font-medium transition inline-flex items-center justify-center gap-1.5"
                  >
                    <Compass className="w-3 h-3 text-brand" />
                    <span>{t.guideStartTourBtn}</span>
                  </button>
                </div>

                {canInstallApp && onInstallApp && (
                  <div className="pt-2 border-t border-line-subtle">
                    <button
                      type="button"
                      onClick={() => {
                        onCloseSettingsMenu();
                        onInstallApp();
                      }}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-success/15 hover:bg-success/20 border border-success/35 text-success text-xs font-medium transition inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.installAppBtn}</span>
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-line-subtle">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseSettingsMenu();
                      onRequestReset();
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-danger/10 hover:bg-danger/15 border border-danger/30 text-danger text-xs font-medium transition inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.resetBtn}</span>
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
