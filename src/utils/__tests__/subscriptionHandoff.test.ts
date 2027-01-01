import { describe, expect, it } from 'vitest';
import type { CourseData, CourseProgressState, ProofRubric } from '../../types';
import {
  SUBSCRIPTION_PREFS_EVENT,
  buildGeminiGemKnowledgePack,
  buildSubscriptionPrompt,
  formatHandoffSeedAsPrompt,
  parseAiRubricCritique,
  saveSubscriptionPrefs
} from '../ai/subscriptionHandoff';

const mockRubric: ProofRubric = {
  maxPoints: 6,
  criteria: [
    { id: 'c1', points: 2, label: { de: 'Basis', en: 'Base case' } },
    { id: 'c2', points: 4, label: { de: 'Schritt', en: 'Inductive step' } }
  ],
  commonMistakes: [
    {
      id: 'm1',
      label: { de: 'Hypothese fehlt', en: 'Missing hypothesis' },
      fatal: true,
      misconceptionTag: 'missing_hypothesis'
    }
  ]
};

const mockCourse = {
  courseId: 'trivial_test_v1',
  defaultLocale: 'en',
  notationHint: 'Use K (never \\mathbb{K}).',
  shortLabel: { en: 'Test' },
  title: { en: 'Linear Algebra Test' },
  subtitle: { en: 'Sub' },
  chapters: [{ key: 'ch1', label: { en: 'Ch 1' } }],
  chapterStages: [],
  cards: [
    {
      id: 'c_def_1',
      chapterRef: 'Ch. 1',
      category: 'axiom',
      isStarter: true,
      formulaLatex: 'A^t = A',
      text: { en: { title: 'Symmetric Matrix', shortDesc: 'Equals transpose', intuition: 'Mirror' } }
    }
  ],
  recipes: [],
  nearMisses: [],
  bosses: [],
  exercises: [
    {
      id: 'ex_1',
      stageId: 'st1',
      difficulty: 'standard',
      kind: 'self_check',
      relatedCardIds: ['c_def_1'],
      title: { en: 'Prove symmetry' },
      prompt: { en: 'Show A^t = A.' },
      hints: [{ en: 'Unfold transpose.' }],
      solution: { en: 'Done.' },
      rubric: mockRubric
    }
  ]
} as unknown as CourseData;

const mockProgress: CourseProgressState = {
  unlockedIds: ['c_def_1'],
  defeatedBossIds: [],
  solvedExerciseIds: [],
  sandboxMode: false,
  exerciseMastery: {},
  misconceptionLog: {
    missing_hypothesis: { count: 3, lastSeenAt: 1000, recentSourceIds: ['ex_1'] }
  },
  semesterWeek: 5,
  xp: 120,
  comboStreak: 2,
  bestCombo: 4,
  dailyActivity: {},
  examHistory: []
};

describe('subscriptionHandoff', () => {
  it('builds full and compact Gem prompts including rubric IDs & misconceptions', () => {
    const ctx = {
      course: mockCourse,
      locale: 'en' as const,
      view: 'exercises' as const,
      activeExercise: mockCourse.exercises[0],
      masteryPct: 45,
      weakChapterLabels: ['Ch 1'],
      unlockedCardIds: ['c_def_1'],
      misconceptionSummary: [{ tag: 'missing_hypothesis' as const, count: 3, lastSeenAt: 1000 }],
      semesterWeek: 5
    };

    const full = buildSubscriptionPrompt({
      ctx,
      socraticMode: true,
      userTask: 'Check my attempt',
      includeRubricContract: true,
      studentDraft: 'Let A be symmetric.'
    });
    expect(full).toContain('Use K (never \\mathbb{K}).');
    expect(full).toContain('missing_hypothesis');
    expect(full).toContain('trivial-rubric');
    expect(full).toContain('"c1"');
    expect(full).toContain('"m1"');
    expect(full).toContain('Let A be symmetric.');

    const compact = buildSubscriptionPrompt({
      ctx: {
        ...ctx,
        view: 'atelier',
        sandboxMode: false,
        activeChapterSummary: 'Ch 1 (0/1 theorems unlocked)',
        activeAtelierTarget: {
          cardId: 'c_def_1',
          chapterRef: 'Ch. 1',
          title: 'Symmetric Matrix',
          shortDesc: 'Equals transpose',
          hintTier: 1
        }
      },
      socraticMode: false,
      userTask: 'Hint please',
      compactGemMode: true
    });
    expect(compact.length).toBeLessThan(full.length);
    expect(compact).toContain('View: atelier');
    expect(compact).toContain('Chapter Mode');
    expect(compact).toContain('Active chapter: Ch 1 (0/1 theorems unlocked)');
    expect(compact).toContain('Atelier Target (Ch. 1, hint tier 1/3): Symmetric Matrix');
    expect(compact).toContain('Official Reference Solution: Done.');
    expect(compact).toContain('Week 5');
    expect(compact).toContain('missing_hypothesis(3)');
  });

  it('generates a Gemini Skill (SKILL.md) with YAML frontmatter and chapter grouping', () => {
    const md = buildGeminiGemKnowledgePack({
      course: mockCourse,
      progress: mockProgress,
      locale: 'en',
      masteryPct: 45,
      weakChapterLabels: ['Ch 1']
    });
    expect(md).toContain('---\nname: trivial-test-tutor');
    expect(md).toContain('# Trivial Tutor Skill');
    expect(md).toContain('## 4. Unlocked Toolkit (Grouped by Chapter)');
    expect(md).toContain('Symmetric Matrix');
    expect(md).toContain('missing_hypothesis');
    expect(md).toContain('```trivial-rubric');
  });

  it('respects exact stage-boundary unlocking in SKILL.md Locked Future Chapters', () => {
    const stagedCourse = {
      ...mockCourse,
      chapterStages: [
        {
          id: 'st1',
          key: 'ch1',
          chapterPrefixes: ['1'],
          shortTitle: { en: 'Ch 1' },
          label: { en: 'Chapter 1: Foundations' },
          starterCardIds: ['c_def_1'],
          theoremIds: ['c_thm_1']
        },
        {
          id: 'st2',
          key: 'ch2',
          chapterPrefixes: ['2'],
          shortTitle: { en: 'Ch 2' },
          label: { en: 'Chapter 2: Spaces' },
          starterCardIds: ['c_def_2'],
          theoremIds: ['c_thm_2']
        },
        {
          id: 'st3',
          key: 'ch3',
          chapterPrefixes: ['3'],
          shortTitle: { en: 'Ch 3' },
          label: { en: 'Chapter 3: Determinants' },
          starterCardIds: ['c_def_3'],
          theoremIds: ['c_thm_3']
        }
      ],
      cards: [
        ...mockCourse.cards,
        {
          id: 'c_thm_1',
          chapterRef: '1.2',
          category: 'theorem',
          isStarter: false,
          text: { en: { title: 'Thm 1', shortDesc: '', intuition: '' } }
        },
        {
          id: 'c_def_2',
          chapterRef: '2.1',
          category: 'definition',
          isStarter: true,
          text: { en: { title: 'Def 2', shortDesc: '', intuition: '' } }
        },
        {
          id: 'c_thm_2',
          chapterRef: '2.2',
          category: 'theorem',
          isStarter: false,
          text: { en: { title: 'Thm 2', shortDesc: '', intuition: '' } }
        }
      ]
    } as unknown as CourseData;

    const stageBoundaryProgress: CourseProgressState = {
      ...mockProgress,
      sandboxMode: false,
      unlockedIds: ['c_def_1', 'c_thm_1']
    };

    const md = buildGeminiGemKnowledgePack({
      course: stagedCourse,
      progress: stageBoundaryProgress,
      locale: 'en',
      masteryPct: 33,
      weakChapterLabels: []
    });
    expect(md).toContain('### Locked Future Chapters (Do Not Spoiler)\n- Ch 3');
    expect(md).not.toMatch(/Locked Future Chapters[\s\S]*?- Ch 2/);

    const sandboxMd = buildGeminiGemKnowledgePack({
      course: stagedCourse,
      progress: { ...stageBoundaryProgress, sandboxMode: true },
      locale: 'en',
      masteryPct: 33,
      weakChapterLabels: []
    });
    expect(sandboxMd).not.toContain('Locked Future Chapters');
  });

  it('tolerantly parses whole Gemini reply and strips hallucinated rubric IDs', () => {
    const reply = [
      'Good base case ($n = 0$), but you skipped the inductive hypothesis!',
      '',
      '```trivial-rubric',
      JSON.stringify({
        criteriaIds: ['c1', 'hallucinated_id', 'c1'],
        mistakeIds: ['m1', 'fake_mistake'],
        suggestedRating: 'again'
      }),
      '```'
    ].join('\n');

    const parsed = parseAiRubricCritique(reply, mockRubric);
    expect(parsed.hasStructuredBlock).toBe(true);
    expect(parsed.criteriaIds).toEqual(['c1']);
    expect(parsed.mistakeIds).toEqual(['m1']);
    expect(parsed.invalidCriteriaCount).toBe(2);
    expect(parsed.suggestedRating).toBe('again');
    expect(parsed.feedbackMarkdown).toContain('$n = 0$');
    expect(parsed.feedbackMarkdown).not.toContain('hallucinated_id');
  });

  it('falls back gracefully on malformed JSON or prose-only rating tags', () => {
    const broken = 'Nice try!\n```trivial-rubric\n{not json\n```\n[RATING: GOOD]';
    const parsed = parseAiRubricCritique(broken, mockRubric);
    expect(parsed.hasStructuredBlock).toBe(false);
    expect(parsed.criteriaIds).toEqual([]);
    expect(parsed.suggestedRating).toBe('good');
    expect(parsed.feedbackMarkdown).toContain('Nice try!');
  });

  it('formats seeded handoff messages into a follow-up Subscription Mode prompt', () => {
    const text = formatHandoffSeedAsPrompt([
      { role: 'user', content: 'Let x be arbitrary.' },
      { role: 'assistant', content: 'You missed the non-empty check.' }
    ]);
    expect(text).toContain('My attempt:\nLet x be arbitrary.');
    expect(text).toContain('Previous feedback:\nYou missed the non-empty check.');
    expect(formatHandoffSeedAsPrompt([], 'Fallback')).toBe('Fallback');
  });

  it('dispatches SUBSCRIPTION_PREFS_EVENT when subscription prefs are saved', () => {
    const origWindow = (globalThis as unknown as { window?: unknown }).window;
    let fired = false;
    (globalThis as unknown as { window: { dispatchEvent: (e: Event) => boolean } }).window = {
      dispatchEvent: (e: Event) => {
        if (e.type === SUBSCRIPTION_PREFS_EVENT) fired = true;
        return true;
      }
    };
    try {
      saveSubscriptionPrefs({ target: 'claude', gemCompactMode: true });
      expect(fired).toBe(true);
    } finally {
      (globalThis as unknown as { window?: unknown }).window = origWindow;
    }
  });

  it('ignores quoted [RATING: EASY] tags buried in earlier prose lines', () => {
    const prose = [
      'Your proof does NOT qualify for [RATING: EASY] yet because step 2 has a gap.',
      'Please justify the boundedness claim carefully.',
      'Once fixed, re-check the induction hypothesis.',
      'Keep practicing!'
    ].join('\n');
    const parsed = parseAiRubricCritique(prose, mockRubric);
    expect(parsed.suggestedRating).toBeUndefined();
  });
});
