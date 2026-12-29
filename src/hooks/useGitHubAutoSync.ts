import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CourseData,
  CourseProgressState,
  GitHubSyncConfig,
  GitHubSyncRuntimeStatus,
  Locale
} from '../types';
import type { UnknownCoursesMap } from '../utils/progress';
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
  type GitHubPushResult
} from '../utils/sync/githubRepoSync';
import { computeProgressFingerprint } from '../utils/sync/progressMerge';
import {
  createGitHubSyncRunner,
  type GitHubSyncRunner
} from '../utils/sync/githubAutoSyncRunner';

const PUSH_DEBOUNCE_MS = 20_000;
const PUSH_MAX_WAIT_MS = 90_000;
const RETURN_PULL_THRESHOLD_MS = 60_000;

export interface UseGitHubAutoSyncParams {
  config: GitHubSyncConfig;
  detailsReady: boolean;
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses?: UnknownCoursesMap;
  locale: Locale;
  localeUpdatedAt: number;
  onConfigExternalChange?: (next: GitHubSyncConfig) => void;
  onApplyMergedProgress: (
    nextByCourse: Record<string, CourseProgressState>,
    nextLocale: Locale,
    nextLocaleUpdatedAt?: number,
    nextUnknownCourses?: UnknownCoursesMap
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
    appliedLocale?: Locale,
    appliedUnknownCourses?: UnknownCoursesMap
  ) => void;
}

/**
 * Automatic, conflict-safe cross-device synchronization against the user's private
 * `trivial-sync` GitHub repository:
 *  - Conditional `If-None-Match` (`304 Not Modified`) pull on boot & tab return
 *  - Debounced auto-push (20s idle / 90s max-wait) + immediate flush on tab hide / reconnect
 *  - In-flight edit queueing + automatic HTTP 409 conflict resolution via deterministic CRDT/LWW merge
 */
export function useGitHubAutoSync({
  config,
  detailsReady,
  courses,
  progressByCourse,
  unknownCourses = {},
  locale,
  localeUpdatedAt,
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
  const unknownCoursesRef = useRef(unknownCourses);
  unknownCoursesRef.current = unknownCourses;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const localeUpdatedAtRef = useRef(localeUpdatedAt);
  localeUpdatedAtRef.current = localeUpdatedAt;
  const applyMergedRef = useRef(onApplyMergedProgress);
  applyMergedRef.current = onApplyMergedProgress;

  const mountedRef = useRef(true);
  const bootSyncedRepoRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const firstDirtyAtRef = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);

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

  const runnerRef = useRef<GitHubSyncRunner | null>(null);
  if (!runnerRef.current) {
    runnerRef.current = createGitHubSyncRunner({
      getConfig: () => configRef.current,
      getRepoKey: () => repoKeyRef.current,
      getCourses: () => coursesRef.current,
      getProgress: () => progressRef.current,
      getUnknownCourses: () => unknownCoursesRef.current,
      getLocale: () => localeRef.current,
      getLocaleUpdatedAt: () => localeUpdatedAtRef.current,
      onApplyMerged: (nextByCourse, nextLocale, nextLocaleUpdatedAt, nextUnknownCourses) => {
        progressRef.current = nextByCourse;
        if (nextUnknownCourses !== undefined) {
          unknownCoursesRef.current = nextUnknownCourses;
        }
        localeRef.current = nextLocale;
        if (typeof nextLocaleUpdatedAt === 'number' && nextLocaleUpdatedAt > 0) {
          localeUpdatedAtRef.current = nextLocaleUpdatedAt;
        }
        applyMergedRef.current(
          nextByCourse,
          nextLocale,
          nextLocaleUpdatedAt,
          nextUnknownCourses
        );
      },
      onClearTimers: () => clearPushTimers(),
      onStateChange: (patch) => {
        if (!mountedRef.current) return;
        if (patch.status !== undefined) setStatus(patch.status);
        if (patch.lastSyncedAt !== undefined) setLastSyncedAt(patch.lastSyncedAt);
        if (patch.lastError !== undefined) setLastError(patch.lastError);
        if (patch.pendingDirty !== undefined) setPendingDirty(patch.pendingDirty);
      }
    });
  }

  const executePushWithConflictRecovery = useCallback(
    (options?: { keepalive?: boolean; forcePullCheck?: boolean }) =>
      runnerRef.current!.run(options),
    []
  );

  // Refresh displayed meta & cancel any stale debounce timer when switching target repo or toggling auto-sync
  useEffect(() => {
    clearPushTimers();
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
  }, [repoKey, autoEnabled, norm.token, clearPushTimers]);

  // Multi-tab sync for GitHub config & sync cursor metadata
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === null) {
        clearPushTimers();
        onConfigExternalChange?.(loadGitHubSyncConfig());
        setLastSyncedAt(null);
        setPendingDirty(false);
        return;
      }
      if (e.key === GITHUB_SYNC_STORAGE_KEY && onConfigExternalChange) {
        onConfigExternalChange(loadGitHubSyncConfig());
      } else if (e.key === GITHUB_SYNC_META_STORAGE_KEY) {
        const meta = loadGitHubSyncMeta(repoKeyRef.current);
        setLastSyncedAt(meta.lastSyncedAt ?? null);
        setPendingDirty(Boolean(meta.pendingDirty));
        if (!meta.pendingDirty) {
          clearPushTimers();
          if (configRef.current.autoSync && configRef.current.token) {
            setStatus('synced');
          }
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [onConfigExternalChange, clearPushTimers]);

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
    const fp = computeProgressFingerprint(courses, progressByCourse, locale, unknownCourses);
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
      if (!configRef.current.autoSync || !configRef.current.token) return;
      void executePushWithConflictRecovery({ forcePullCheck: false });
    }, delay);
  }, [
    detailsReady,
    autoEnabled,
    norm.token,
    repoKey,
    courses,
    progressByCourse,
    unknownCourses,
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
        if (
          configRef.current.token &&
          (awayMs >= RETURN_PULL_THRESHOLD_MS || loadGitHubSyncMeta(repoKeyRef.current).pendingDirty)
        ) {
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
    clearPushTimers();
    if (runnerRef.current?.isInFlight()) {
      const res = await runnerRef.current.run({ forcePullCheck: false });
      const meta = loadGitHubSyncMeta(repoKeyRef.current);
      return res.ok
        ? { ok: true, sha: meta.lastSyncedSha, committedAt: new Date().toISOString() }
        : { ok: false, error: res.msg };
    }
    const cfg = configRef.current;
    const key = repoKeyRef.current;
    const meta = loadGitHubSyncMeta(key);
    const snapCourses = coursesRef.current;
    const snapProgress = progressRef.current;
    const snapUnknown = unknownCoursesRef.current;
    const snapLocale = localeRef.current;
    const res = await pushProgressToGitHub({
      config: cfg,
      courses: snapCourses,
      progressByCourse: snapProgress,
      unknownCourses: snapUnknown,
      locale: snapLocale,
      localeUpdatedAt: localeUpdatedAtRef.current || undefined,
      expectedSha: meta.lastSyncedSha || undefined,
      failIfRemoteExists: !meta.lastSyncedSha
    });
    if (res.ok) {
      const now = Date.now();
      const fp = computeProgressFingerprint(snapCourses, snapProgress, snapLocale, snapUnknown);
      const liveFp = computeProgressFingerprint(
        coursesRef.current,
        progressRef.current,
        localeRef.current,
        unknownCoursesRef.current
      );
      const stillDirty = liveFp !== fp;
      saveGitHubSyncMeta({
        repoKey: key,
        lastSyncedSha: res.sha,
        lastEtag: undefined,
        lastSyncedAt: now,
        lastSyncedFingerprint: fp,
        pendingDirty: stillDirty
      });
      if (mountedRef.current) {
        setLastSyncedAt(now);
        setPendingDirty(stillDirty);
        setLastError(null);
        if (cfg.autoSync && !stillDirty) setStatus('synced');
      }
    }
    return res;
  }, [clearPushTimers]);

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
      appliedLocale?: Locale,
      appliedUnknownCourses?: UnknownCoursesMap
    ) => {
      clearPushTimers();
      const key = repoKeyRef.current;
      const now = Date.now();
      const remoteOnlyProgress = appliedProgress ?? progressRef.current;
      const mergedTargetProgress = appliedProgress
        ? { ...progressRef.current, ...appliedProgress }
        : progressRef.current;
      const targetUnknown =
        appliedUnknownCourses !== undefined ? appliedUnknownCourses : unknownCoursesRef.current;
      const targetLocale = appliedLocale || localeRef.current;
      const remoteFp = computeProgressFingerprint(
        coursesRef.current,
        remoteOnlyProgress,
        targetLocale,
        appliedUnknownCourses ?? {}
      );
      const localFp = computeProgressFingerprint(
        coursesRef.current,
        mergedTargetProgress,
        targetLocale,
        targetUnknown
      );
      const hasLocalOnlyData = localFp !== remoteFp;
      saveGitHubSyncMeta({
        repoKey: key,
        lastSyncedSha: sha,
        lastEtag: etag,
        lastSyncedAt: now,
        lastSyncedFingerprint: remoteFp,
        pendingDirty: hasLocalOnlyData
      });
      if (mountedRef.current) {
        setLastSyncedAt(now);
        setPendingDirty(hasLocalOnlyData);
        setLastError(null);
        if (configRef.current.autoSync) setStatus(hasLocalOnlyData ? 'idle' : 'synced');
      }
    },
    [clearPushTimers]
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
