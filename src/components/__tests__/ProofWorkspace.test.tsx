// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { getUiText } from '../../i18n';
import { ProofWorkspace } from '../exercises/ProofWorkspace';
import type {
  AiTutorConfig,
  AiTutorContext,
  CourseData,
  PracticeExercise,
  StagedProofCritique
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
  cards: [],
  recipes: [],
  nearMisses: [],
  bosses: [],
  exercises: [],
  counterexampleDrills: []
};

const sampleExercise: PracticeExercise = {
  id: 'ex_proof_1',
  stageId: 'st1',
  difficulty: 'standard',
  kind: 'self_check',
  relatedCardIds: [],
  title: { de: 'Beweisübung' },
  prompt: { de: 'Beweise die Aussage.' },
  hints: [{ de: 'Hinweis 1' }],
  solution: { de: 'Lösung.' },
  rubric: {
    maxPoints: 4,
    criteria: [
      { id: 'c1', points: 2, label: { de: 'Schritt 1' } },
      { id: 'c2', points: 2, label: { de: 'Schritt 2' } }
    ]
  }
};

const aiConfig: AiTutorConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.5-flash',
  socraticMode: true
};

const aiContext: AiTutorContext = {
  course: minimalCourse,
  locale: 'de',
  view: 'exercises',
  sandboxMode: false,
  masteryPct: 0,
  weakChapterLabels: [],
  unlockedCardIds: []
};

afterEach(() => {
  cleanup();
});

describe('ProofWorkspace fail-closed suggestedRating', () => {
  it('fails closed to again when a staged MCP critique omits suggestedRating', () => {
    const t = getUiText('de');
    const onEval = vi.fn();
    const onAck = vi.fn();
    const staged: StagedProofCritique = {
      id: 'crit_1',
      courseId: 'test_course',
      exerciseId: 'ex_proof_1',
      createdAt: Date.now(),
      source: 'mcp',
      critique: {
        feedbackMarkdown: 'Der Beweis lässt einen Zwischenschritt aus.',
        criteriaIds: ['c1'],
        mistakeIds: [],
        invalidCriteriaCount: 0,
        hasStructuredBlock: true
      }
    };

    render(
      <ProofWorkspace
        exercise={sampleExercise}
        aiConfig={aiConfig}
        aiContext={aiContext}
        t={t}
        stagedCritique={staged}
        onAcknowledgeStagedCritique={onAck}
        onAiEvaluationComplete={onEval}
        onAskAiExercise={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: t.subApplyCritiqueBtn || 'Apply Critique' }));

    expect(onEval).toHaveBeenCalledTimes(1);
    expect(onEval.mock.calls[0][0].suggestedRating).toBe('again');
    expect(onAck).toHaveBeenCalledWith('crit_1');
    expect(screen.getByText('again')).toBeTruthy();
  });

  it('fails closed to again when a pasted critique omits suggestedRating, and preserves explicit ratings', () => {
    const t = getUiText('de');
    const onEval = vi.fn();

    render(
      <ProofWorkspace
        exercise={sampleExercise}
        aiConfig={aiConfig}
        aiContext={aiContext}
        t={t}
        defaultOpen
        onAiEvaluationComplete={onEval}
        onAskAiExercise={vi.fn()}
      />
    );

    // 1. Plain-text paste without rating tag -> fails closed to 'again'
    fireEvent.click(
      screen.getByRole('button', { name: t.subPasteCritiqueTitle || 'Paste AI Critique' })
    );
    const textarea = screen.getByPlaceholderText(
      t.subPasteCritiquePlaceholder ||
        "Paste Gemini's entire reply (prose + ```trivial-rubric JSON block) or just the JSON..."
    );
    fireEvent.change(textarea, { target: { value: 'Sieht teilweise gut aus, aber Begründung fehlt.' } });
    fireEvent.click(screen.getByRole('button', { name: t.subApplyCritiqueBtn || 'Apply Critique' }));

    expect(onEval).toHaveBeenCalledTimes(1);
    expect(onEval.mock.calls[0][0].suggestedRating).toBe('again');

    // 2. Structured trivial-rubric block with explicit 'easy' -> preserved as 'easy'
    fireEvent.click(
      screen.getByRole('button', { name: t.subPasteCritiqueTitle || 'Paste AI Critique' })
    );
    const textarea2 = screen.getByPlaceholderText(
      t.subPasteCritiquePlaceholder ||
        "Paste Gemini's entire reply (prose + ```trivial-rubric JSON block) or just the JSON..."
    );
    fireEvent.change(textarea2, {
      target: {
        value:
          'Vollständig und sauber.\n```trivial-rubric\n{"criteriaIds":["c1","c2"],"mistakeIds":[],"suggestedRating":"easy"}\n```'
      }
    });
    fireEvent.click(screen.getByRole('button', { name: t.subApplyCritiqueBtn || 'Apply Critique' }));

    expect(onEval).toHaveBeenCalledTimes(2);
    expect(onEval.mock.calls[1][0].suggestedRating).toBe('easy');
  });
});
