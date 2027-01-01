import type {
  CourseData,
  CourseProgressState,
  GitHubSyncConfig,
  GitHubSyncRuntimeStatus,
  Locale
} from '../../types';
import type { UnknownCoursesMap } from '../progress';
import {
  buildGitHubRepoKey,
  loadGitHubSyncMeta,
  normalizeGitHubConfig,
  pullProgressFromGitHub,
  pushProgressToGitHub,
  saveGitHubSyncMeta,
  type GitHubSyncMeta
} from './githubRepoSync';
import { computeProgressFingerprint, mergeAllProgress } from './progressMerge';

export const RATE_LIMIT_BACKOFF_MS = 60_000;
export const MAX_CONFLICT_RETRIES = 2;
const MAX_QUEUED_DRAIN_PASSES = 4;

export interface GitHubSyncRunOptions {
  keepalive?: boolean;
  forcePullCheck?: boolean;
  /** Skip the early "Up to date" no-op exit when the user explicitly clicked Push Now. */
  forcePush?: boolean;
  /** Per-invocation config override so in-flight retries & locks stay bound to the caller's target repo. */
  configOverride?: GitHubSyncConfig;
}

export interface GitHubSyncRunResult {
  ok: boolean;
  msg: string;
  sha?: string;
  committedAt?: string;
}

export interface GitHubSyncStatePatch {
  status?: GitHubSyncRuntimeStatus;
  lastSyncedAt?: number | null;
  lastError?: string | null;
  pendingDirty?: boolean;
}

export interface GitHubSyncRunnerDeps {
  getConfig: () => GitHubSyncConfig;
  getRepoKey: () => string;
  getCourses: () => CourseData[];
  getProgress: () => Record<string, CourseProgressState>;
  getUnknownCourses?: () => UnknownCoursesMap;
  getLocale: () => Locale;
  getLocaleUpdatedAt: () => number;
  isOnline?: () => boolean;
  now?: () => number;
  loadMeta?: (repoKey: string) => GitHubSyncMeta;
  saveMeta?: (meta: GitHubSyncMeta) => void;
  pull?: typeof pullProgressFromGitHub;
  push?: typeof pushProgressToGitHub;
  onApplyMerged: (
    nextByCourse: Record<string, CourseProgressState>,
    nextLocale: Locale,
    nextLocaleUpdatedAt?: number,
    nextUnknownCourses?: UnknownCoursesMap
  ) => void;
  onClearTimers?: () => void;
  onStateChange?: (patch: GitHubSyncStatePatch) => void;
}

export interface GitHubSyncRunner {
  run: (options?: GitHubSyncRunOptions) => Promise<GitHubSyncRunResult>;
  isInFlight: () => boolean;
}

/**
 * Framework-agnostic pull-merge-push coordinator for GitHub BYOS Auto-Sync:
 * - Serializes overlapping calls by coalescing queued options (never silently drops edits)
 * - Re-checks semantic fingerprint after each push so edits made mid-upload stay dirty & flush
 * - Handles conditional `304 Not Modified`, initial repo bootstrap (`404`), and bounded `409` retries
 */
export function createGitHubSyncRunner(deps: GitHubSyncRunnerDeps): GitHubSyncRunner {
  const isOnline =
    deps.isOnline ||
    (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  const nowFn = deps.now || (() => Date.now());
  const loadMeta = deps.loadMeta || loadGitHubSyncMeta;
  const saveMeta = deps.saveMeta || saveGitHubSyncMeta;
  const pullFn = deps.pull || pullProgressFromGitHub;
  const pushFn = deps.push || pushProgressToGitHub;

  let inFlight = false;
  let backoffUntil = 0;
  let queued: GitHubSyncRunOptions | null = null;
  let queuedWaiters: Array<(res: GitHubSyncRunResult) => void> = [];

  const emit = (patch: GitHubSyncStatePatch) => {
    deps.onStateChange?.(patch);
  };

  const executeOnce = async (
    options?: GitHubSyncRunOptions
  ): Promise<GitHubSyncRunResult> => {
    const cfg = options?.configOverride
      ? normalizeGitHubConfig(options.configOverride)
      : deps.getConfig();
    const key = options?.configOverride ? buildGitHubRepoKey(cfg) : deps.getRepoKey();
    if (!cfg.owner || !cfg.repo) {
      return { ok: false, msg: 'GitHub owner and repo are required.' };
    }
    if (!cfg.token) {
      emit({ status: 'token_required' });
      return { ok: false, msg: 'GitHub token required.' };
    }
    if (!isOnline()) {
      const meta = loadMeta(key);
      saveMeta({ ...meta, pendingDirty: true });
      emit({ pendingDirty: true, status: 'offline_queued' });
      return { ok: false, msg: 'Offline — changes queued.' };
    }
    if (nowFn() < backoffUntil) {
      return { ok: false, msg: 'Rate-limit backoff active.' };
    }

    deps.onClearTimers?.();

    let meta = loadMeta(key);
    let workingCourses = deps.getCourses();
    let workingProgress = deps.getProgress();
    let workingUnknownCourses: UnknownCoursesMap = deps.getUnknownCourses?.() ?? {};
    let workingLocale = deps.getLocale();
    let workingLocaleUpdatedAt = deps.getLocaleUpdatedAt();

    // 1. Optional Pull & Merge phase (boot, tab return, manual Sync Now)
    if (options?.forcePullCheck) {
      emit({ status: 'pulling' });
      const pullRes = await pullFn({
        config: cfg,
        courses: workingCourses,
        ifNoneMatch: meta.lastEtag
      });

      if (!pullRes.ok) {
        if (pullRes.notFound) {
          // Brand-new private repo with no trivial-sync.json yet -> re-read latest live state and proceed to initial push
          meta = { ...loadMeta(key), lastSyncedSha: '', lastEtag: undefined };
          saveMeta(meta);
          workingCourses = deps.getCourses();
          workingProgress = deps.getProgress();
          workingUnknownCourses = deps.getUnknownCourses?.() ?? {};
          workingLocale = deps.getLocale();
          workingLocaleUpdatedAt = deps.getLocaleUpdatedAt();
        } else {
          if (pullRes.rateLimited) {
            backoffUntil = nowFn() + RATE_LIMIT_BACKOFF_MS;
          }
          emit({ status: 'error', lastError: pullRes.error });
          return { ok: false, msg: pullRes.error };
        }
      } else if (pullRes.notModified) {
        // Re-read latest live state in case user studied while conditional GET was in flight
        const syncedTime = nowFn();
        meta = {
          ...loadMeta(key),
          lastEtag: pullRes.etag ?? meta.lastEtag,
          lastSyncedAt: syncedTime
        };
        saveMeta(meta);
        workingCourses = deps.getCourses();
        workingProgress = deps.getProgress();
        workingUnknownCourses = deps.getUnknownCourses?.() ?? {};
        workingLocale = deps.getLocale();
        workingLocaleUpdatedAt = deps.getLocaleUpdatedAt();
      } else {
        // Re-read latest local state in case user studied while GET was in flight
        workingCourses = deps.getCourses();
        const latestLocalProgress = deps.getProgress();
        const latestLocalUnknown = deps.getUnknownCourses?.() ?? {};
        const latestLocalLocale = deps.getLocale();
        const latestLocalLocaleUpdatedAt = deps.getLocaleUpdatedAt();

        const merged = mergeAllProgress({
          courses: workingCourses,
          localByCourse: latestLocalProgress,
          localUnknownCourses: latestLocalUnknown,
          localLocale: latestLocalLocale,
          localLocaleUpdatedAt: latestLocalLocaleUpdatedAt,
          remoteByCourse: pullRes.progressByCourse,
          remoteUnknownCourses: pullRes.unknownCourses,
          remoteLocale: pullRes.locale,
          remoteLocaleUpdatedAt: pullRes.localeUpdatedAt,
          remoteExportedAt: pullRes.exportedAt
        });
        workingProgress = merged.mergedByCourse;
        workingUnknownCourses = merged.mergedUnknownCourses;
        workingLocale = merged.mergedLocale;
        workingLocaleUpdatedAt = merged.mergedLocaleUpdatedAt;

        if (merged.changedLocally) {
          deps.onApplyMerged(
            workingProgress,
            workingLocale,
            workingLocaleUpdatedAt,
            workingUnknownCourses
          );
        }

        const syncedTime = nowFn();
        meta = {
          repoKey: key,
          lastSyncedSha: pullRes.sha,
          lastEtag: pullRes.etag,
          lastSyncedAt: syncedTime,
          lastSyncedFingerprint: merged.needsPush
            ? meta.lastSyncedFingerprint
            : merged.mergedFingerprint,
          pendingDirty: merged.needsPush
        };
        saveMeta(meta);

        if (!merged.needsPush) {
          emit({
            lastSyncedAt: syncedTime,
            pendingDirty: false,
            lastError: null,
            status: 'synced'
          });
          return { ok: true, msg: 'Up to date.', sha: meta.lastSyncedSha };
        }
      }
    }

    // Check if local state actually differs from last synced fingerprint
    const currentFp = computeProgressFingerprint(
      workingCourses,
      workingProgress,
      workingLocale,
      workingUnknownCourses
    );
    if (
      !options?.forcePush &&
      meta.lastSyncedSha &&
      meta.lastSyncedFingerprint === currentFp &&
      !meta.pendingDirty
    ) {
      emit({ pendingDirty: false, lastError: null, status: 'synced' });
      return { ok: true, msg: 'Up to date.', sha: meta.lastSyncedSha };
    }

    // 2. Push with optimistic concurrency (`expectedSha`) + bounded 409 pull-merge-retry loop
    emit({ status: 'pushing' });
    let attempt = 0;
    while (attempt <= MAX_CONFLICT_RETRIES) {
      const pushRes = await pushFn({
        config: cfg,
        courses: workingCourses,
        progressByCourse: workingProgress,
        unknownCourses: workingUnknownCourses,
        locale: workingLocale,
        localeUpdatedAt: workingLocaleUpdatedAt || undefined,
        expectedSha: meta.lastSyncedSha || undefined,
        failIfRemoteExists: !meta.lastSyncedSha,
        keepalive: options?.keepalive && attempt === 0
      });

      if (pushRes.ok) {
        const now = nowFn();
        const syncedFp = computeProgressFingerprint(
          workingCourses,
          workingProgress,
          workingLocale,
          workingUnknownCourses
        );
        // Re-check live state in case the student mutated progress/locale while PUT was in flight
        const liveFp = computeProgressFingerprint(
          deps.getCourses(),
          deps.getProgress(),
          deps.getLocale(),
          deps.getUnknownCourses?.() ?? {}
        );
        const stillDirty = liveFp !== syncedFp;

        const nextMeta: GitHubSyncMeta = {
          repoKey: key,
          lastSyncedSha: pushRes.sha,
          lastEtag: undefined, // ETag invalidated by our own commit; refreshed on next pull
          lastSyncedAt: now,
          lastSyncedFingerprint: syncedFp,
          pendingDirty: stillDirty
        };
        saveMeta(nextMeta);

        if (stillDirty) {
          // Preserve dirty flag and queue an immediate follow-up push so mid-flight edits are never lost
          emit({ lastSyncedAt: now, pendingDirty: true, lastError: null });
          queued = {
            forcePullCheck: Boolean(queued?.forcePullCheck),
            keepalive: Boolean(queued?.keepalive || options?.keepalive),
            forcePush: Boolean(queued?.forcePush),
            configOverride: queued?.configOverride ?? options?.configOverride
          };
          return {
            ok: true,
            msg: 'Synced to GitHub; flushing newer local edits.',
            sha: pushRes.sha,
            committedAt: pushRes.committedAt
          };
        }

        emit({
          lastSyncedAt: now,
          pendingDirty: false,
          lastError: null,
          status: 'synced'
        });
        return {
          ok: true,
          msg: 'Synced to GitHub.',
          sha: pushRes.sha,
          committedAt: pushRes.committedAt
        };
      }

      if (pushRes.conflict && attempt < MAX_CONFLICT_RETRIES) {
        attempt += 1;
        const freshPull = await pullFn({
          config: cfg,
          courses: workingCourses
        });
        if (!freshPull.ok || freshPull.notModified) {
          if (!freshPull.ok && freshPull.notFound) {
            // Remote file was deleted externally: clear stale SHA and retry creating it
            meta = { ...meta, lastSyncedSha: '', lastEtag: undefined };
            saveMeta(meta);
            continue;
          }
          const errMsg = !freshPull.ok ? freshPull.error : 'Conflict resolution failed.';
          emit({ lastError: errMsg, status: 'error' });
          return { ok: false, msg: errMsg };
        }
        // Re-read latest local state in case user studied during the network roundtrip
        workingCourses = deps.getCourses();
        const merged = mergeAllProgress({
          courses: workingCourses,
          localByCourse: deps.getProgress(),
          localUnknownCourses: deps.getUnknownCourses?.() ?? {},
          localLocale: deps.getLocale(),
          localLocaleUpdatedAt: deps.getLocaleUpdatedAt(),
          remoteByCourse: freshPull.progressByCourse,
          remoteUnknownCourses: freshPull.unknownCourses,
          remoteLocale: freshPull.locale,
          remoteLocaleUpdatedAt: freshPull.localeUpdatedAt,
          remoteExportedAt: freshPull.exportedAt
        });
        workingProgress = merged.mergedByCourse;
        workingUnknownCourses = merged.mergedUnknownCourses;
        workingLocale = merged.mergedLocale;
        workingLocaleUpdatedAt = merged.mergedLocaleUpdatedAt;

        if (merged.changedLocally) {
          deps.onApplyMerged(
            workingProgress,
            workingLocale,
            workingLocaleUpdatedAt,
            workingUnknownCourses
          );
        }

        meta = {
          repoKey: key,
          lastSyncedSha: freshPull.sha,
          lastEtag: freshPull.etag,
          lastSyncedAt: meta.lastSyncedAt,
          lastSyncedFingerprint: merged.needsPush
            ? meta.lastSyncedFingerprint
            : merged.mergedFingerprint,
          pendingDirty: merged.needsPush
        };
        saveMeta(meta);

        if (!merged.needsPush) {
          const now = nowFn();
          const liveFp = computeProgressFingerprint(
            deps.getCourses(),
            deps.getProgress(),
            deps.getLocale(),
            deps.getUnknownCourses?.() ?? {}
          );
          const stillDirty = liveFp !== merged.mergedFingerprint;
          saveMeta({ ...meta, lastSyncedAt: now, pendingDirty: stillDirty });
          if (stillDirty) {
            emit({ lastSyncedAt: now, pendingDirty: true, lastError: null });
            queued = {
              forcePullCheck: Boolean(queued?.forcePullCheck),
              keepalive: Boolean(queued?.keepalive || options?.keepalive),
              configOverride: queued?.configOverride ?? options?.configOverride
            };
          } else {
            emit({
              lastSyncedAt: now,
              pendingDirty: false,
              lastError: null,
              status: 'synced'
            });
          }
          return { ok: true, msg: 'Merged remote changes.' };
        }
        continue;
      }

      if (pushRes.rateLimited) {
        backoffUntil = nowFn() + RATE_LIMIT_BACKOFF_MS;
      }
      saveMeta({ ...meta, pendingDirty: true });
      emit({ pendingDirty: true, lastError: pushRes.error, status: 'error' });
      return { ok: false, msg: pushRes.error };
    }
    /* istanbul ignore next */
    return { ok: false, msg: 'Conflict retry limit reached.' };
  };

  const resolveLockKey = (options?: GitHubSyncRunOptions): string =>
    options?.configOverride
      ? buildGitHubRepoKey(normalizeGitHubConfig(options.configOverride))
      : deps.getRepoKey();

  const runWithCrossTabLock = async <T>(lockKey: string, fn: () => Promise<T>): Promise<T> => {
    const locks =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as {
            locks?: { request: <R>(name: string, cb: () => Promise<R>) => Promise<R> };
          }).locks
        : undefined;
    if (locks && typeof locks.request === 'function') {
      return locks.request(`trivial_github_sync:${lockKey}`, fn);
    }
    return fn();
  };

  const run = async (options?: GitHubSyncRunOptions): Promise<GitHubSyncRunResult> => {
    if (inFlight) {
      queued = {
        forcePullCheck: Boolean(queued?.forcePullCheck || options?.forcePullCheck),
        keepalive: Boolean(queued?.keepalive || options?.keepalive),
        forcePush: Boolean(queued?.forcePush || options?.forcePush),
        configOverride: options?.configOverride ?? queued?.configOverride
      };
      return new Promise<GitHubSyncRunResult>((resolve) => {
        queuedWaiters.push(resolve);
      });
    }

    inFlight = true;
    let lastRes: GitHubSyncRunResult = { ok: false, msg: 'Sync failed.' };
    try {
      lastRes = await runWithCrossTabLock(resolveLockKey(options), () => executeOnce(options));
      let drainCount = 0;
      while (queued !== null && drainCount < MAX_QUEUED_DRAIN_PASSES) {
        const nextOpts = queued;
        const waiters = queuedWaiters;
        queued = null;
        queuedWaiters = [];
        drainCount += 1;
        lastRes = await runWithCrossTabLock(resolveLockKey(nextOpts), () => executeOnce(nextOpts));
        for (const w of waiters) w(lastRes);
      }
      if (queued !== null) {
        // Reached drain pass cap while edits kept arriving: leave pendingDirty=true,
        // reset status to idle, and inform deferred callers rather than echoing lastRes.
        queued = null;
        const deferredWaiters = queuedWaiters;
        queuedWaiters = [];
        emit({ status: 'idle', pendingDirty: true });
        const deferredRes: GitHubSyncRunResult = {
          ok: false,
          msg: 'Sync deferred — pending changes queued.'
        };
        for (const w of deferredWaiters) w(deferredRes);
      }
      return lastRes;
    } catch (err) {
      lastRes = { ok: false, msg: err instanceof Error ? err.message : 'Sync failed.' };
      throw err;
    } finally {
      queued = null;
      if (queuedWaiters.length > 0) {
        const waiters = queuedWaiters;
        queuedWaiters = [];
        for (const w of waiters) w(lastRes);
      }
      inFlight = false;
    }
  };

  return {
    run,
    isInFlight: () => inFlight
  };
}
