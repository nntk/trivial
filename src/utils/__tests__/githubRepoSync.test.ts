import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseData, CourseProgressState, GitHubSyncConfig } from '../../types';
import {
  base64ToUtf8,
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

  it('pushes and handles HTTP 409 SHA conflicts cleanly', async () => {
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
  });

  it('pulls and validates remote backup JSON', async () => {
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
        json: async () => ({ sha: 'sha2', content: utf8ToBase64(body) })
      })
    );

    const res = await pullProgressFromGitHub({ config: cfg, courses: [course] });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.locale).toBe('en');
      expect(res.progressByCourse[course.courseId].xp).toBe(250);
    }
  });
});
