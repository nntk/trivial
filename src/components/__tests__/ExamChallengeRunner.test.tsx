// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { getUiText } from '../../i18n';
import { ExamChallengeRunner } from '../exercises/ExamChallengeRunner';
import { computeCourseMasterySummary } from '../../utils/mastery';
import type {
  AiTutorConfig,
  AiTutorContext,
  CourseData,
  CourseProgressState,
  PracticeExercise
} from '../../types';

const minimalCourse: CourseData = {
  courseId: 'test_course',
  defaultLocale: 'de',
  shortLabel: { de: 'Test' },
  title: { de: 'Test Course' },
  subtitle: { de: 'Sub' },
  chapters: [{ key: 'Ch. 1', label: { de: 'Kap. 1' } }],
  chapterStages: [
    {
      id: 'st1',
      key: 'Ch. 1',
      chapterPrefixes: ['1'],
      shortTitle: { de: 'Kap. 1' },
      label: { de: 'Kapitel 1' },
      starterCardIds: ['a1'],
      theoremIds: ['t1']
    }
  ],
  cards: [
    {
      id: 'a1',
      chapterRef: '1.1',
      category: 'axiom',
      isStarter: true,
      text: { de: { title: 'Axiom 1', shortDesc: '', intuition: '' } }
    },
    {
      id: 't1',
      chapterRef: '1.2',
      category: 'theorem',
      isStarter: false,
      text: { de: { title: 'Theorem 1', shortDesc: '', intuition: '' } }
    }
  ],
  recipes: [],
  nearMisses: [],
  bosses: [],
  exercises: [],
  detailsLoaded: false
};

const baseAiConfig: AiTutorConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.5-flash',
  socraticMode: true,
  sessionOnly: true
};

const baseAiContext: AiTutorContext = {
  course: minimalCourse,
  locale: 'de',
  view: 'exercises',
  masteryPct: 0,
  weakChapterLabels: []
};

describe('ExamChallengeRunner & detailsLoaded mastery guard', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders localized rateEasy/rateGood/rateAgain labels on non-rubric self_check exam items and ProofRubricPanel on rubric items', () => {
    const t = getUiText('de');
    const plainSelfCheck: PracticeExercise = {
      id: 'ex_plain',
      stageId: 'st1',
      difficulty: 'standard',
      kind: 'self_check',
      relatedCardIds: ['t1'],
      title: { de: 'Plain Proof' },
      prompt: { de: 'Prove it.' },
      hints: [],
      solution: { de: 'Q.E.D.' }
    };
    const rubricSelfCheck: PracticeExercise = {
      id: 'ex_rubric',
      stageId: 'st1',
      difficulty: 'exam',
      kind: 'self_check',
      relatedCardIds: ['t1'],
      title: { de: 'Rubric Proof' },
      prompt: { de: 'Prove with rubric.' },
      rubric: {
        maxPoints: 4,
        criteria: [{ id: 'c1', points: 4, label: { de: 'Criterion 1' } }]
      },
      hints: [],
      solution: { de: 'Q.E.D.' }
    };

    render(
      <ExamChallengeRunner
        examModeKind="mock"
        examQuestions={[plainSelfCheck, rubricSelfCheck]}
        examAnswers={{}}
        examSelfGrades={{}}
        examSubmitted={true}
        examTimerMin={30}
        secondsLeft={1200}
        examSessionNonce={1}
        stageById={{ st1: minimalCourse.chapterStages[0] }}
        cardMap={{ a1: minimalCourse.cards[0], t1: minimalCourse.cards[1] }}
        solvedExerciseIds={new Set()}
        masteryMap={{}}
        locale="de"
        t={t}
        aiConfig={baseAiConfig}
        aiContext={baseAiContext}
        onSubmit={vi.fn()}
        onExit={vi.fn()}
        onSelectAnswer={vi.fn()}
        onSetSelfGrade={vi.fn()}
        onRecordGuidedProofAttempt={vi.fn()}
        onRecordAttempt={vi.fn()}
        onUpdateLatestExamHistory={vi.fn()}
        onInspectLean={vi.fn()}
        onAskAiExercise={vi.fn()}
      />
    );

    expect(screen.getByText(`✓ ${t.rateEasy}`)).toBeTruthy();
    expect(screen.getByText(`~ ${t.rateGood}`)).toBeTruthy();
    expect(screen.getByText(`✕ ${t.rateAgain}`)).toBeTruthy();
    expect(screen.getByText('Criterion 1')).toBeTruthy();
  });

  it('does not inflate chapter mastery to 60% or award qed_master while detailsLoaded is false', () => {
    const emptyProgress: CourseProgressState = {
      unlockedIds: ['a1'],
      defeatedBossIds: [],
      solvedExerciseIds: [],
      sandboxMode: false,
      exerciseMastery: {},
      xp: 0,
      comboStreak: 0,
      bestCombo: 0,
      dailyActivity: {},
      examHistory: []
    };
    const summaryEmpty = computeCourseMasterySummary(minimalCourse, emptyProgress);
    expect(summaryEmpty.chapterStats[0].masteryPct).toBe(0);

    const allTheoremsProgress: CourseProgressState = {
      ...emptyProgress,
      unlockedIds: ['a1', 't1']
    };
    const summaryAllThms = computeCourseMasterySummary(minimalCourse, allTheoremsProgress);
    expect(summaryAllThms.seal).not.toBe('qed_master');
  });
});
