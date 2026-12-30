import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  GitBranch,
  RefreshCw,
  Terminal,
  Upload,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import type {
  CompanionSyncConfig,
  CourseData,
  CourseProgressState,
  GitHubSyncConfig,
  GitHubSyncRuntimeStatus,
  Locale
} from '../../types';
import {
  testCompanionHealth,
  validateCompanionUrl
} from '../../utils/sync/companionClient';
import {
  pullProgressFromGitHub,
  pushProgressToGitHub,
  type GitHubPullResult,
  type GitHubPushResult
} from '../../utils/sync/githubRepoSync';
import type { CompanionConnectionStatus } from '../../hooks/useCompanionSync';
import type { UnknownCoursesMap } from '../../utils/progress';
import {
  buildCommittedCompanionConfig,
  buildCommittedGitHubConfig
} from './syncSettingsHelpers';
import type { UiTextMap } from '../../i18n';

export interface SyncSettingsSectionProps {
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
  onApplyRemoteProgress?: (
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

function formatRelativeTime(ts: number | null | undefined, t: UiTextMap): string {
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return t.syncJustNow || 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return new Date(ts).toLocaleDateString();
}

export function SyncSettingsSection({
  companionConfig,
  companionStatus,
  onUpdateCompanionConfig,
  githubConfig,
  githubSyncStatus = 'off',
  githubLastSyncedAt = null,
  githubLastError = null,
  githubPendingDirty = false,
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
}: SyncSettingsSectionProps) {
  const [showCompanionToken, setShowCompanionToken] = useState(false);
  const [showGhToken, setShowGhToken] = useState(false);
  const [companionTest, setCompanionTest] = useState<{ ok: boolean; msg: string } | null>(null);
  const [companionTesting, setCompanionTesting] = useState(false);
  const companionTestSeqRef = useRef(0);
  const [ghStatus, setGhStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [ghBusy, setGhBusy] = useState(false);
  const [showCliHelp, setShowCliHelp] = useState(false);
  const mountedRef = useRef(true);

  // Buffer text inputs in local draft state so typing filePath or tokens never fires
  // partial-filename GitHub commits or trips Companion's HTTP 429 auth rate limit.
  const [ghDraft, setGhDraft] = useState(() => ({
    owner: githubConfig.owner,
    repo: githubConfig.repo,
    branch: githubConfig.branch,
    filePath: githubConfig.filePath,
    token: githubConfig.token
  }));
  const [compDraft, setCompDraft] = useState(() => ({
    baseUrl: companionConfig.baseUrl,
    token: companionConfig.token
  }));

  useEffect(() => {
    setGhDraft({
      owner: githubConfig.owner,
      repo: githubConfig.repo,
      branch: githubConfig.branch,
      filePath: githubConfig.filePath,
      token: githubConfig.token
    });
  }, [githubConfig.owner, githubConfig.repo, githubConfig.branch, githubConfig.filePath, githubConfig.token]);

  useEffect(() => {
    setCompDraft({
      baseUrl: companionConfig.baseUrl,
      token: companionConfig.token
    });
  }, [companionConfig.baseUrl, companionConfig.token]);

  const ghDraftDirty =
    ghDraft.owner !== githubConfig.owner ||
    ghDraft.repo !== githubConfig.repo ||
    ghDraft.branch !== githubConfig.branch ||
    ghDraft.filePath !== githubConfig.filePath ||
    ghDraft.token !== githubConfig.token;

  const compDraftDirty =
    compDraft.baseUrl !== companionConfig.baseUrl ||
    compDraft.token !== companionConfig.token;

  const commitGhDraft = (patch?: Partial<GitHubSyncConfig>): GitHubSyncConfig => {
    const next = buildCommittedGitHubConfig(githubConfig, ghDraft, patch);
    if (
      patch ||
      ghDraft.owner !== githubConfig.owner ||
      ghDraft.repo !== githubConfig.repo ||
      ghDraft.branch !== githubConfig.branch ||
      ghDraft.filePath !== githubConfig.filePath ||
      ghDraft.token !== githubConfig.token
    ) {
      onUpdateGitHubConfig(next);
    }
    return next;
  };

  const commitCompDraft = (patch?: Partial<CompanionSyncConfig>): CompanionSyncConfig => {
    const next = buildCommittedCompanionConfig(companionConfig, compDraft, patch);
    if (
      patch ||
      compDraft.baseUrl !== companionConfig.baseUrl ||
      compDraft.token !== companionConfig.token
    ) {
      onUpdateCompanionConfig(next);
    }
    return next;
  };

  const saveGhDraft = () => {
    commitGhDraft();
  };

  const saveCompDraft = () => {
    commitCompDraft();
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleTestCompanion = async () => {
    if (companionTesting) return;
    const urlToTest = compDraft.baseUrl;
    const tokenToTest = compDraft.token;
    const urlErr = validateCompanionUrl(urlToTest);
    if (urlErr) {
      setCompanionTest({ ok: false, msg: urlErr });
      return;
    }
    const seq = ++companionTestSeqRef.current;
    setCompanionTesting(true);
    setCompanionTest(null);
    const res = await testCompanionHealth(urlToTest, tokenToTest);
    if (!mountedRef.current || companionTestSeqRef.current !== seq) return;
    setCompanionTesting(false);
    setCompanionTest(
      res.ok
        ? { ok: true, msg: t.aiTestOk || 'Connection OK' }
        : { ok: false, msg: res.error || 'Could not reach companion' }
    );
  };

  const handleGhSyncNow = async () => {
    const committed = commitGhDraft();
    if (!onGitHubSyncNow) {
      await handleGhPush(committed);
      return;
    }
    setGhBusy(true);
    setGhStatus(null);
    const res = await onGitHubSyncNow(committed);
    if (!mountedRef.current) return;
    setGhBusy(false);
    setGhStatus(
      res.ok
        ? { ok: true, msg: t.syncAutoSyncedToast || res.msg || 'Synced with GitHub!' }
        : { ok: false, msg: res.msg }
    );
  };

  const handleGhPush = async (override?: GitHubSyncConfig) => {
    const committed = override ?? commitGhDraft();
    setGhBusy(true);
    setGhStatus(null);
    const res = onGitHubManualPush
      ? await onGitHubManualPush(committed)
      : await pushProgressToGitHub({
          config: committed,
          courses,
          progressByCourse,
          unknownCourses,
          locale,
          localeUpdatedAt
        });
    if (!mountedRef.current) return;
    setGhBusy(false);
    setGhStatus(
      res.ok
        ? { ok: true, msg: t.syncGitHubPushed || 'Synced to private GitHub repo!' }
        : { ok: false, msg: res.error }
    );
  };

  const handleGhPull = async () => {
    const committed = commitGhDraft();
    setGhBusy(true);
    setGhStatus(null);
    const res = onGitHubManualPull
      ? await onGitHubManualPull(committed)
      : await pullProgressFromGitHub({
          config: committed,
          courses
        });
    if (!mountedRef.current) return;
    setGhBusy(false);
    if (!res.ok) {
      setGhStatus({ ok: false, msg: res.error });
      return;
    }
    if (res.notModified) {
      setGhStatus({ ok: true, msg: t.syncAutoUpToDate || 'Already up to date.' });
      return;
    }
    if (onApplyRemoteProgress) {
      onApplyRemoteProgress(res.progressByCourse, res.locale, {
        exportedAt: res.exportedAt,
        sha: res.sha,
        etag: res.etag,
        localeUpdatedAt: res.localeUpdatedAt,
        unknownCourses: res.unknownCourses
      });
      setGhStatus({
        ok: true,
        msg: t.syncGitHubPulled || 'Remote backup loaded — confirm to apply.'
      });
    } else {
      setGhStatus({ ok: true, msg: 'Remote backup validated.' });
    }
  };

  const statusBadge = (() => {
    if (githubSyncStatus === 'pulling' || githubSyncStatus === 'pushing') {
      return {
        icon: <RefreshCw className="w-3 h-3 text-axiom animate-spin" />,
        label: t.syncAutoSyncing || 'syncing…',
        cls: 'text-axiom'
      };
    }
    if (githubSyncStatus === 'synced') {
      const rel = formatRelativeTime(githubLastSyncedAt, t);
      return {
        icon: <Cloud className="w-3 h-3 text-success" />,
        label: rel
          ? `${t.syncAutoSynced || 'synced'} · ${rel}`
          : t.syncAutoSynced || 'synced',
        cls: 'text-success'
      };
    }
    if (githubSyncStatus === 'offline_queued') {
      return {
        icon: <CloudOff className="w-3 h-3 text-brand" />,
        label: t.syncAutoOfflineQueued || 'offline (queued)',
        cls: 'text-brand-text'
      };
    }
    if (githubSyncStatus === 'token_required') {
      return {
        icon: <CloudOff className="w-3 h-3 text-brand" />,
        label: t.syncAutoTokenNeeded || 'token needed',
        cls: 'text-brand-text'
      };
    }
    if (githubSyncStatus === 'error') {
      return {
        icon: <CloudOff className="w-3 h-3 text-danger" />,
        label: t.syncAutoError || 'sync error',
        cls: 'text-danger'
      };
    }
    if (githubSyncStatus === 'idle') {
      return {
        icon: <Cloud className="w-3 h-3 text-axiom" />,
        label: githubPendingDirty
          ? t.syncAutoPending || 'pending'
          : t.syncAutoReady || 'ready',
        cls: 'text-axiom'
      };
    }
    return {
      icon: <Cloud className="w-3 h-3 text-ink-muted" />,
      label: githubPendingDirty
        ? t.syncAutoPending || 'pending'
        : t.syncStatusOff || 'off',
      cls: 'text-ink-muted'
    };
  })();

  const autoSyncOn = Boolean(githubConfig.autoSync);

  return (
    <div className="space-y-4">
      {/* 1. Personal GitHub Private Repo Sync (BYOS Cross-Device + Auto-Sync) */}
      <div className="rounded-xl bg-subtle/70 border border-line-subtle p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <GitBranch className="w-3.5 h-3.5 text-ink" />
            <span>{t.syncGitHubTitle || 'Personal GitHub Private Repo Sync (BYOS)'}</span>
          </div>
          <span className={`inline-flex items-center gap-1 text-[10px] font-mono ${statusBadge.cls}`}>
            {statusBadge.icon}
            <span>{statusBadge.label}</span>
          </span>
        </div>
        <p className="text-[11px] text-ink-muted leading-relaxed">
          {t.syncGitHubHint ||
            'Sync progress across laptop & tablet using your own private repo and a fine-grained PAT scoped only to that repository (Contents: Read & write).'}
        </p>

        <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer select-none rounded-lg bg-surface/70 border border-line-subtle px-2.5 py-2">
          <input
            type="checkbox"
            checked={autoSyncOn}
            onChange={(e) =>
              commitGhDraft({
                enabled: e.target.checked || githubConfig.enabled,
                autoSync: e.target.checked
              })
            }
            className="mt-0.5 rounded border-line bg-surface text-brand focus:ring-0"
          />
          <span className="leading-snug">
            <span className="font-semibold text-ink block">
              {t.syncAutoToggleLabel || 'Auto-Sync with GitHub (pull on launch, debounced push)'}
            </span>
            <span className="text-[11px] text-ink-muted block">
              {t.syncAutoToggleHint ||
                'Automatically merges remote changes on startup/tab return and pushes batched progress after ~20s (conflict-safe across devices).'}
            </span>
          </span>
        </label>

        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={ghDraft.owner}
            onChange={(e) => setGhDraft((d) => ({ ...d, owner: e.target.value }))}
            placeholder="owner"
            aria-label="GitHub owner"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <input
            type="text"
            value={ghDraft.repo}
            onChange={(e) => setGhDraft((d) => ({ ...d, repo: e.target.value }))}
            placeholder="trivial-sync"
            aria-label="GitHub repository"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <input
            type="text"
            value={ghDraft.branch}
            onChange={(e) => setGhDraft((d) => ({ ...d, branch: e.target.value }))}
            placeholder="main"
            aria-label="GitHub branch"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <input
            type="text"
            value={ghDraft.filePath}
            onChange={(e) => setGhDraft((d) => ({ ...d, filePath: e.target.value }))}
            placeholder="trivial-sync.json"
            aria-label="Sync file path"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
        </div>

        <div className="flex gap-1.5">
          <input
            type={showGhToken ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            value={ghDraft.token}
            onChange={(e) => setGhDraft((d) => ({ ...d, token: e.target.value }))}
            placeholder="github_pat_..."
            aria-label="GitHub fine-grained token"
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <button
            type="button"
            onClick={() => setShowGhToken((s) => !s)}
            className="px-2 rounded-lg bg-surface border border-line-subtle text-ink-muted hover:text-ink"
            aria-label={showGhToken ? t.hideTokenLabel || 'Hide token' : t.showTokenLabel || 'Show token'}
          >
            {showGhToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={saveGhDraft}
            disabled={!ghDraftDirty}
            className="px-2.5 py-1.5 rounded-lg bg-brand text-ink-inverse disabled:opacity-40 text-xs font-semibold transition inline-flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{t.syncSaveBtn || 'Save'}</span>
          </button>
        </div>

        <label className="flex items-start gap-2 text-[11px] text-ink-muted cursor-pointer select-none">
          <input
            type="checkbox"
            checked={githubConfig.sessionOnly !== false}
            onChange={(e) =>
              commitGhDraft({ sessionOnly: e.target.checked })
            }
            className="mt-0.5 rounded border-line bg-surface text-brand focus:ring-0"
          />
          <span className="leading-snug">
            <span>{t.aiSessionOnlyLabel}</span>
            {autoSyncOn && githubConfig.sessionOnly !== false && (
              <span className="block text-brand-text mt-0.5">
                {t.syncAutoSessionHint ||
                  'Uncheck on personal devices so Auto-Sync resumes automatically after closing the browser.'}
              </span>
            )}
          </span>
        </label>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={ghBusy}
            onClick={() => void handleGhSyncNow()}
            className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold transition inline-flex items-center justify-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${ghBusy ? 'animate-spin' : ''}`} />
            <span>{t.syncNowBtn || 'Sync Now'}</span>
          </button>
          <button
            type="button"
            disabled={ghBusy}
            onClick={() => void handleGhPush()}
            className="py-1.5 px-2 rounded-lg bg-surface hover:bg-elevated disabled:opacity-50 border border-line-subtle text-[11px] font-medium text-ink transition inline-flex items-center justify-center gap-1"
          >
            <Upload className="w-3 h-3 text-success" />
            <span>{t.syncPushBtn || 'Push Now'}</span>
          </button>
          <button
            type="button"
            disabled={ghBusy}
            onClick={() => void handleGhPull()}
            className="py-1.5 px-2 rounded-lg bg-surface hover:bg-elevated disabled:opacity-50 border border-line-subtle text-[11px] font-medium text-ink transition inline-flex items-center justify-center gap-1"
          >
            <Download className="w-3 h-3 text-axiom" />
            <span>{t.syncPullBtn || 'Pull & Preview'}</span>
          </button>
        </div>

        {(ghStatus || (githubSyncStatus === 'error' && githubLastError)) && (
          <div
            className={`text-[11px] px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1.5 w-full ${
              ghStatus?.ok
                ? 'bg-success/10 border-success/35 text-success'
                : 'bg-danger/10 border-danger/35 text-danger'
            }`}
          >
            {ghStatus?.ok ? (
              <Check className="w-3 h-3 shrink-0" />
            ) : (
              <X className="w-3 h-3 shrink-0" />
            )}
            <span className="break-words">{ghStatus?.msg || githubLastError}</span>
          </div>
        )}
      </div>

      {/* 2. Local Companion & Gemini CLI (MCP) */}
      <div className="rounded-xl bg-subtle/70 border border-line-subtle p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Terminal className="w-3.5 h-3.5 text-axiom" />
            <span>{t.syncCompanionTitle || 'Local Companion & MCP (Desktop)'}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-ink-muted">
            {companionStatus === 'connected' ? (
              <Wifi className="w-3 h-3 text-success" />
            ) : (
              <WifiOff className="w-3 h-3" />
            )}
            <span>
              {companionStatus === 'connected'
                ? t.syncStatusConnected || 'connected'
                : companionStatus === 'offline'
                ? t.syncStatusOffline || 'offline'
                : t.syncStatusOff || 'off'}
            </span>
          </span>
        </div>

        <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={companionConfig.enabled}
            onChange={(e) =>
              commitCompDraft({ enabled: e.target.checked })
            }
            className="rounded border-line bg-surface text-brand focus:ring-0"
          />
          <span>{t.syncCompanionEnable || 'Enable live push to 127.0.0.1 companion'}</span>
        </label>

        <div className="space-y-1.5">
          <input
            type="text"
            value={compDraft.baseUrl}
            onChange={(e) => setCompDraft((d) => ({ ...d, baseUrl: e.target.value }))}
            placeholder="http://127.0.0.1:4177"
            aria-label="Local companion URL"
            className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <div className="flex gap-1.5">
            <input
              type={showCompanionToken ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={compDraft.token}
              onChange={(e) => setCompDraft((d) => ({ ...d, token: e.target.value }))}
              placeholder={t.syncTokenPlaceholder || 'Pairing token from ~/.trivial/companion-token'}
              aria-label="Companion pairing token"
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
            />
            <button
              type="button"
              onClick={() => setShowCompanionToken((s) => !s)}
              className="px-2 rounded-lg bg-surface border border-line-subtle text-ink-muted hover:text-ink"
              aria-label={
                showCompanionToken
                  ? t.hideTokenLabel || 'Hide token'
                  : t.showTokenLabel || 'Show token'
              }
            >
              {showCompanionToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={saveCompDraft}
              disabled={!compDraftDirty}
              className="px-2.5 py-1.5 rounded-lg bg-brand text-ink-inverse disabled:opacity-40 text-xs font-semibold transition inline-flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t.syncSaveBtn || 'Save'}</span>
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={companionConfig.sessionOnly !== false}
              onChange={(e) =>
                commitCompDraft({ sessionOnly: e.target.checked })
              }
              className="rounded border-line bg-surface text-brand focus:ring-0"
            />
            <span>{t.aiSessionOnlyLabel}</span>
          </label>
          <label className="flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={companionConfig.includeProofImage}
              onChange={(e) =>
                commitCompDraft({ includeProofImage: e.target.checked })
              }
              className="rounded border-line bg-surface text-brand focus:ring-0"
            />
            <span>{t.syncIncludePng || 'Sync active handwritten proof PNG'}</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void handleTestCompanion()}
            className="px-2.5 py-1 rounded-lg bg-surface hover:bg-elevated border border-line-subtle text-[11px] font-medium text-ink transition"
          >
            {t.aiTestBtn}
          </button>
          <button
            type="button"
            onClick={() => setShowCliHelp((s) => !s)}
            className="px-2.5 py-1 rounded-lg bg-surface hover:bg-elevated border border-line-subtle text-[11px] text-ink-secondary transition"
          >
            {t.syncSetupStepsBtn || 'Setup commands'}
          </button>
        </div>

        {showCliHelp && (
          <pre className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-[10px] font-mono text-slate-200 overflow-x-auto leading-relaxed">
{`# macOS / Linux / Node on PATH:
npm run companion
npm run mcp:config

# Windows (portable toolchain):
tools\\npm.cmd run companion
tools\\npm.cmd run mcp:config`}
          </pre>
        )}

        {companionTest && (
          <div
            className={`text-[11px] px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1.5 w-full ${
              companionTest.ok
                ? 'bg-success/10 border-success/35 text-success'
                : 'bg-danger/10 border-danger/35 text-danger'
            }`}
          >
            {companionTest.ok ? <Check className="w-3 h-3 shrink-0" /> : <X className="w-3 h-3 shrink-0" />}
            <span className="break-words">{companionTest.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
