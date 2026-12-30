// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { getUiText } from '../../i18n';
import { TodaySessionRunner } from '../coach/TodaySessionRunner';
import type { CourseData } from '../../types';
import type { TodaySessionPlan } from '../../utils/studyCoach';

const minimalCourse = {
  courseId: 'test_course',
  defaultLocale: 'de',
  shortLabel: { de: 'Test' },
  title: { de: 'Test Course' },
  subtitle: { de: 'Sub' },
  chapters: [{ key: 'Ch. 1', label: { de: 'Ch. 1' } }],
  chapterStages: [
    {
      id: 's1',
      key: 'Ch. 1',
      chapterPrefixes: ['1.'],
      shortTitle: { de: 'Ch. 1' },
      label: { de: 'Ch. 1' },
      starterCardIds: ['a1'],
      theoremIds: []
    }
  ],
  cards: [
    {
      id: 'a1',
      chapterRef: '1.1',
      category: 'axiom',
      isStarter: true,
      text: { de: { title: 'Axiom 1', shortDesc: 'Desc', intuition: 'Int' } }
    }
  ],
  recipes: [],
  nearMisses: [],
  bosses: [],
  exercises: []
} as unknown as CourseData;

const plan: TodaySessionPlan = {
  estimatedMinutes: 5,
  semesterWeek: null,
  counts: {
    flashcards: 1,
    prereqRepairs: 0,
    misconceptionChecks: 0,
    proofPractice: 0
  },
  items: [
    {
      id: 'fc:a1',
      kind: 'flashcard',
      cardId: 'a1',
      reason: 'due_srs'
    }
  ]
};

describe('TodaySessionRunner', () => {
  it('renders refresh button when onRefreshPlan is provided and triggers callback on click', () => {
    const onRefreshPlan = vi.fn();
    render(
      <TodaySessionRunner
        plan={plan}
        course={minimalCourse}
        cardMap={{ a1: minimalCourse.cards[0] }}
        completedItemIds={[]}
        locale="de"
        t={{
          ...getUiText('de'),
          todaySessionTitle: 'Heutige Sitzung',
          todaySessionRefreshBtn: 'Plan aktualisieren',
          close: 'Schliessen'
        }}
        onMarkItemCompleted={vi.fn()}
        onRefreshPlan={onRefreshPlan}
        onOpenFlashcards={vi.fn()}
        onOpenCounterexamples={vi.fn()}
        onOpenExercise={vi.fn()}
        onInspectCard={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const refreshBtn = screen.getByTestId('today-session-refresh-btn');
    expect(refreshBtn).toBeTruthy();
    fireEvent.click(refreshBtn);
    expect(onRefreshPlan).toHaveBeenCalledTimes(1);
  });
});
