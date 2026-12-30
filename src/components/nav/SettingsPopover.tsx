import { useRef } from 'react';
import {
  Bell,
  BellOff,
  BookOpen,
  Cloud,
  Compass,
  Download,
  Infinity as InfinityIcon,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import type { Locale } from '../../types';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import type { ReminderPermissionStatus, StudyReminderConfig } from '../../utils/pwa';
import type { ThemeId } from '../../utils/theme';
import type { UiTextMap } from '../../i18n';

export interface SettingsPopoverProps {
  open: boolean;
  locale: Locale;
  sandboxMode: boolean;
  theme: ThemeId;
  sfxMuted: boolean;
  t: UiTextMap;
  reminderConfig?: StudyReminderConfig;
  reminderStatus?: ReminderPermissionStatus | null;
  syncActive?: boolean;
  syncIndicator?: 'active' | 'warning' | 'error' | 'off';
  canInstallApp?: boolean;
  onClose: () => void;
  onSetLocale: (locale: Locale) => void;
  onToggleSandboxMode: (nextSandbox: boolean) => void;
  onSetTheme: (theme: ThemeId) => void;
  onToggleSfx: () => void;
  onUpdateReminderConfig?: (next: StudyReminderConfig) => void;
  onExportProgress: () => void;
  onImportProgressFile: (file: File) => void;
  onOpenSyncModal?: () => void;
  onOpenGuide: () => void;
  onStartTour: () => void;
  onInstallApp?: () => void;
  onRequestReset: () => void;
}

export function SettingsPopover({
  open,
  locale,
  sandboxMode,
  theme,
  sfxMuted,
  t,
  reminderConfig,
  reminderStatus,
  syncActive = false,
  syncIndicator = 'off',
  canInstallApp,
  onClose,
  onSetLocale,
  onToggleSandboxMode,
  onSetTheme,
  onToggleSfx,
  onUpdateReminderConfig,
  onExportProgress,
  onImportProgressFile,
  onOpenSyncModal,
  onOpenGuide,
  onStartTour,
  onInstallApp,
  onRequestReset
}: SettingsPopoverProps) {
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const settingsDialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(settingsDialogRef, open);

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />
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
            onClick={onClose}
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

        {/* Learning Mode */}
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
            <span className={`w-2 h-2 rounded-full ${sfxMuted ? 'bg-line-strong' : 'bg-success'}`} />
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
                  onUpdateReminderConfig({ ...reminderConfig, enabled: !reminderConfig.enabled })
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
                  onUpdateReminderConfig({ ...reminderConfig, hour: Number(e.target.value) })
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
          <div className="text-[11px] font-medium text-ink-muted">{t.backupSectionTitle}</div>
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
                onClose();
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
              onClose();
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
              onClose();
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
                onClose();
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
              onClose();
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
  );
}
