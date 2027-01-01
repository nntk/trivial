import { describe, expect, it } from 'vitest';
import type { CourseData, CourseProgressState, GitHubSyncConfig, Locale } from '../../types';
import type { UnknownCoursesMap } from '../progress';
import type {
  GitHubSyncMeta,
  pullProgressFromGitHub,
  pushProgressToGitHub
} from '../sync/githubRepoSync';

type PullProgressResult = Awaited<ReturnType<typeof pullProgressFromGitHub>>;
type PushProgressResult = Awaited<ReturnType<typeof pushProgressToGitHub>>;
import {
  RATE_LIMIT_BACKOFF_MS,
  createGitHubSyncRunner,
  type GitHubSyncRunResult,
  type GitHubSyncStatePatch
} from '../sync/githubAutoSyncRunner';

const mockCourse = {
  courseId: 'trivial_test_v1',
  defaultLocale: 'de',
  shortLabel: { de: 'Test' },
  title: { de: 'Test' },
  subtitle: { de: 'Sub' },
  chapters: [],
  chapterStages: [
    {
      id: 'st1',
      key: 'ch1',
      shortTitle: { de: 'Ch 1' },
      label: { de: 'Ch 1' },
      chapterPrefixes: ['1.'],
      starterCardIds: ['a'],
      theoremIds: ['t1', 't2']
    }
  ],
  cards: [
    { id: 'a', chapterRef: '1.1', category: 'axiom', isStarter: true, text: { de: { title: 'A', shortDesc: '', intuition: '' } } },
    { id: 't1', chapterRef: '1.2', category: 'theorem', isStarter: false, text: { de: { title: 'T1', shortDesc: '', intuition: '' } } },
    { id: 't2', chapterRef: '1.3', category: 'theorem', isStarter: false, text: { de: { title: 'T2', shortDesc: '', intuition: '' } } }
  ],
  recipes: [],
  nearMisses: [],
  bosses: [],
  exercises: []
} as unknown as CourseData;

function baseProgress(overrides: Partial<CourseProgressState> = {}): CourseProgressState {
  return {
    unlockedIds: ['a'],
    defeatedBossIds: [],
    solvedExerciseIds: [],
    sandboxMode: false,
    exerciseMastery: {},
    cardRecall: {},
    solvedCounterexampleKeys: [],
    missedCounterexampleKeys: [],
    guidedTierByExercise: {},
    misconceptionLog: {},
    completedVisualChallenges: [],
    semesterWeek: null,
    xp: 0,
    comboStreak: 0,
    bestCombo: 0,
    dailyActivity: {},
    examHistory: [],
    updatedAt: 1000,
    ...overrides
  };
}

const baseConfig: GitHubSyncConfig = {
  enabled: true,
  owner: 'alice',
  repo: 'trivial-sync',
  branch: 'main',
  filePath: 'trivial-sync.json',
  token: 'github_pat_test',
  sessionOnly: true,
  autoSync: true
};

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('createGitHubSyncRunner concurrency & conflict resilience', () => {
  it('preserves pendingDirty and immediately flushes edits made while a PUT is in flight', async () => {
    let clock = 10_000;
    let progressByCourse: Record<string, CourseProgressState> = {
      [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't1'], xp: 50, updatedAt: 2000 })
    };
    let locale: Locale = 'de';
    let localeUpdatedAt = 1000;
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_0',
      lastSyncedAt: undefined,
      lastSyncedFingerprint: '',
      pendingDirty: true
    };
    const patches: GitHubSyncStatePatch[] = [];
    const pushedSnapshots: string[][] = [];

    const firstPushDeferred = createDeferred<PushProgressResult>();
    let pushCalls = 0;

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => progressByCourse,
      getLocale: () => locale,
      getLocaleUpdatedAt: () => localeUpdatedAt,
      now: () => (clock += 100),
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: (next, nextLoc, nextLocAt) => {
        progressByCourse = next;
        locale = nextLoc;
        if (nextLocAt !== undefined) localeUpdatedAt = nextLocAt;
      },
      onStateChange: (p) => patches.push(p),
      push: async (params) => {
        pushCalls += 1;
        pushedSnapshots.push([...params.progressByCourse[mockCourse.courseId].unlockedIds]);
        if (pushCalls === 1) {
          return firstPushDeferred.promise;
        }
        return { ok: true, sha: `sha_${pushCalls}`, committedAt: '2026-12-29T10:00:00.000Z' };
      }
    });

    const runPromise = runner.run();
    // Wait a tick so push #1 is in flight
    await Promise.resolve();
    expect(pushCalls).toBe(1);
    expect(runner.isInFlight()).toBe(true);

    // Student unlocks `t2` while PUT #1 is still in flight
    progressByCourse = {
      [mockCourse.courseId]: baseProgress({
        unlockedIds: ['a', 't1', 't2'],
        xp: 120,
        updatedAt: 3000
      })
    };

    firstPushDeferred.resolve({ ok: true, sha: 'sha_1', committedAt: '2026-12-29T10:00:00.000Z' });
    const res = await runPromise;

    expect(res.ok).toBe(true);
    expect(pushCalls).toBe(2);
    expect(pushedSnapshots[0]).toEqual(['a', 't1']);
    expect(pushedSnapshots[1]).toEqual(['a', 't1', 't2']);
    expect(savedMeta.lastSyncedSha).toBe('sha_2');
    expect(savedMeta.pendingDirty).toBe(false);
    expect(patches.some((p) => p.pendingDirty === true)).toBe(true);
    expect(patches[patches.length - 1]).toMatchObject({ status: 'synced', pendingDirty: false });
  });

  it('coalesces overlapping run() calls instead of silently dropping manual Sync Now', async () => {
    const progressByCourse: Record<string, CourseProgressState> = {
      [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't1'], xp: 50, updatedAt: 2000 })
    };
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_0',
      lastSyncedAt: undefined,
      lastSyncedFingerprint: '',
      pendingDirty: true
    };
    const firstPushDeferred = createDeferred<PushProgressResult>();
    let pushCalls = 0;
    let pullCalls = 0;

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => progressByCourse,
      getLocale: () => 'de',
      getLocaleUpdatedAt: () => 1000,
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: () => {},
      pull: async (): Promise<PullProgressResult> => {
        pullCalls += 1;
        return { ok: true, notModified: true };
      },
      push: async (): Promise<PushProgressResult> => {
        pushCalls += 1;
        if (pushCalls === 1) return firstPushDeferred.promise;
        return { ok: true, sha: `sha_${pushCalls}`, committedAt: '2026-12-29T10:00:00.000Z' };
      }
    });

    const p1 = runner.run();
    await Promise.resolve();
    // Concurrent manual Sync Now (with forcePullCheck: true) arrives while push #1 is in flight
    const p2 = runner.run({ forcePullCheck: true });
    expect(pullCalls).toBe(0);

    firstPushDeferred.resolve({ ok: true, sha: 'sha_1', committedAt: '2026-12-29T10:00:00.000Z' });
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(pullCalls).toBe(1);
    expect(savedMeta.pendingDirty).toBe(false);
  });

  it('converges on HTTP 409 conflict by pulling, merging, and retrying with fresh SHA', async () => {
    let progressByCourse: Record<string, CourseProgressState> = {
      [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't1'], xp: 100, updatedAt: 2000 })
    };
    let locale: Locale = 'de';
    let localeUpdatedAt = 2000;
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_stale',
      lastSyncedAt: undefined,
      lastSyncedFingerprint: '',
      pendingDirty: true
    };
    let pushCalls = 0;
    let appliedMerged = false;
    const expectedShas: Array<string | undefined> = [];

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => progressByCourse,
      getLocale: () => locale,
      getLocaleUpdatedAt: () => localeUpdatedAt,
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: (next, nextLoc, nextLocAt) => {
        appliedMerged = true;
        progressByCourse = next;
        locale = nextLoc;
        if (nextLocAt !== undefined) localeUpdatedAt = nextLocAt;
      },
      pull: async (): Promise<PullProgressResult> => ({
        ok: true,
        notModified: false,
        sha: 'sha_remote_2',
        etag: '"etag2"',
        exportedAt: '2026-12-28T10:00:00.000Z',
        locale: 'en',
        localeUpdatedAt: 1000, // older than localLocaleUpdatedAt=2000 -> keep 'de'
        progressByCourse: {
          [mockCourse.courseId]: baseProgress({
            unlockedIds: ['a', 't2'],
            xp: 80,
            dailyActivity: { '2026-12-28': { xp: 80, solved: 1 } },
            updatedAt: 2500
          })
        }
      }),
      push: async (params): Promise<PushProgressResult> => {
        pushCalls += 1;
        expectedShas.push(params.expectedSha);
        if (pushCalls === 1) {
          return { ok: false, error: 'Conflict 409', conflict: true };
        }
        return { ok: true, sha: 'sha_merged_3', committedAt: '2026-12-29T10:00:00.000Z' };
      }
    });

    const res = await runner.run();
    expect(res.ok).toBe(true);
    expect(appliedMerged).toBe(true);
    expect(pushCalls).toBe(2);
    expect(expectedShas).toEqual(['sha_stale', 'sha_remote_2']);
    expect(progressByCourse[mockCourse.courseId].unlockedIds.sort()).toEqual(['a', 't1', 't2']);
    expect(locale).toBe('de');
    expect(savedMeta.lastSyncedSha).toBe('sha_merged_3');
    expect(savedMeta.pendingDirty).toBe(false);
  });

  it('surfaces auth errors cleanly and honors rate-limit backoff window', async () => {
    let clock = 50_000;
    const patches: GitHubSyncStatePatch[] = [];
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_1',
      lastSyncedAt: undefined,
      lastSyncedFingerprint: '',
      pendingDirty: true
    };
    let pullCalls = 0;

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => ({ [mockCourse.courseId]: baseProgress() }),
      getLocale: () => 'de',
      getLocaleUpdatedAt: () => 1000,
      now: () => clock,
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: () => {},
      onStateChange: (p) => patches.push(p),
      pull: async (): Promise<PullProgressResult> => {
        pullCalls += 1;
        if (pullCalls === 1) {
          return { ok: false, error: 'Bad credentials', authError: true };
        }
        return { ok: false, error: 'Rate limited', rateLimited: true };
      }
    });

    const authRes = await runner.run({ forcePullCheck: true });
    expect(authRes.ok).toBe(false);
    expect(patches[patches.length - 1]).toEqual({ status: 'error', lastError: 'Bad credentials' });

    const rlRes = await runner.run({ forcePullCheck: true });
    expect(rlRes.ok).toBe(false);
    expect(pullCalls).toBe(2);

    // Immediate retry within backoff window is suppressed without hitting network
    const blockedRes = await runner.run({ forcePullCheck: true });
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.msg).toMatch(/backoff/i);
    expect(pullCalls).toBe(2);

    // Once backoff expires, network call proceeds again
    clock += RATE_LIMIT_BACKOFF_MS + 1;
    await runner.run({ forcePullCheck: true });
    expect(pullCalls).toBe(3);
  });

  it('preserves remote-only unknown future courses on pull-merge and includes them on subsequent push', async () => {
    let progressByCourse: Record<string, CourseProgressState> = {
      [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't1'], xp: 80, updatedAt: 2000 })
    };
    let unknownCourses: UnknownCoursesMap = {};
    let locale: Locale = 'de';
    let localeUpdatedAt = 1000;
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_0',
      lastSyncedAt: undefined,
      lastSyncedFingerprint: '',
      pendingDirty: false
    };
    const remoteFuture = { unlockedIds: ['f1'], xp: 500, updatedAt: 4000 };
    const pushedUnknown: UnknownCoursesMap[] = [];

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => progressByCourse,
      getUnknownCourses: () => unknownCourses,
      getLocale: () => locale,
      getLocaleUpdatedAt: () => localeUpdatedAt,
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: (next, nextLoc, nextLocAt, nextUnknown) => {
        progressByCourse = next;
        locale = nextLoc;
        if (nextLocAt !== undefined) localeUpdatedAt = nextLocAt;
        if (nextUnknown !== undefined) unknownCourses = nextUnknown;
      },
      pull: async (): Promise<PullProgressResult> => ({
        ok: true,
        notModified: false,
        sha: 'sha_remote_future',
        etag: '"etag-future"',
        locale: 'de',
        localeUpdatedAt: 1000,
        progressByCourse: {
          [mockCourse.courseId]: baseProgress({ unlockedIds: ['a'], xp: 0, updatedAt: 1000 })
        },
        unknownCourses: { trivial_future_v1: remoteFuture }
      }),
      push: async (params): Promise<PushProgressResult> => {
        pushedUnknown.push(params.unknownCourses || {});
        return { ok: true, sha: 'sha_after_push', committedAt: '2026-12-29T12:00:00.000Z' };
      }
    });

    const res = await runner.run({ forcePullCheck: true });
    expect(res.ok).toBe(true);
    expect(unknownCourses).toEqual({ trivial_future_v1: remoteFuture });
    expect(pushedUnknown).toHaveLength(1);
    expect(pushedUnknown[0]).toEqual({ trivial_future_v1: remoteFuture });
    expect(savedMeta.pendingDirty).toBe(false);
  });

  it('executes manual forcePush even when local state is otherwise up to date', async () => {
    let pushCalls = 0;
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_same',
      lastSyncedAt: 1000,
      lastSyncedFingerprint: '',
      pendingDirty: false
    };

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => ({ [mockCourse.courseId]: baseProgress() }),
      getLocale: () => 'de',
      getLocaleUpdatedAt: () => 1000,
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: () => {},
      push: async (): Promise<PushProgressResult> => {
        pushCalls += 1;
        return { ok: true, sha: 'sha_forced', committedAt: '2026-12-29T15:00:00.000Z' };
      }
    });

    // First run establishes the synced fingerprint
    const initialRes = await runner.run({ forcePullCheck: false });
    expect(initialRes.ok).toBe(true);
    expect(pushCalls).toBe(1);

    // Second normal run skips push because local state matches lastSyncedFingerprint
    const normalRes = await runner.run({ forcePullCheck: false });
    expect(normalRes.ok).toBe(true);
    expect(pushCalls).toBe(1);

    // Explicit forcePush bypasses the "Up to date" short-circuit
    const forcedRes = await runner.run({ forcePullCheck: false, forcePush: true });
    expect(forcedRes.ok).toBe(true);
    expect(forcedRes.sha).toBe('sha_forced');
    expect(forcedRes.committedAt).toBe('2026-12-29T15:00:00.000Z');
    expect(pushCalls).toBe(2);
    expect(savedMeta.lastSyncedSha).toBe('sha_forced');
  });

  it('serializes manual forcePush behind an in-flight auto-sync and resolves HTTP 409 conflicts', async () => {
    let progressByCourse: Record<string, CourseProgressState> = {
      [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't1'], xp: 50, updatedAt: 2000 })
    };
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_0',
      lastSyncedAt: undefined,
      lastSyncedFingerprint: '',
      pendingDirty: true
    };
    const firstPush = createDeferred<PushProgressResult>();
    let pushCalls = 0;

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => progressByCourse,
      getLocale: () => 'de',
      getLocaleUpdatedAt: () => 1000,
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: (next) => {
        progressByCourse = next;
      },
      pull: async (): Promise<PullProgressResult> => ({
        ok: true,
        notModified: false,
        sha: 'sha_remote_conflict',
        etag: '"etag-c"',
        locale: 'de',
        localeUpdatedAt: 1000,
        progressByCourse: {
          [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't2'], xp: 70, updatedAt: 2500 })
        }
      }),
      push: async (): Promise<PushProgressResult> => {
        pushCalls += 1;
        if (pushCalls === 1) return firstPush.promise;
        if (pushCalls === 2) return { ok: false, error: 'Conflict 409', conflict: true };
        return { ok: true, sha: 'sha_after_409', committedAt: '2026-12-29T16:00:00.000Z' };
      }
    });

    const autoRun = runner.run();
    await Promise.resolve();
    expect(pushCalls).toBe(1);

    // Manual Push Now arrives while auto-sync is in flight -> queued, not parallelized
    const manualRun = runner.run({ forcePullCheck: false, forcePush: true });
    expect(pushCalls).toBe(1);

    firstPush.resolve({ ok: true, sha: 'sha_1', committedAt: '2026-12-29T15:59:00.000Z' });
    const [r1, r2] = await Promise.all([autoRun, manualRun]);

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r2.sha).toBe('sha_after_409');
    expect(pushCalls).toBe(3);
    expect(progressByCourse[mockCourse.courseId].unlockedIds.sort()).toEqual(['a', 't1', 't2']);
    expect(savedMeta.lastSyncedSha).toBe('sha_after_409');
  });

  it('binds in-flight 409 retries and metadata writes to per-invocation configOverride even if deps.getConfig changes', async () => {
    const overrideConfig: GitHubSyncConfig = {
      ...baseConfig,
      owner: 'bob',
      repo: 'bob-sync',
      token: 'ghp_override_token'
    };
    const overrideKey = 'bob/bob-sync@main:trivial-sync.json';
    const metaByRepo: Record<string, GitHubSyncMeta> = {
      [overrideKey]: {
        repoKey: overrideKey,
        lastSyncedSha: 'sha_bob_1',
        lastSyncedAt: undefined,
        lastSyncedFingerprint: '',
        pendingDirty: true
      }
    };
    const seenPushOwners: string[] = [];
    const seenPullOwners: string[] = [];
    let pushCount = 0;

    const runner = createGitHubSyncRunner({
      // Default config points to alice, simulating a render overwriting shared refs
      getConfig: () => baseConfig,
      getRepoKey: () => 'alice/trivial-sync@main:trivial-sync.json',
      getCourses: () => [mockCourse],
      getProgress: () => ({
        [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't1'], xp: 50, updatedAt: 2000 })
      }),
      getLocale: () => 'de',
      getLocaleUpdatedAt: () => 2000,
      loadMeta: (k) =>
        metaByRepo[k] ?? {
          repoKey: k,
          lastSyncedSha: '',
          lastSyncedAt: undefined,
          lastSyncedFingerprint: '',
          pendingDirty: false
        },
      saveMeta: (next) => {
        metaByRepo[next.repoKey] = next;
      },
      onApplyMerged: () => {},
      pull: async (params): Promise<PullProgressResult> => {
        seenPullOwners.push(params.config.owner);
        return {
          ok: true,
          notModified: false,
          sha: 'sha_bob_2',
          etag: '"etag-bob"',
          locale: 'de',
          localeUpdatedAt: 1000,
          progressByCourse: { [mockCourse.courseId]: baseProgress({ updatedAt: 1500 }) }
        };
      },
      push: async (params): Promise<PushProgressResult> => {
        seenPushOwners.push(params.config.owner);
        pushCount += 1;
        if (pushCount === 1) return { ok: false, error: 'Conflict 409', conflict: true };
        return { ok: true, sha: 'sha_bob_3', committedAt: '2026-12-29T18:00:00.000Z' };
      }
    });

    const res = await runner.run({ forcePush: true, configOverride: overrideConfig });
    expect(res.ok).toBe(true);
    expect(seenPushOwners).toEqual(['bob', 'bob']);
    expect(seenPullOwners).toEqual(['bob']);
    expect(metaByRepo[overrideKey].lastSyncedSha).toBe('sha_bob_3');
    expect(metaByRepo['alice/trivial-sync@main:trivial-sync.json']).toBeUndefined();
  });

  it('resolves deferred queued callers past MAX_QUEUED_DRAIN_PASSES with ok: false instead of echoing lastRes', async () => {
    let savedMeta: GitHubSyncMeta = {
      repoKey: 'alice/trivial-sync@main:trivial-sync.json',
      lastSyncedSha: 'sha_init',
      lastSyncedAt: 1000,
      lastSyncedFingerprint: '',
      pendingDirty: true
    };
    const progressByCourse: Record<string, CourseProgressState> = {
      [mockCourse.courseId]: baseProgress({ unlockedIds: ['a', 't1'], xp: 50, updatedAt: 2000 })
    };
    const observedStates: Array<{ status?: string; pendingDirty?: boolean }> = [];
    const deferredCalls: Array<Promise<GitHubSyncRunResult>> = [];
    let pushCalls = 0;

    const runner = createGitHubSyncRunner({
      getConfig: () => baseConfig,
      getRepoKey: () => savedMeta.repoKey,
      getCourses: () => [mockCourse],
      getProgress: () => progressByCourse,
      getLocale: () => 'de',
      getLocaleUpdatedAt: () => 2000,
      loadMeta: () => savedMeta,
      saveMeta: (next) => {
        savedMeta = next;
      },
      onApplyMerged: () => {},
      onStateChange: (patch) => {
        observedStates.push({ status: patch.status, pendingDirty: patch.pendingDirty });
      },
      pull: async (): Promise<PullProgressResult> => ({ ok: true, notModified: true }),
      push: async (): Promise<PushProgressResult> => {
        pushCalls += 1;
        // Queue a new edit/sync during each of the 5 executed passes (initial + 4 drain passes)
        if (pushCalls <= 5) {
          deferredCalls.push(runner.run({ forcePush: true }));
        }
        return { ok: true, sha: `sha_${pushCalls}`, committedAt: '2026-12-29T16:00:00.000Z' };
      }
    });

    const initialRes = await runner.run({ forcePush: true });
    const queuedResults = await Promise.all(deferredCalls);

    expect(pushCalls).toBe(5);
    expect(initialRes.ok).toBe(true);
    // Passes 1..4 drained and succeeded
    for (const r of queuedResults.slice(0, 4)) {
      expect(r.ok).toBe(true);
    }
    // 5th queued call exceeded MAX_QUEUED_DRAIN_PASSES and must report deferred (ok: false)
    expect(queuedResults[4].ok).toBe(false);
    expect(queuedResults[4].msg.toLowerCase()).toContain('deferred');
    expect(observedStates.at(-1)).toEqual({ status: 'idle', pendingDirty: true });
  });
});
