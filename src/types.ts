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

export type MisconceptionTag =
  | 'quantifier_order'
  | 'missing_hypothesis'
  | 'domain_or_char_edge_case'
  | 'algebraic_bound'
  | 'converse_confusion'
  | 'logical_negation';

export type VisualLabId = 'eps_n' | 'eps_delta_ivt' | 'linmap_2d' | 'deriv_integral';
export type GuidedProofTier = 'scaffolded' | 'faded' | 'blank_page';
export type FlashcardMasteryStage = 1 | 2 | 3 | 4 | 5;

export interface CardOperationalGuide {
  proofOpener?: LocalizedTextMap;
  formalNegationLatex?: string;
  negationNote?: LocalizedTextMap;
  boundaryExample?: LocalizedTextMap;
  boundaryNonExample?: LocalizedTextMap;
  /** Theorem-oriented operational cues (when to invoke, preconditions, common traps). */
  whenToApply?: LocalizedTextMap;
  hypothesisChecklist?: LocalizedTextMap[];
  typicalTrap?: LocalizedTextMap;
}

export interface MathCard {
  id: string;
  chapterRef: string;
  category: CardCategory;
  isStarter: boolean;
  formulaLatex?: string;
  operational?: CardOperationalGuide;
  visualLabId?: VisualLabId;
  text: LocalizedCardText;
}

export interface RecipeJustificationOption {
  id: string;
  text: LocalizedTextMap;
  isCorrect: boolean;
  feedback: LocalizedTextMap;
  misconceptionTag?: MisconceptionTag;
}

export interface RecipeJustificationCheck {
  prompt: LocalizedTextMap;
  options: RecipeJustificationOption[];
}

export interface SynthesisRecipe {
  id: string;
  inputs: [string, string];
  outputCardId: string;
  reactionExplanation: LocalizedTextMap;
  /** Tier 1 conceptual Atelier hint before highlighting specific input cards. */
  socraticHint?: LocalizedTextMap;
  /** Campaign-mode strict justification gate unlocked before revealing the theorem. */
  justificationCheck?: RecipeJustificationCheck;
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

export interface BossDistractorHypothesis {
  id: string;
  text: LocalizedTextMap;
  rejectReason: LocalizedTextMap;
  misconceptionTag?: MisconceptionTag;
}

export interface BossPhase4AuditOption {
  id: string;
  text: LocalizedTextMap;
  isCorrect: boolean;
  feedback: LocalizedTextMap;
  misconceptionTag?: MisconceptionTag;
}

export interface BossPhase4AuditItem {
  id: string;
  prompt: LocalizedTextMap;
  options: BossPhase4AuditOption[];
}

export interface ProofBoss {
  id: string;
  tier: 1 | 2 | 3 | 4;
  requiredTheoremIds: string[];
  title: LocalizedTextMap;
  problemStatement: LocalizedTextMap;
  phase1Hypotheses: BossHypothesis[];
  phase1Distractors?: BossDistractorHypothesis[];
  phase2Target: {
    inputs: [string, string];
    auxiliaryCardId: string;
    explanation: LocalizedTextMap;
  };
  phase2Hints?: LocalizedTextMap[];
  phase3Strike: {
    inputs: [string, string];
    victoryProofSkeleton: LocalizedTextMap;
  };
  phase3Hints?: LocalizedTextMap[];
  phase4Audit?: BossPhase4AuditItem[];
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
  /** Optional UZH Herbstsemester week numbers (1..14) covering this stage. */
  semesterWeeks?: number[];
}

export type ExerciseDifficulty = 'warmup' | 'standard' | 'exam';
export type ExerciseKind = 'true_false' | 'multiple_choice' | 'self_check' | 'guided_proof';

export type GuidedStepRole = 'select_block' | 'unfold_def' | 'adapt_step' | 'conclude';

export interface ProofRubricCriterion {
  id: string;
  points: number;
  label: LocalizedTextMap;
  misconceptionTag?: MisconceptionTag;
}

export interface ProofRubricMistakeFlag {
  id: string;
  label: LocalizedTextMap;
  fatal: boolean;
  misconceptionTag: MisconceptionTag;
}

export interface ProofRubric {
  maxPoints: number;
  criteria: ProofRubricCriterion[];
  commonMistakes?: ProofRubricMistakeFlag[];
}

export interface GuidedStepBase {
  id: string;
  role: GuidedStepRole;
  prompt: LocalizedTextMap;
  hint?: LocalizedTextMap;
  /** Optional 1-3 progressive Socratic hints (Tier 1 Strategy -> Tier 2 Setup -> Tier 3 Blueprint). */
  stepHints?: LocalizedTextMap[];
  /** Optional known facts introduced/maintained for the live Given/Goal panel. */
  given?: LocalizedTextMap[];
  /** Optional active sub-goal displayed in the live Given/Goal panel. */
  goal?: LocalizedTextMap;
  misconceptionTag?: MisconceptionTag;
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
  misconceptionTag?: MisconceptionTag;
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
    misconceptionTag?: MisconceptionTag;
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
  rubric?: ProofRubric;
  misconceptionTag?: MisconceptionTag;
  visualLabId?: VisualLabId;
  hints: LocalizedTextMap[];
  solution: LocalizedTextMap;
  verification?: LeanVerification;
}

export interface HypothesisDropCase {
  id: string;
  hypothesisLabel: LocalizedTextMap;
  prompt: LocalizedTextMap;
  misconceptionTag?: MisconceptionTag;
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
  compactLabel?: string;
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

export interface MisconceptionRecord {
  count: number;
  lastSeenAt: number;
  recentSourceIds: string[];
}

export interface CourseProgressState {
  unlockedIds: string[];
  defeatedBossIds: string[];
  solvedExerciseIds: string[];
  solvedCounterexampleKeys?: string[];
  missedCounterexampleKeys?: string[];
  sandboxMode: boolean;
  exerciseMastery: Record<string, ExerciseMasteryRecord>;
  cardRecall?: Record<string, CardRecallRecord>;
  misconceptionLog?: Partial<Record<MisconceptionTag, MisconceptionRecord>>;
  flashcardStageByCard?: Record<string, FlashcardMasteryStage>;
  guidedTierByExercise?: Record<string, GuidedProofTier>;
  completedVisualChallenges?: string[];
  semesterWeek?: number | null;
  xp: number;
  comboStreak: number;
  bestCombo: number;
  dailyActivity: Record<string, DailyActivityEntry>;
  examHistory: ExamHistoryEntry[];
  /** Last local mutation timestamp (ms) used for cross-device LWW & reset conflict resolution. */
  updatedAt?: number;
  /** Timestamp (ms) of the most recent explicit course reset so Auto-Sync propagates resets cleanly. */
  resetAt?: number;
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

export interface AiMisconceptionSummaryItem {
  tag: MisconceptionTag;
  count: number;
  lastSeenAt: number;
}

export type SubscriptionTarget = 'gemini' | 'claude' | 'chatgpt' | 'copy_only';

export interface SubscriptionHandoffPrefs {
  target: SubscriptionTarget;
  gemCompactMode: boolean;
}

export interface ParsedRubricCritique {
  feedbackMarkdown: string;
  criteriaIds: string[];
  mistakeIds: string[];
  suggestedRating?: SelfCheckConfidence;
  invalidCriteriaCount: number;
  hasStructuredBlock: boolean;
}

export interface StagedProofCritique {
  id: string;
  courseId: string;
  exerciseId: string;
  createdAt: number;
  source: 'mcp' | 'paste';
  critique: ParsedRubricCritique;
}

export interface CompanionSyncConfig {
  enabled: boolean;
  baseUrl: string;
  token: string;
  includeProofImage: boolean;
  /** When true (default), pairing token is stored only in sessionStorage (safe on shared GitHub Pages origins). */
  sessionOnly?: boolean;
}

export interface GitHubSyncConfig {
  enabled: boolean;
  /** Automatically pull on launch/return and push debounced progress updates to the repo. */
  autoSync?: boolean;
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  token: string;
  sessionOnly?: boolean;
}

export type GitHubSyncRuntimeStatus =
  | 'off'
  | 'token_required'
  | 'idle'
  | 'pulling'
  | 'pushing'
  | 'synced'
  | 'offline_queued'
  | 'error';

export interface AiActiveAtelierTarget {
  cardId: string;
  chapterRef: string;
  title: string;
  shortDesc: string;
  formulaLatex?: string;
  hintTier: 0 | 1 | 2 | 3;
}

export interface AiTutorContext {
  course: CourseData;
  locale: Locale;
  view: AppView;
  sandboxMode?: boolean;
  activeChapterSummary?: string;
  activeAtelierTarget?: AiActiveAtelierTarget | null;
  activeCard?: MathCard | null;
  activeExercise?: PracticeExercise | null;
  activeBoss?: ProofBoss | null;
  masteryPct: number;
  weakChapterLabels: string[];
  unlockedCardIds?: string[];
  prerequisites?: AiPrerequisiteDiagnostic[];
  recentMistakeTitles?: string[];
  workspaceSnapshot?: string;
  misconceptionSummary?: AiMisconceptionSummaryItem[];
  semesterWeek?: number | null;
  activeGuidedTier?: GuidedProofTier;
  activeDraftText?: string;
  activeProofImageDataUrl?: string;
  cardRecallMap?: Record<string, CardRecallRecord>;
  exerciseMasteryMap?: Record<string, ExerciseMasteryRecord>;
}
