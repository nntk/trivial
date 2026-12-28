export {
  AI_CONFIG_STORAGE_KEY,
  AI_THREADS_STORAGE_KEY,
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_STREAM_IDLE_TIMEOUT_MS,
  MAX_MESSAGES_PER_THREAD,
  MAX_STORED_MESSAGE_CHARS,
  MAX_STORED_THREADS,
  PROVIDER_DEFAULTS,
  THREAD_TTL_MS,
  clearAllAiKeys,
  hasAnySavedAiKey,
  isAiConfigured,
  loadAiTutorConfig,
  saveAiTutorConfig,
  switchAiProvider,
  validateCustomBaseUrl,
  type ProviderModelPreset
} from './ai/aiConfig';

export {
  buildTutorSystemPrompt,
  computePrerequisiteDiagnostics,
  enrichContextForExercise,
  selectProgressiveUnlockedToolkit,
  type ProgressiveToolkitSelection
} from './ai/aiPrompts';

export {
  evaluateGuidedStepWithAi,
  evaluateProofWithAi,
  extractSseDelta,
  normalizeStrictTurnOrder,
  parseDataUrl,
  sendAiChat,
  streamAiChat,
  type AiChatInputMessage,
  type NormalizedAiTurn
} from './ai/aiClient';

export {
  clearAllTutorThreads,
  clearCourseTutorThreads,
  clearTutorThread,
  createChatMessage,
  getSavedTutorThreadCount,
  getTutorThreadKey,
  loadTutorThread,
  loadTutorThreads,
  saveTutorThread
} from './ai/aiThreads';

export {
  SUBSCRIPTION_PREFS_EVENT,
  SUBSCRIPTION_PREFS_STORAGE_KEY,
  SUBSCRIPTION_TARGET_LABELS,
  SUBSCRIPTION_TARGET_URLS,
  buildGeminiGemKnowledgePack,
  buildTutorSkillMarkdown,
  buildRubricContractInstructions,
  buildSubscriptionPrompt,
  copyOrDownloadPng,
  copyTextToClipboard,
  downloadMarkdownFile,
  formatHandoffSeedAsPrompt,
  loadSubscriptionPrefs,
  parseAiRubricCritique,
  saveSubscriptionPrefs
} from './ai/subscriptionHandoff';
