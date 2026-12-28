import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CourseData,
  CourseProgressState,
  GitHubSyncConfig,
  GitHubSyncRuntimeStatus,
  Locale
} from '../types';
import {
  GITHUB_SYNC_META_STORAGE_KEY,
  GITHUB_SYNC_STORAGE_KEY,
  buildGitHubRepoKey,
  loadGitHubSyncConfig,
  loadGitHubSyncMeta,
  normalizeGitHubConfig,
  pullProgressFromGitHub,
  pushProgressToGitHub,
  saveGitHubSyncMeta,
  type GitHubPullResult,
  type GitHubPushResult,
  type GitHubSyncMeta
} from '../utils/sync/githubRepoSync';
import {
  computeProgressFingerprint,
  mergeAllProgress
} from '../utils/sync/progressMerge';

const PUSH_DEBOUNCE_MS = 20_000;
const PUSH_MAX_WAIT_MS = 90_000;
const RETURN_PULL_THRESHOLD_MS = 60_000;
const RATE_LIMIT_BACKOFF_MS = 60_000;
const MAX_CONFLICT_RETRIES = 2;

export interface UseGitHubAutoSyncParams {
  config: GitHubSyncConfig;
  detailsReady: boolean;
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  locale: Locale;
  onConfigExternalChange?: (next: GitHubSyncConfig) => void;
  onApplyMergedProgress: (
    nextByCourse: Record<string, CourseProgressState>,
    nextLocale: Locale
  ) => void;
}

export interface UseGitHubAutoSyncReturn {
  status: GitHubSyncRuntimeStatus;
  lastSyncedAt: number | null;
  lastError: string | null;
  pendingDirty: boolean;
  syncNow: () => Promise<{ ok: boolean; msg: string }>;
  manualPush: () => Promise<GitHubPushResult>;
  manualPullPreview: () => Promise<GitHubPullResult>;
  recordManualPullConfirmed: (
    sha: string,
    etag?: string,
    appliedProgress?: Record<string, CourseProgressState>,
    appliedLocale?: Locale
  ) => void;
}

/**
 * Automatic, conflict-safe cross-device synchronization against the user's private
 * `trivial-sync` GitHub repository:
 *  - Conditional `If-None-Match` (`304 Not Modified`) pull on boot & tab return
 *  - Debounced auto-push (20s idle / 90s max-wait) + immediate flush on tab hide / reconnect
 *  - Automatic HTTP 409 conflict resolution via deterministic CRDT/LWW merge + bounded retry
 */
export function useGitHubAutoSync({
  config,
  detailsReady,
  courses,
  progressByCourse,
  locale,
  onConfigExternalChange,
  onApplyMergedProgress
}: UseGitHubAutoSyncParams): UseGitHubAutoSyncReturn {
  const norm = normalizeGitHubConfig(config);
  const repoKey = buildGitHubRepoKey(norm);
  const hasRepo = Boolean(norm.owner && norm.repo);
  const autoEnabled = Boolean(norm.autoSync && hasRepo);

  const [status, setStatus] = useState<GitHubSyncRuntimeStatus>(() => {
    if (!autoEnabled) return 'off';
    if (!norm.token) return 'token_required';
    return typeof navigator !== 'undefined' && navigator.onLine === false
      ? 'offline_queued'
      : 'idle';
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(
    () => loadGitHubSyncMeta(repoKey).lastSyncedAt ?? null
  );
  const [lastError, setLastError] = useState<string | null>(null);
  const [pendingDirty, setPendingDirty] = useState<boolean>(
    () => Boolean(loadGitHubSyncMeta(repoKey).pendingDirty)
  );

  // Latest-value refs so async timers and lifecycle listeners never read stale closures
  const configRef = useRef(norm);
  configRef.current = norm;
  const repoKeyRef = useRef(repoKey);
  repoKeyRef.current = repoKey;
  const coursesRef = useRef(courses);
  coursesRef.current = courses;
  const progressRef = useRef(progressByCourse);
  progressRef.current = progressByCourse;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const applyMergedRef = useRef(onApplyMergedProgress);
  applyMergedRef.current = onApplyMergedProgress;

  const mountedRef = useRef(true);
  const syncInFlightRef = useRef(false);
  const bootSyncedRepoRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const firstDirtyAtRef = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);
  const backoffUntilRef = useRef<number>(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const clearPushTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    firstDirtyAtRef.current = null;
  }, []);

  // Refresh displayed meta when switching target repo/branch/path
  useEffect(() => {
    const meta = loadGitHubSyncMeta(repoKey);
    setLastSyncedAt(meta.lastSyncedAt ?? null);
    setPendingDirty(Boolean(meta.pendingDirty));
    setLastError(null);
    if (!autoEnabled) {
      setStatus('off');
    } else if (!norm.token) {
      setStatus('token_required');
    } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline_queued');
    } else {
      setStatus(meta.lastSyncedAt ? 'synced' : 'idle');
    }
  }, [repoKey, autoEnabled, norm.token]);

  // Multi-tab sync for GitHub config & sync cursor metadata
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === GITHUB_SYNC_STORAGE_KEY && onConfigExternalChange) {
        onConfigExternalChange(loadGitHubSyncConfig());
      } else if (e.key === GITHUB_SYNC_META_STORAGE_KEY) {
        const meta = loadGitHubSyncMeta(repoKeyRef.current);
        setLastSyncedAt(meta.lastSyncedAt ?? null);
        setPendingDirty(Boolean(meta.pendingDirty));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [onConfigExternalChange]);

  const executePushWithConflictRecovery = useCallback(
    async (options?: { keepalive?: boolean; forcePullCheck?: boolean }): Promise<{ ok: boolean; msg: string }> => {
      const cfg = configRef.current;
      const key = repoKeyRef.current;
      if (!cfg.owner || !cfg.repo) {
        return { ok: false, msg: 'GitHub owner and repo are required.' };
      }
      if (!cfg.token) {
        if (mountedRef.current) setStatus('token_required');
        return { ok: false, msg: 'GitHub token required.' };
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const meta = loadGitHubSyncMeta(key);
        saveGitHubSyncMeta({ ...meta, pendingDirty: true });
        if (mountedRef.current) {
          setPendingDirty(true);
          setStatus('offline_queued');
        }
        return { ok: false, msg: 'Offline — changes queued.' };
      }
      if (Date.now() < backoffUntilRef.current) {
        return { ok: false, msg: 'Rate-limit backoff active.' };
      }
      if (syncInFlightRef.current) {
        return { ok: true, msg: 'Sync already in progress.' };
      }

      syncInFlightRef.current = true;
      clearPushTimers();

      try {
        let meta = loadGitHubSyncMeta(key);
        let workingCourses = coursesRef.current;
        let workingProgress = progressRef.current;
        let workingLocale = localeRef.current;

        // 1. Optional Pull & Merge phase (boot, tab return, manual Sync Now)
        if (options?.forcePullCheck) {
          if (mountedRef.current) setStatus('pulling');
          const pullRes = await pullProgressFromGitHub({
            config: cfg,
            courses: workingCourses,
            ifNoneMatch: meta.lastEtag
          });

          if (!pullRes.ok) {
            if (pullRes.notFound) {
              // Brand-new private repo with no trivial-sync.json yet -> proceed to initial push!
              meta = { ...meta, lastSyncedSha: '', lastEtag: undefined };
              saveGitHubSyncMeta(meta);
            } else {
              if (pullRes.rateLimited) {
                backoffUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS;
              }
              if (mountedRef.current) {
                setStatus(pullRes.authError ? 'error' : 'error');
                setLastError(pullRes.error);
              }
              return { ok: false, msg: pullRes.error };
            }
          } else if (!pullRes.notModified) {
            const merged = mergeAllProgress({
              courses: workingCourses,
              localByCourse: workingProgress,
              localLocale: workingLocale,
              remoteByCourse: pullRes.progressByCourse,
              remoteLocale: pullRes.locale,
              remoteExportedAt: pullRes.exportedAt
            });
            workingProgress = merged.mergedByCourse;
            workingLocale = merged.mergedLocale;

            if (merged.changedLocally) {
              progressRef.current = workingProgress;
              localeRef.current = workingLocale;
              applyMergedRef.current(workingProgress, workingLocale);
            }

            meta = {
              repoKey: key,
              lastSyncedSha: pullRes.sha,
              lastEtag: pullRes.etag,
              lastSyncedAt: Date.now(),
              lastSyncedFingerprint: merged.needsPush
                ? meta.lastSyncedFingerprint
                : merged.mergedFingerprint,
              pendingDirty: merged.needsPush
            };
            saveGitHubSyncMeta(meta);

            if (!merged.needsPush) {
              if (mountedRef.current) {
                setLastSyncedAt(meta.lastSyncedAt ?? Date.now());
                setPendingDirty(false);
                setLastError(null);
                setStatus('synced');
              }
              return { ok: true, msg: 'Up to date.' };
            }
          }
        }

        // Check if local state actually differs from last synced fingerprint
        const currentFp = computeProgressFingerprint(
          workingCourses,
          workingProgress,
          workingLocale
        );
        if (meta.lastSyncedSha && meta.lastSyncedFingerprint === currentFp && !meta.pendingDirty) {
          if (mountedRef.current) {
            setPendingDirty(false);
            setLastError(null);
            setStatus('synced');
          }
          return { ok: true, msg: 'Up to date.' };
        }

        // 2. Push with optimistic concurrency (`expectedSha`) + bounded 409 pull-merge-retry loop
        if (mountedRef.current) setStatus('pushing');
        let attempt = 0;
        while (attempt <= MAX_CONFLICT_RETRIES) {
          const pushRes = await pushProgressToGitHub({
            config: cfg,
            courses: workingCourses,
            progressByCourse: workingProgress,
            locale: workingLocale,
            expectedSha: meta.lastSyncedSha || undefined,
            failIfRemoteExists: !meta.lastSyncedSha,
            keepalive: options?.keepalive && attempt === 0
          });

          if (pushRes.ok) {
            const now = Date.now();
            const syncedFp = computeProgressFingerprint(
              workingCourses,
              workingProgress,
              workingLocale
            );
            const nextMeta: GitHubSyncMeta = {
              repoKey: key,
              lastSyncedSha: pushRes.sha,
              lastEtag: undefined, // ETag invalidated by our own commit; refreshed on next pull
              lastSyncedAt: now,
              lastSyncedFingerprint: syncedFp,
              pendingDirty: false
            };
            saveGitHubSyncMeta(nextMeta);
            if (mountedRef.current) {
              setLastSyncedAt(now);
              setPendingDirty(false);
              setLastError(null);
              setStatus('synced');
            }
            return { ok: true, msg: 'Synced to GitHub.' };
          }

          if (pushRes.conflict && attempt < MAX_CONFLICT_RETRIES) {
            attempt += 1;
            const freshPull = await pullProgressFromGitHub({
              config: cfg,
              courses: workingCourses
            });
            if (!freshPull.ok || freshPull.notModified) {
              const errMsg = !freshPull.ok ? freshPull.error : 'Conflict resolution failed.';
              if (mountedRef.current) {
                setLastError(errMsg);
                setStatus('error');
              }
              return { ok: false, msg: errMsg };
            }
            // Re-read latest local state in case user studied during the network roundtrip
            workingCourses = coursesRef.current;
            const merged = mergeAllProgress({
              courses: workingCourses,
              localByCourse: progressRef.current,
              localLocale: localeRef.current,
              remoteByCourse: freshPull.progressByCourse,
              remoteLocale: freshPull.locale,
              remoteExportedAt: freshPull.exportedAt
            });
            workingProgress = merged.mergedByCourse;
            workingLocale = merged.mergedLocale;

            if (merged.changedLocally) {
              progressRef.current = workingProgress;
              localeRef.current = workingLocale;
              applyMergedRef.current(workingProgress, workingLocale);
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
            saveGitHubSyncMeta(meta);

            if (!merged.needsPush) {
              const now = Date.now();
              saveGitHubSyncMeta({ ...meta, lastSyncedAt: now, pendingDirty: false });
              if (mountedRef.current) {
                setLastSyncedAt(now);
                setPendingDirty(false);
                setLastError(null);
                setStatus('synced');
              }
              return { ok: true, msg: 'Merged remote changes.' };
            }
            continue;
          }

          if (pushRes.rateLimited) {
            backoffUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS;
          }
          saveGitHubSyncMeta({ ...meta, pendingDirty: true });
          if (mountedRef.current) {
            setPendingDirty(true);
            setLastError(pushRes.error);
            setStatus('error');
          }
          return { ok: false, msg: pushRes.error };
        }

        return { ok: false, msg: 'Conflict retry limit reached.' };
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [clearPushTimers]
  );

  // Trigger 1: Initial pull + merge once course details finish loading
  useEffect(() => {
    if (!detailsReady || !autoEnabled || !norm.token) return;
    if (bootSyncedRepoRef.current === repoKey) return;
    bootSyncedRepoRef.current = repoKey;
    void executePushWithConflictRecovery({ forcePullCheck: true });
  }, [detailsReady, autoEnabled, norm.token, repoKey, executePushWithConflictRecovery]);

  // Trigger 2: Debounced auto-push on local progress or locale changes (20s idle / 90s max-wait)
  useEffect(() => {
    if (!detailsReady || !autoEnabled) return;
    const fp = computeProgressFingerprint(courses, progressByCourse, locale);
    const meta = loadGitHubSyncMeta(repoKey);
    if (meta.lastSyncedFingerprint === fp) {
      if (meta.pendingDirty) {
        saveGitHubSyncMeta({ ...meta, pendingDirty: false });
        setPendingDirty(false);
      }
      return;
    }

    // Don't start pushing before initial boot pull has had a chance to run
    if (bootSyncedRepoRef.current !== repoKey && norm.token) return;

    saveGitHubSyncMeta({ ...meta, pendingDirty: true });
    setPendingDirty(true);

    if (!norm.token) {
      setStatus('token_required');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline_queued');
      return;
    }

    const now = Date.now();
    if (firstDirtyAtRef.current === null) {
      firstDirtyAtRef.current = now;
    }
    const elapsed = now - firstDirtyAtRef.current;
    const remainingMaxWait = Math.max(500, PUSH_MAX_WAIT_MS - elapsed);
    const delay = Math.min(PUSH_DEBOUNCE_MS, remainingMaxWait);

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void executePushWithConflictRecovery({ forcePullCheck: false });
    }, delay);
  }, [
    detailsReady,
    autoEnabled,
    norm.token,
    repoKey,
    courses,
    progressByCourse,
    locale,
    executePushWithConflictRecovery
  ]);

  // Trigger 3: Flush on tab hide / pagehide; pull on tab return (>=60s) & online reconnect
  useEffect(() => {
    if (!detailsReady || !autoEnabled || typeof window === 'undefined') return;

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        const meta = loadGitHubSyncMeta(repoKeyRef.current);
        if (meta.pendingDirty && configRef.current.token) {
          void executePushWithConflictRecovery({ keepalive: true, forcePullCheck: false });
        }
      } else if (document.visibilityState === 'visible') {
        const awayMs = hiddenAtRef.current !== null ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = null;
        if (configRef.current.token && (awayMs >= RETURN_PULL_THRESHOLD_MS || loadGitHubSyncMeta(repoKeyRef.current).pendingDirty)) {
          void executePushWithConflictRecovery({ forcePullCheck: true });
        }
      }
    };

    const onPageHide = () => {
      const meta = loadGitHubSyncMeta(repoKeyRef.current);
      if (meta.pendingDirty && configRef.current.token) {
        void executePushWithConflictRecovery({ keepalive: true, forcePullCheck: false });
      }
    };

    const onOnline = () => {
      if (!configRef.current.token) {
        setStatus('token_required');
        return;
      }
      void executePushWithConflictRecovery({ forcePullCheck: true });
    };

    const onOffline = () => {
      if (loadGitHubSyncMeta(repoKeyRef.current).pendingDirty) {
        setStatus('offline_queued');
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [detailsReady, autoEnabled, executePushWithConflictRecovery]);

  const syncNow = useCallback(
    () => executePushWithConflictRecovery({ forcePullCheck: true }),
    [executePushWithConflictRecovery]
  );

  const manualPush = useCallback(async (): Promise<GitHubPushResult> => {
    const cfg = configRef.current;
    const key = repoKeyRef.current;
    const meta = loadGitHubSyncMeta(key);
    const res = await pushProgressToGitHub({
      config: cfg,
      courses: coursesRef.current,
      progressByCourse: progressRef.current,
      locale: localeRef.current,
      expectedSha: meta.lastSyncedSha || undefined,
      failIfRemoteExists: !meta.lastSyncedSha
    });
    if (res.ok) {
      const now = Date.now();
      const fp = computeProgressFingerprint(
        coursesRef.current,
        progressRef.current,
        localeRef.current
      );
      saveGitHubSyncMeta({
        repoKey: key,
        lastSyncedSha: res.sha,
        lastEtag: undefined,
        lastSyncedAt: now,
        lastSyncedFingerprint: fp,
        pendingDirty: false
      });
      if (mountedRef.current) {
        setLastSyncedAt(now);
        setPendingDirty(false);
        setLastError(null);
        if (cfg.autoSync) setStatus('synced');
      }
    }
    return res;
  }, []);

  const manualPullPreview = useCallback(async (): Promise<GitHubPullResult> => {
    return pullProgressFromGitHub({
      config: configRef.current,
      courses: coursesRef.current
    });
  }, []);

  const recordManualPullConfirmed = useCallback(
    (
      sha: string,
      etag?: string,
      appliedProgress?: Record<string, CourseProgressState>,
      appliedLocale?: Locale
    ) => {
      const key = repoKeyRef.current;
      const now = Date.now();
      const targetProgress = appliedProgress
        ? { ...progressRef.current, ...appliedProgress }
        : progressRef.current;
      const targetLocale = appliedLocale || localeRef.current;
      const fp = computeProgressFingerprint(coursesRef.current, targetProgress, targetLocale);
      saveGitHubSyncMeta({
        repoKey: key,
        lastSyncedSha: sha,
        lastEtag: etag,
        lastSyncedAt: now,
        lastSyncedFingerprint: fp,
        pendingDirty: false
      });
      if (mountedRef.current) {
        setLastSyncedAt(now);
        setPendingDirty(false);
        setLastError(null);
        if (configRef.current.autoSync) setStatus('synced');
      }
    },
    []
  );

  return {
    status,
    lastSyncedAt,
    lastError,
    pendingDirty,
    syncNow,
    manualPush,
    manualPullPreview,
    recordManualPullConfirmed
  };
}
