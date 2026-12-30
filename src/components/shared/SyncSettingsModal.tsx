import { Cloud, X } from 'lucide-react';
import type {
  CompanionSyncConfig,
  CourseData,
  CourseProgressState,
  GitHubSyncConfig,
  GitHubSyncRuntimeStatus,
  Locale
} from '../../types';
import type { CompanionConnectionStatus } from '../../hooks/useCompanionSync';
import type { UnknownCoursesMap } from '../../utils/progress';
import type { GitHubPullResult, GitHubPushResult } from '../../utils/sync/githubRepoSync';
import { SyncSettingsSection } from '../ai/SyncSettingsSection';
import { ModalShell } from './ModalShell';
import type { UiTextMap } from '../../i18n';

export interface SyncSettingsModalProps {
  open: boolean;
  onClose: () => void;
  companionConfig: CompanionSyncConfig;
  companionStatus: CompanionConnectionStatus;
  onUpdateCompanionConfig: (next: CompanionSyncConfig) => void;
  githubConfig: GitHubSyncConfig;
  githubSyncStatus?: GitHubSyncRuntimeStatus;
  githubLastSyncedAt?: number | null;
  githubLastError?: string | null;
  githubPendingDirty?: boolean;
  onUpdateGitHubConfig: (next: GitHubSyncConfig) => void;
  onGitHubSyncNow?: (configOverride?: GitHubSyncConfig) => Promise<{ ok: boolean; msg: string }>;
  onGitHubManualPush?: (configOverride?: GitHubSyncConfig) => Promise<GitHubPushResult>;
  onGitHubManualPull?: (configOverride?: GitHubSyncConfig) => Promise<GitHubPullResult>;
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses?: UnknownCoursesMap;
  locale: Locale;
  localeUpdatedAt?: number;
  t: UiTextMap;
  onApplyRemoteProgress: (
    progressByCourse: Record<string, CourseProgressState>,
    locale?: Locale,
    meta?: {
      exportedAt?: string;
      sha?: string;
      etag?: string;
      localeUpdatedAt?: number;
      unknownCourses?: UnknownCoursesMap;
    }
  ) => void;
}

export function SyncSettingsModal({
  open,
  onClose,
  companionConfig,
  companionStatus,
  onUpdateCompanionConfig,
  githubConfig,
  githubSyncStatus,
  githubLastSyncedAt,
  githubLastError,
  githubPendingDirty,
  onUpdateGitHubConfig,
  onGitHubSyncNow,
  onGitHubManualPush,
  onGitHubManualPull,
  courses,
  progressByCourse,
  unknownCourses,
  locale,
  localeUpdatedAt,
  t,
  onApplyRemoteProgress
}: SyncSettingsModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      ariaLabel={t.syncModalTitle || 'Cloud & MCP Sync'}
      backdropClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-4"
      dialogClassName="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden animate-pop"
    >
      {/* Header */}
      <div className="shrink-0 px-4 py-3.5 sm:px-5 border-b border-line-subtle flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink min-w-0">
          <Cloud className="w-4 h-4 text-axiom shrink-0" />
          <span className="truncate">{t.syncModalTitle || 'Cloud & MCP Sync'}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="shrink-0 w-8 h-8 rounded-lg text-ink-muted hover:text-ink hover:bg-elevated flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
        <SyncSettingsSection
          companionConfig={companionConfig}
          companionStatus={companionStatus}
          onUpdateCompanionConfig={onUpdateCompanionConfig}
          githubConfig={githubConfig}
          githubSyncStatus={githubSyncStatus}
          githubLastSyncedAt={githubLastSyncedAt}
          githubLastError={githubLastError}
          githubPendingDirty={githubPendingDirty}
          onUpdateGitHubConfig={onUpdateGitHubConfig}
          onGitHubSyncNow={onGitHubSyncNow}
          onGitHubManualPush={onGitHubManualPush}
          onGitHubManualPull={onGitHubManualPull}
          courses={courses}
          progressByCourse={progressByCourse}
          unknownCourses={unknownCourses}
          locale={locale}
          localeUpdatedAt={localeUpdatedAt}
          t={t}
          onApplyRemoteProgress={(nextProgress, nextLocale, meta) => {
            onClose();
            onApplyRemoteProgress(nextProgress, nextLocale, meta);
          }}
        />
      </div>
    </ModalShell>
  );
}
