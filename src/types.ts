// Core TypeScript data schema for Trivial

export type Locale = 'en' | 'de' | 'fr' | 'it';
export type AppView = 'atelier' | 'constellation' | 'exercises' | 'bosses' | 'progress';
export type CardCategory = 'axiom' | 'catalyst' | 'theorem' | 'auxiliary';

export interface CardTextContent {
  title: string;
  shortDesc: string;
  intuition: string;
}
export type LocalizedCardText = Partial<Record<Locale, CardTextContent>> & { de: CardTextContent };
export type LocalizedTextMap = Partial<Record<Locale, string>> & { de: string };

export interface CardOperationalGuide {
  proofOpener: LocalizedTextMap;
  formalNegationLatex?: string;
  negationNote?: LocalizedTextMap;
  boundaryExample?: LocalizedTextMap;
  boundaryNonExample?: LocalizedTextMap;
}

export interface MathCard {
  id: string;
  chapterRef: string;
  category: CardCategory;
  isStarter: boolean;
  formulaLatex?: string;
  operational?: CardOperationalGuide;
  text: LocalizedCardText;
}

export interface SynthesisRecipe {
  id: string;
  inputs: [string, string];
  outputCardId: string;
  reactionExplanation: LocalizedTextMap;
}

export interface NearMissCounterexample {
  inputs: [string, string];
  counterexampleLatex?: string;
  explanation: LocalizedTextMap;
}

export interface BossHypothesis {
  id: string;
  cardId: string;
  text: LocalizedTextMap;
}

export interface LeanVerification {
  engine: string;
  theoremName: string;
  axioms: string[];
  leanSource: string;
  verifiedAt: string;
}

export interface ProofBoss {
  id: string;
  tier: 1 | 2 | 3 | 4;
  requiredTheoremIds: string[];
  title: LocalizedTextMap;
  problemStatement: LocalizedTextMap;
  phase1Hypotheses: BossHypothesis[];
  phase2Target: {
    inputs: [string, string];
    auxiliaryCardId: string;
    explanation: LocalizedTextMap;
  };
  phase3Strike: {
    inputs: [string, string];
    victoryProofSkeleton: LocalizedTextMap;
  };
  verification?: LeanVerification;
}

export interface ChapterStage {
  id: string;
  key: string;
  chapterPrefixes: string[];
  shortTitle: LocalizedTextMap;
  label: LocalizedTextMap;
  starterCardIds: string[];
  theoremIds: string[];
}

export type ExerciseDifficulty = 'warmup' | 'standard' | 'exam';
export type ExerciseKind = 'true_false' | 'multiple_choice' | 'self_check' | 'guided_proof';

export type GuidedStepRole = 'select_block' | 'unfold_def' | 'adapt_step' | 'conclude';

export interface GuidedStepBase {
  id: string;
  role: GuidedStepRole;
  prompt: LocalizedTextMap;
  hint?: LocalizedTextMap;
  canonicalProofLine: LocalizedTextMap;
}

export interface GuidedSelectBlocksStep extends GuidedStepBase {
  mechanic: 'select_blocks';
  poolCardIds: string[];
  requiredCardIds: string[];
  wrongFeedback?: LocalizedTextMap;
}

export interface GuidedNumericRange {
  min?: number;
  max?: number;
  minExclusive?: boolean;
  maxExclusive?: boolean;
  integerOnly?: boolean;
}

export interface GuidedTemplateBlank {
  id: string;
  placeholder?: string;
  acceptedTokenIds?: string[];
  acceptedExpressions?: string[];
  numericRange?: GuidedNumericRange;
  wrongFeedback?: LocalizedTextMap;
}

export interface GuidedLinearRelation {
  coeffs: Record<string, number>;
  rhs: number;
  integerOnly?: boolean;
}

export interface GuidedFillTemplateStep extends GuidedStepBase {
  mechanic: 'fill_template';
  template: LocalizedTextMap;
  inputMode: 'tokens' | 'freeform';
  blanks: GuidedTemplateBlank[];
  tokens?: Array<{ id: string; label: LocalizedTextMap }>;
  linearRelation?: GuidedLinearRelation;
}

export interface GuidedFreeformStep extends GuidedStepBase {
  mechanic: 'freeform_step';
  checklist: LocalizedTextMap[];
}

export interface GuidedChoiceStep extends GuidedStepBase {
  mechanic: 'choice';
  options: Array<{
    id: string;
    text: LocalizedTextMap;
    feedback?: LocalizedTextMap;
  }>;
  correctOptionId: string;
}

export type GuidedProofStep =
  | GuidedSelectBlocksStep
  | GuidedFillTemplateStep
  | GuidedFreeformStep
  | GuidedChoiceStep;

export interface ExerciseOption {
  id: string;
  text: LocalizedTextMap;
}

export interface PracticeExercise {
  id: string;
  stageId: string;
  difficulty: ExerciseDifficulty;
  kind: ExerciseKind;
  relatedCardIds: string[];
  title: LocalizedTextMap;
  prompt: LocalizedTextMap;
  correctBool?: boolean;
  options?: ExerciseOption[];
  correctOptionId?: string;
  guidedSteps?: GuidedProofStep[];
  hints: LocalizedTextMap[];
  solution: LocalizedTextMap;
  verification?: LeanVerification;
}

export interface HypothesisDropCase {
  id: string;
  hypothesisLabel: LocalizedTextMap;
  prompt: LocalizedTextMap;
  options: Array<{
    id: string;
    text: LocalizedTextMap;
    isCorrect: boolean;
    explanation: LocalizedTextMap;
  }>;
}

export interface CounterexampleDrill {
  id: string;
  courseId: string;
  cardId: string;
  chapterRef: string;
  theoremTitle: LocalizedTextMap;
  theoremStatement: LocalizedTextMap;
  hypotheses: HypothesisDropCase[];
}

export interface CourseData {
  courseId: string;
  defaultLocale: Locale;
  notationHint?: string;
  shortLabel: LocalizedTextMap;
  title: LocalizedTextMap;
  subtitle: LocalizedTextMap;
  chapters: Array<{ key: string; label: LocalizedTextMap }>;
  chapterStages: ChapterStage[];
  cards: MathCard[];
  recipes: SynthesisRecipe[];
  nearMisses: NearMissCounterexample[];
  bosses: ProofBoss[];
  exercises: PracticeExercise[];
  counterexampleDrills?: CounterexampleDrill[];
  /** False on initial browser boot before lazy exercise/counterexample chunks finish loading. */
  detailsLoaded?: boolean;
}

// Trivial v3: Mastery, Spaced Repetition, XP & BYOK AI Tutor
export type MasteryLevel = 'not_started' | 'attempted' | 'familiar' | 'proficient' | 'mastered';
export type SelfCheckConfidence = 'again' | 'good' | 'easy';
export type MasterySeal = 'novice' | 'apprentice' | 'scholar' | 'magister' | 'qed_master';

export interface ExerciseMasteryRecord {
  level: MasteryLevel;
  attempts: number;
  correctCount: number;
  streak: number;
  hintsUsed: number;
  lastPracticedAt: number;
  nextReviewAt: number;
  easeFactor?: number;
  confidence?: SelfCheckConfidence;
}

export interface DailyActivityEntry {
  xp: number;
  solved: number;
}

export interface ExamHistoryEntry {
  timestamp: number;
  mode: 'mock' | 'mastery';
  correct: number;
  total: number;
  xpEarned: number;
  pointsEarned?: number;
  pointsMax?: number;
  swissGrade?: number;
}

export interface CardRecallRecord {
  streak: number;
  intervalDays: number;
  lastReviewedAt: number;
  nextReviewAt: number;
  easeFactor?: number;
  lastRating: SelfCheckConfidence;
}

export interface CourseProgressState {
  unlockedIds: string[];
  defeatedBossIds: string[];
  solvedExerciseIds: string[];
  solvedCounterexampleKeys?: string[];
  sandboxMode: boolean;
  exerciseMastery: Record<string, ExerciseMasteryRecord>;
  cardRecall?: Record<string, CardRecallRecord>;
  xp: number;
  comboStreak: number;
  bestCombo: number;
  dailyActivity: Record<string, DailyActivityEntry>;
  examHistory: ExamHistoryEntry[];
}

export type AiProvider = 'gemini' | 'openai' | 'anthropic' | 'custom';

export interface AiTutorConfig {
  provider: AiProvider;
  apiKey: string;
  /** Isolated per-provider keys so switching to/from `custom` never leaks another provider's secret. */
  apiKeys?: Partial<Record<AiProvider, string>>;
  model: string;
  customBaseUrl?: string;
  socraticMode: boolean;
  docked?: boolean;
  /** When true, API keys are stored only in sessionStorage (cleared when the tab closes). */
  sessionOnly?: boolean;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  imageDataUrl?: string;
  hadImage?: boolean;
}

export interface AiPrerequisiteDiagnostic {
  cardId: string;
  title: string;
  chapterRef: string;
  status: 'locked' | 'weak' | 'known';
}

export interface AiTutorThread {
  key: string;
  courseId: string;
  messages: AiChatMessage[];
  updatedAt: number;
}

export interface AiTutorHandoffPayload {
  exercise?: PracticeExercise;
  prompt?: string;
  seedMessages?: Array<{
    role: 'user' | 'assistant';
    content: string;
    imageDataUrl?: string;
  }>;
  nonce: number;
}

export interface AiTutorContext {
  course: CourseData;
  locale: Locale;
  view: AppView;
  activeCard?: MathCard | null;
  activeExercise?: PracticeExercise | null;
  activeBoss?: ProofBoss | null;
  masteryPct: number;
  weakChapterLabels: string[];
  unlockedCardIds?: string[];
  prerequisites?: AiPrerequisiteDiagnostic[];
  recentMistakeTitles?: string[];
  workspaceSnapshot?: string;
}
