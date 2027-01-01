// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getUiText } from '../../i18n';
import { ExamChallengeRunner } from '../exercises/ExamChallengeRunner';
import { PracticeCard } from '../exercises/PracticeCard';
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

  it('does not expose SoftEffortGate or canonicalProofLine in Blank Page during an unsubmitted exam', async () => {
    const t = getUiText('de');
    const guidedEx: PracticeExercise = {
      id: 'ex_guided_exam',
      stageId: 'st1',
      difficulty: 'exam',
      kind: 'guided_proof',
      relatedCardIds: ['t1'],
      title: { de: 'Guided Exam Proof' },
      prompt: { de: 'Prove step by step.' },
      hints: [{ de: 'Hint 1' }],
      solution: { de: 'SECRET_FULL_SOLUTION' },
      guidedSteps: [
        {
          id: 's1',
          role: 'conclude',
          mechanic: 'choice',
          prompt: { de: 'Pick the right step.' },
          options: [{ id: 'o1', text: { de: 'Option 1' } }],
          correctOptionId: 'o1',
          canonicalProofLine: { de: 'SECRET_CANONICAL_PROOF_LINE' }
        }
      ]
    };

    render(
      <ExamChallengeRunner
        examModeKind="mock"
        examQuestions={[guidedEx]}
        examAnswers={{}}
        examSelfGrades={{}}
        examSubmitted={false}
        examTimerMin={30}
        secondsLeft={1200}
        examSessionNonce={2}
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

    const blankBtn = await screen.findByText(t.guidedTierBlankPage, undefined, { timeout: 5000 });
    fireEvent.click(blankBtn);

    await waitFor(() => {
      expect(screen.queryByText(t.effortGateBypassBtn)).toBeNull();
      expect(screen.queryByText('SECRET_CANONICAL_PROOF_LINE')).toBeNull();
    });
  });

  it('keeps effortBypassed true when typing in ProofWorkspace after exam submission', async () => {
    const t = getUiText('de');
    const onRecordAttempt = vi.fn();
    const rubricSelfCheck: PracticeExercise = {
      id: 'ex_rubric_post',
      stageId: 'st1',
      difficulty: 'exam',
      kind: 'self_check',
      relatedCardIds: ['t1'],
      title: { de: 'Rubric Post-Submit' },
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
        examQuestions={[rubricSelfCheck]}
        examAnswers={{}}
        examSelfGrades={{}}
        examSubmitted={true}
        examTimerMin={30}
        secondsLeft={0}
        examSessionNonce={3}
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
        onRecordAttempt={onRecordAttempt}
        onUpdateLatestExamHistory={vi.fn()}
        onInspectLean={vi.fn()}
        onAskAiExercise={vi.fn()}
      />
    );

    const toggleBtn = await screen.findByText(
      t.proofScratchpadToggle || t.proofWorkspaceTitle,
      undefined,
      { timeout: 5000 }
    );
    fireEvent.click(toggleBtn);
    const textTabBtn = await screen.findByText(t.proofTabText);
    fireEvent.click(textTabBtn);

    const textarea = await waitFor(() => {
      const el = document.querySelector('textarea');
      expect(el).toBeTruthy();
      return el as HTMLTextAreaElement;
    });
    fireEvent.change(textarea, { target: { value: 'Post-submission draft text' } });

    fireEvent.click(screen.getByText('Criterion 1'));
    fireEvent.click(screen.getByText(t.rubricSubmitBtn));

    expect(onRecordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        exercise: rubricSelfCheck,
        effortBypassed: true,
        confidence: 'good'
      })
    );
  });

  it('enforces SoftEffortGate on a due already-solved self_check exercise in PracticeCard', () => {
    const t = getUiText('de');
    const dueSelfCheck: PracticeExercise = {
      id: 'ex_due_sc',
      stageId: 'st1',
      difficulty: 'standard',
      kind: 'self_check',
      relatedCardIds: ['t1'],
      title: { de: 'Due Self Check' },
      prompt: { de: 'Prove it again.' },
      hints: [],
      solution: { de: 'SECRET_DUE_SOLUTION' }
    };

    render(
      <PracticeCard
        exercise={dueSelfCheck}
        stageLabel="Kap. 1"
        cardMap={{ a1: minimalCourse.cards[0], t1: minimalCourse.cards[1] }}
        isSolved={true}
        masteryRecord={{
          level: 'familiar',
          attempts: 1,
          correctCount: 1,
          streak: 1,
          hintsUsed: 0,
          lastPracticedAt: Date.now() - 2 * 86_400_000,
          nextReviewAt: Date.now() - 86_400_000,
          easeFactor: 2.5
        }}
        resetEpoch={0}
        locale="de"
        t={t}
        aiConfig={baseAiConfig}
        aiContext={baseAiContext}
        onRecordAttempt={vi.fn()}
        onInspectCard={vi.fn()}
        onInspectLean={vi.fn()}
        onAskAiExercise={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText(t.showSolution));
    expect(screen.getByText(t.effortGateBypassBtn)).toBeTruthy();
    expect(screen.queryByText('SECRET_DUE_SOLUTION')).toBeNull();
  });

  it('preserves effortBypassed in PracticeCard when applying a staged AI critique after bypassing SoftEffortGate', async () => {
    const t = getUiText('de');
    const onRecordAttempt = vi.fn();
    const rubricEx: PracticeExercise = {
      id: 'ex_post_bypass_critique',
      stageId: 'st1',
      difficulty: 'exam',
      kind: 'self_check',
      relatedCardIds: ['t1'],
      title: { de: 'Post-Bypass Critique' },
      prompt: { de: 'Prove rigorously.' },
      rubric: {
        maxPoints: 4,
        criteria: [{ id: 'c1', points: 4, label: { de: 'Full Proof Criterion' } }]
      },
      hints: [],
      solution: { de: 'Official solution.' }
    };

    render(
      <PracticeCard
        exercise={rubricEx}
        stageLabel="Kap. 1"
        cardMap={{ a1: minimalCourse.cards[0], t1: minimalCourse.cards[1] }}
        isSolved={false}
        resetEpoch={0}
        locale="de"
        t={t}
        aiConfig={baseAiConfig}
        aiContext={baseAiContext}
        stagedCritique={{
          id: 'crit_1',
          courseId: minimalCourse.courseId,
          exerciseId: rubricEx.id,
          createdAt: Date.now(),
          source: 'mcp',
          critique: {
            feedbackMarkdown: 'Looks complete.',
            criteriaIds: ['c1'],
            mistakeIds: [],
            suggestedRating: 'easy',
            invalidCriteriaCount: 0,
            hasStructuredBlock: true
          }
        }}
        onRecordAttempt={onRecordAttempt}
        onInspectCard={vi.fn()}
        onInspectLean={vi.fn()}
        onAskAiExercise={vi.fn()}
      />
    );

    // 1. Bypass SoftEffortGate to reveal solution without an attempt
    fireEvent.click(screen.getByText(t.showSolution));
    fireEvent.click(screen.getByText(t.effortGateBypassBtn));

    // 2. Apply staged critique AFTER bypass — must NOT clear effortBypassed
    const applyBtn = await screen.findByText(t.subApplyCritiqueBtn, undefined, { timeout: 5000 });
    fireEvent.click(applyBtn);

    // 3. Confirm rubric -> rating must stay capped at 'good' with effortBypassed: true
    fireEvent.click(screen.getByText(t.rubricSubmitBtn));
    expect(onRecordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        exercise: rubricEx,
        effortBypassed: true,
        confidence: 'good'
      })
    );
  });
});
