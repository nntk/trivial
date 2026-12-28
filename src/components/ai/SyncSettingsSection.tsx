import { useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  GitBranch,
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
  Locale
} from '../../types';
import {
  testCompanionHealth,
  validateCompanionUrl
} from '../../utils/sync/companionClient';
import {
  pullProgressFromGitHub,
  pushProgressToGitHub
} from '../../utils/sync/githubRepoSync';
import type { CompanionConnectionStatus } from '../../hooks/useCompanionSync';

export interface SyncSettingsSectionProps {
  companionConfig: CompanionSyncConfig;
  companionStatus: CompanionConnectionStatus;
  onUpdateCompanionConfig: (next: CompanionSyncConfig) => void;
  githubConfig: GitHubSyncConfig;
  onUpdateGitHubConfig: (next: GitHubSyncConfig) => void;
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  locale: Locale;
  t: Record<string, string>;
  onApplyRemoteProgress?: (
    progressByCourse: Record<string, CourseProgressState>,
    locale?: Locale,
    exportedAt?: string
  ) => void;
}

export function SyncSettingsSection({
  companionConfig,
  companionStatus,
  onUpdateCompanionConfig,
  githubConfig,
  onUpdateGitHubConfig,
  courses,
  progressByCourse,
  locale,
  t,
  onApplyRemoteProgress
}: SyncSettingsSectionProps) {
  const [showCompanionToken, setShowCompanionToken] = useState(false);
  const [showGhToken, setShowGhToken] = useState(false);
  const [companionTest, setCompanionTest] = useState<{ ok: boolean; msg: string } | null>(null);
  const [ghStatus, setGhStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [ghBusy, setGhBusy] = useState(false);
  const [showCliHelp, setShowCliHelp] = useState(false);

  const handleTestCompanion = async () => {
    const urlErr = validateCompanionUrl(companionConfig.baseUrl);
    if (urlErr) {
      setCompanionTest({ ok: false, msg: urlErr });
      return;
    }
    const res = await testCompanionHealth(companionConfig.baseUrl);
    setCompanionTest(
      res.ok
        ? { ok: true, msg: t.aiTestOk || 'Connection OK' }
        : { ok: false, msg: res.error || 'Could not reach companion' }
    );
  };

  const handleGhPush = async () => {
    setGhBusy(true);
    setGhStatus(null);
    const res = await pushProgressToGitHub({
      config: githubConfig,
      courses,
      progressByCourse,
      locale
    });
    setGhBusy(false);
    setGhStatus(
      res.ok
        ? { ok: true, msg: t.syncGitHubPushed || 'Synced to private GitHub repo!' }
        : { ok: false, msg: res.error }
    );
  };

  const handleGhPull = async () => {
    setGhBusy(true);
    setGhStatus(null);
    const res = await pullProgressFromGitHub({
      config: githubConfig,
      courses
    });
    setGhBusy(false);
    if (!res.ok) {
      setGhStatus({ ok: false, msg: res.error });
      return;
    }
    if (onApplyRemoteProgress) {
      onApplyRemoteProgress(res.progressByCourse, res.locale, res.exportedAt);
      setGhStatus({
        ok: true,
        msg: t.syncGitHubPulled || 'Remote backup loaded — confirm to apply.'
      });
    } else {
      setGhStatus({ ok: true, msg: 'Remote backup validated.' });
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Personal GitHub Private Repo Sync (BYOS Cross-Device) */}
      <div className="rounded-xl bg-subtle/70 border border-line-subtle p-3.5 space-y-2.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
          <GitBranch className="w-3.5 h-3.5 text-ink" />
          <span>{t.syncGitHubTitle || 'Personal GitHub Private Repo Sync (BYOS)'}</span>
        </div>
        <p className="text-[11px] text-ink-muted leading-relaxed">
          {t.syncGitHubHint ||
            'Sync progress across laptop & tablet using your own private repo and a fine-grained PAT scoped only to that repository (Contents: Read & write).'}
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={githubConfig.owner}
            onChange={(e) => onUpdateGitHubConfig({ ...githubConfig, owner: e.target.value })}
            placeholder="owner"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <input
            type="text"
            value={githubConfig.repo}
            onChange={(e) => onUpdateGitHubConfig({ ...githubConfig, repo: e.target.value })}
            placeholder="trivial-sync"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <input
            type="text"
            value={githubConfig.branch}
            onChange={(e) => onUpdateGitHubConfig({ ...githubConfig, branch: e.target.value })}
            placeholder="main"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <input
            type="text"
            value={githubConfig.filePath}
            onChange={(e) => onUpdateGitHubConfig({ ...githubConfig, filePath: e.target.value })}
            placeholder="trivial-sync.json"
            className="px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
        </div>

        <div className="flex gap-1.5">
          <input
            type={showGhToken ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            value={githubConfig.token}
            onChange={(e) => onUpdateGitHubConfig({ ...githubConfig, token: e.target.value })}
            placeholder="github_pat_..."
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <button
            type="button"
            onClick={() => setShowGhToken((s) => !s)}
            className="px-2 rounded-lg bg-surface border border-line-subtle text-ink-muted hover:text-ink"
            aria-label={t.close}
          >
            {showGhToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer select-none">
          <input
            type="checkbox"
            checked={githubConfig.sessionOnly !== false}
            onChange={(e) =>
              onUpdateGitHubConfig({ ...githubConfig, sessionOnly: e.target.checked })
            }
            className="rounded border-line bg-surface text-brand focus:ring-0"
          />
          <span>{t.aiSessionOnlyLabel}</span>
        </label>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={ghBusy}
            onClick={() => void handleGhPush()}
            className="py-1.5 px-2.5 rounded-lg bg-surface hover:bg-elevated disabled:opacity-50 border border-line-subtle text-[11px] font-medium text-ink transition inline-flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3 h-3 text-success" />
            <span>{t.syncPushBtn || 'Push Now'}</span>
          </button>
          <button
            type="button"
            disabled={ghBusy}
            onClick={() => void handleGhPull()}
            className="py-1.5 px-2.5 rounded-lg bg-surface hover:bg-elevated disabled:opacity-50 border border-line-subtle text-[11px] font-medium text-ink transition inline-flex items-center justify-center gap-1.5"
          >
            <Download className="w-3 h-3 text-axiom" />
            <span>{t.syncPullBtn || 'Pull & Preview'}</span>
          </button>
        </div>

        {ghStatus && (
          <div
            className={`text-[11px] px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1.5 w-full ${
              ghStatus.ok
                ? 'bg-success/10 border-success/35 text-success'
                : 'bg-danger/10 border-danger/35 text-danger'
            }`}
          >
            {ghStatus.ok ? <Check className="w-3 h-3 shrink-0" /> : <X className="w-3 h-3 shrink-0" />}
            <span>{ghStatus.msg}</span>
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
              onUpdateCompanionConfig({ ...companionConfig, enabled: e.target.checked })
            }
            className="rounded border-line bg-surface text-brand focus:ring-0"
          />
          <span>{t.syncCompanionEnable || 'Enable live push to 127.0.0.1 companion'}</span>
        </label>

        <div className="space-y-1.5">
          <input
            type="text"
            value={companionConfig.baseUrl}
            onChange={(e) =>
              onUpdateCompanionConfig({ ...companionConfig, baseUrl: e.target.value })
            }
            placeholder="http://127.0.0.1:4177"
            className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
          />
          <div className="flex gap-1.5">
            <input
              type={showCompanionToken ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={companionConfig.token}
              onChange={(e) =>
                onUpdateCompanionConfig({ ...companionConfig, token: e.target.value })
              }
              placeholder={t.syncTokenPlaceholder || 'Pairing token from ~/.trivial/companion-token'}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line-subtle text-xs font-mono text-ink focus:outline-none focus:border-line-strong"
            />
            <button
              type="button"
              onClick={() => setShowCompanionToken((s) => !s)}
              className="px-2 rounded-lg bg-surface border border-line-subtle text-ink-muted hover:text-ink"
              aria-label={t.close}
            >
              {showCompanionToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={companionConfig.includeProofImage}
              onChange={(e) =>
                onUpdateCompanionConfig({
                  ...companionConfig,
                  includeProofImage: e.target.checked
                })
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
{`tools\\npm.cmd run companion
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
            <span className="truncate">{companionTest.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
