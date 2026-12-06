import { describe, expect, it } from 'vitest';
import { disableStudyReminders, enableStudyReminders, parseStartupShortcut } from '../pwa';

describe('PWA startup shortcut deep-link parsing', () => {
  it('parses Due Reviews shortcut query parameters', () => {
    const parsed = parseStartupShortcut('?view=exercises&onlyDue=1', 42);
    expect(parsed.view).toBe('exercises');
    expect(parsed.exerciseNavSignal).toEqual({
      subMode: 'practice',
      stageId: 'ALL',
      onlyDue: true,
      nonce: 42
    });
  });

  it('parses Flashcards and Mock Exam shortcut query parameters', () => {
    const fc = parseStartupShortcut('?view=exercises&mode=flashcards', 99);
    expect(fc.view).toBe('exercises');
    expect(fc.exerciseNavSignal).toEqual({
      subMode: 'flashcards',
      stageId: undefined,
      onlyDue: undefined,
      nonce: 99
    });

    const exam = parseStartupShortcut('?view=exercises&mode=exam', 100);
    expect(exam.view).toBe('exercises');
    expect(exam.exerciseNavSignal?.subMode).toBe('exam');
  });

  it('parses direct view shortcuts and ignores invalid inputs or bogus mode values', () => {
    expect(parseStartupShortcut('?view=atelier', 1)).toEqual({ view: 'atelier' });
    expect(parseStartupShortcut('?view=atelier&mode=bogus', 1)).toEqual({ view: 'atelier' });
    expect(parseStartupShortcut('?view=progress', 1)).toEqual({ view: 'progress' });
    expect(parseStartupShortcut('?view=unknown', 1)).toEqual({});
    expect(parseStartupShortcut('', 1)).toEqual({});
  });

  it('resolves study reminder enable/disable without hanging when no SW is registered', async () => {
    const status = await enableStudyReminders();
    expect(['badge_only', 'denied', 'granted']).toContain(status);
    await expect(disableStudyReminders()).resolves.toBeUndefined();
  });
});
