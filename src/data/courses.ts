import courseOrder from '@content/courses.json';
import type {
  ChapterStage,
  CounterexampleDrill,
  CourseData,
  Locale,
  LocalizedTextMap,
  MathCard,
  NearMissCounterexample,
  PracticeExercise,
  ProofBoss,
  SynthesisRecipe
} from '../types';

interface RawCourseMeta {
  courseId: string;
  defaultLocale: Locale;
  notationHint?: string;
  shortLabel: LocalizedTextMap;
  title: LocalizedTextMap;
  subtitle: LocalizedTextMap;
  chapters: Array<{ key: string; label: LocalizedTextMap }>;
  stageFiles: string[];
}

interface RawStageFile {
  id: string;
  key: string;
  chapterPrefixes: string[];
  shortTitle: LocalizedTextMap;
  label: LocalizedTextMap;
  cards: MathCard[];
  recipes?: SynthesisRecipe[];
  nearMisses?: NearMissCounterexample[];
}

interface RawBossesFile {
  auxiliaryCards?: MathCard[];
  bosses?: ProofBoss[];
}

interface RawExercisesFile {
  exercises?: PracticeExercise[];
}

interface RawCounterexamplesFile {
  counterexamples?: CounterexampleDrill[];
}

const courseMetaModules = import.meta.glob<RawCourseMeta>('../../content/*/course.json', {
  eager: true,
  import: 'default'
});
const stageModules = import.meta.glob<RawStageFile>('../../content/*/stages/*.json', {
  eager: true,
  import: 'default'
});
const bossesModules = import.meta.glob<RawBossesFile>('../../content/*/bosses.json', {
  eager: true,
  import: 'default'
});
const exerciseModules = import.meta.glob<RawExercisesFile>('../../content/*/exercises/*.json', {
  eager: true,
  import: 'default'
});
const counterexampleModules = import.meta.glob<RawCounterexamplesFile>(
  '../../content/*/counterexamples.json',
  {
    eager: true,
    import: 'default'
  }
);

function assembleCourse(slug: string): CourseData {
  const meta = courseMetaModules[`../../content/${slug}/course.json`];
  const bossesFile = bossesModules[`../../content/${slug}/bosses.json`] ?? {};
  const counterexamplesFile = counterexampleModules[`../../content/${slug}/counterexamples.json`] ?? {};
  if (!meta) {
    throw new Error(`Missing content/${slug}/course.json`);
  }

  const chapterStages: ChapterStage[] = [];
  const cards: MathCard[] = [];
  const recipes: SynthesisRecipe[] = [];
  const nearMisses: NearMissCounterexample[] = [];

  for (const fn of meta.stageFiles) {
    const st = stageModules[`../../content/${slug}/stages/${fn}`];
    if (!st) {
      throw new Error(`Missing content/${slug}/stages/${fn}`);
    }
    chapterStages.push({
      id: st.id,
      key: st.key,
      chapterPrefixes: st.chapterPrefixes,
      shortTitle: st.shortTitle,
      label: st.label,
      starterCardIds: st.cards.filter((c) => c.isStarter).map((c) => c.id),
      theoremIds: st.cards.filter((c) => !c.isStarter && c.category === 'theorem').map((c) => c.id)
    });
    cards.push(...st.cards);
    if (st.recipes) recipes.push(...st.recipes);
    if (st.nearMisses) nearMisses.push(...st.nearMisses);
  }

  if (bossesFile.auxiliaryCards) {
    cards.push(...bossesFile.auxiliaryCards);
  }

  const exercises: PracticeExercise[] = [];
  for (const fn of meta.stageFiles) {
    const exFile = exerciseModules[`../../content/${slug}/exercises/${fn}`];
    if (exFile?.exercises) {
      exercises.push(...exFile.exercises);
    }
  }

  return {
    courseId: meta.courseId,
    defaultLocale: meta.defaultLocale,
    notationHint: meta.notationHint,
    shortLabel: meta.shortLabel,
    title: meta.title,
    subtitle: meta.subtitle,
    chapters: meta.chapters,
    chapterStages,
    cards,
    recipes,
    nearMisses,
    bosses: bossesFile.bosses ?? [],
    exercises,
    counterexampleDrills: counterexamplesFile.counterexamples ?? []
  };
}

export const COURSES: CourseData[] = (courseOrder as string[]).map(assembleCourse);
