import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseData, CourseProgressState, GitHubSyncConfig } from '../../types';
import {
  base64ToUtf8,
  normalizeGitHubConfig,
  pullProgressFromGitHub,
  pushProgressToGitHub,
  utf8ToBase64
} from '../sync/githubRepoSync';

const course = {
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
      chapterPrefixes: ['Ch. 1'],
      starterCardIds: ['a'],
      theoremIds: ['t']
    }
  ],
  cards: [
    { id: 'a', chapterRef: 'Ch. 1', category: 'axiom', isStarter: true, text: { de: { title: 'A', shortDesc: '', intuition: '' } } },
    { id: 't', chapterRef: 'Ch. 1', category: 'theorem', isStarter: false, text: { de: { title: 'T', shortDesc: '', intuition: '' } } }
  ],
  recipes: [{ id: 'r', inputs: ['a', 'a'], outputCardId: 't', reactionExplanation: { de: '' } }],
  nearMisses: [],
  bosses: [],
  exercises: []
} as unknown as CourseData;

const progress: CourseProgressState = {
  unlockedIds: ['a', 't'],
  defeatedBossIds: [],
  solvedExerciseIds: [],
  sandboxMode: false,
  exerciseMastery: {},
  xp: 250,
  comboStreak: 1,
  bestCombo: 2,
  dailyActivity: {},
  examHistory: []
};

const cfg: GitHubSyncConfig = {
  enabled: true,
  owner: 'alice',
  repo: 'trivial-sync',
  branch: 'main',
  filePath: 'trivial-sync.json',
  token: 'github_pat_test',
  sessionOnly: true
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('githubRepoSync', () => {
  it('round-trips UTF-8 umlauts and LaTeX through Base64', () => {
    const sample = 'Übungsblatt: $\\forall \\varepsilon > 0$ — äöü éàè';
    expect(base64ToUtf8(utf8ToBase64(sample))).toBe(sample);
  });

  it('normalizes whitespace and leading/trailing slashes in config', () => {
    const norm = normalizeGitHubConfig({
      ...cfg,
      owner: '  alice ',
      repo: ' trivial-sync  ',
      branch: '  main ',
      filePath: ' /backups/trivial-sync.json/ '
    });
    expect(norm.owner).toBe('alice');
    expect(norm.repo).toBe('trivial-sync');
    expect(norm.branch).toBe('main');
    expect(norm.filePath).toBe('backups/trivial-sync.json');
  });

  it('pushes with cache:no-store, credentials:omit, and handles HTTP 409 SHA conflicts cleanly', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ sha: 'sha1' }) })
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);

    const res = await pushProgressToGitHub({
      config: cfg,
      courses: [course],
      progressByCourse: { [course.courseId]: progress },
      locale: 'de'
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.conflict).toBe(true);
    const firstInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(firstInit.cache).toBe('no-store');
    expect(firstInit.credentials).toBe('omit');
  });

  it('supports failIfRemoteExists when pushing without knownSha onto an existing remote file', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ sha: 'existing_sha' })
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await pushProgressToGitHub({
      config: cfg,
      courses: [course],
      progressByCourse: { [course.courseId]: progress },
      locale: 'de',
      failIfRemoteExists: true
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.conflict).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('pulls with If-None-Match (304 Not Modified), 404 notFound, and validates remote backup JSON', async () => {
    const fetch304 = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 304,
      headers: new Headers({ ETag: '"etag-1"' })
    });
    vi.stubGlobal('fetch', fetch304);
    const res304 = await pullProgressFromGitHub({
      config: cfg,
      courses: [course],
      ifNoneMatch: '"etag-1"'
    });
    expect(res304.ok).toBe(true);
    if (res304.ok) expect(res304.notModified).toBe(true);

    const fetch404 = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 404,
      headers: new Headers()
    });
    vi.stubGlobal('fetch', fetch404);
    const res404 = await pullProgressFromGitHub({ config: cfg, courses: [course] });
    expect(res404.ok).toBe(false);
    if (!res404.ok) expect(res404.notFound).toBe(true);

    const body = JSON.stringify({
      version: 4,
      exportedAt: '2026-12-26T10:00:00.000Z',
      locale: 'en',
      courses: { [course.courseId]: progress }
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ ETag: '"etag-2"' }),
        json: async () => ({ sha: 'sha2', content: utf8ToBase64(body) })
      })
    );

    const res = await pullProgressFromGitHub({ config: cfg, courses: [course] });
    expect(res.ok).toBe(true);
    if (res.ok && !res.notModified) {
      expect(res.locale).toBe('en');
      expect(res.etag).toBe('"etag-2"');
      expect(res.progressByCourse[course.courseId].xp).toBe(250);
    }
  });

  it('falls back to the Git Blobs API when Contents API omits content for files > 1 MB', async () => {
    const bigSha = 'a'.repeat(40);
    const body = JSON.stringify({
      version: 4,
      exportedAt: '2026-12-28T10:00:00.000Z',
      locale: 'de',
      courses: { [course.courseId]: progress }
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ sha: bigSha, size: 1_200_000, content: '' })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ sha: bigSha, content: utf8ToBase64(body) })
      });
    vi.stubGlobal('fetch', fetchMock);

    const res = await pullProgressFromGitHub({ config: cfg, courses: [course] });
    expect(res.ok).toBe(true);
    if (res.ok && !res.notModified) {
      expect(res.sha).toBe(bigSha);
      expect(res.progressByCourse[course.courseId].xp).toBe(250);
    }
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(`/git/blobs/${bigSha}`);
  });

  it('rejects path traversal segments and classifies 403 + Retry-After as rateLimited', async () => {
    const badPathRes = await pullProgressFromGitHub({
      config: { ...cfg, filePath: '../../issues' },
      courses: [course]
    });
    expect(badPathRes.ok).toBe(false);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        headers: new Headers({ 'Retry-After': '60' }),
        json: async () => ({ message: 'secondary rate limit' })
      })
    );
    const rlRes = await pullProgressFromGitHub({ config: cfg, courses: [course] });
    expect(rlRes.ok).toBe(false);
    if (!rlRes.ok) {
      expect(rlRes.rateLimited).toBe(true);
    }
  });
});
