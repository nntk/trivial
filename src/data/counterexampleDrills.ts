import { COURSES } from './courses';
import type { CounterexampleDrill, HypothesisDropCase } from '../types';

export type { CounterexampleDrill, HypothesisDropCase };

/** All counterexample drills assembled from `content/<course>/counterexamples.json`. */
export const COUNTEREXAMPLE_DRILLS: CounterexampleDrill[] = COURSES.flatMap(
  (c) => c.counterexampleDrills ?? []
);
