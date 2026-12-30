import { createContext, useContext } from 'react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AppView,
  CourseData,
  CourseProgressState,
  Locale,
  MathCard,
  SynthesisRecipe
} from '../types';
import type { UiTextMap } from '../i18n';

/**
 * Shared runtime slice broadcast from `App` to `AppViewRouter` and `AppOverlayHost`
 * to avoid duplicating core course/progress/i18n/AI props across both shell hosts.
 */
export interface TrivialAppContextValue {
  view: AppView;
  course: CourseData;
  cardMap: Record<string, MathCard>;
  recipeByOutput: Record<string, SynthesisRecipe>;
  activeProgress: CourseProgressState;
  completedVisualSet: Set<string>;
  locale: Locale;
  t: UiTextMap;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
}

export const TrivialAppContext = createContext<TrivialAppContextValue | null>(null);

export function useTrivialAppContext(): TrivialAppContextValue {
  const ctx = useContext(TrivialAppContext);
  if (!ctx) {
    throw new Error('useTrivialAppContext must be used inside <TrivialAppProvider>.');
  }
  return ctx;
}
