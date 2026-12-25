import type {
  AiChatMessage,
  AiPrerequisiteDiagnostic,
  AiProvider,
  AiTutorConfig,
  AiTutorContext,
  AiTutorThread,
  CardRecallRecord,
  CourseData,
  ExerciseMasteryRecord,
  Locale,
  MathCard,
  PracticeExercise,
  ProofBoss
} from '../types';
import { getCourseIndex } from './courseIndex';
import { getCardText, getLocalizedText } from './helpers';

export const AI_CONFIG_STORAGE_KEY = 'trivial_ai_tutor_config_v1';
export const AI_THREADS_STORAGE_KEY = 'trivial_ai_tutor_threads_v1';
const SESSION_KEYS_STORAGE_KEY = 'trivial_ai_tutor_session_keys_v1';

export const THREAD_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const MAX_STORED_THREADS = 25;
export const MAX_MESSAGES_PER_THREAD = 30;
export const MAX_STORED_MESSAGE_CHARS = 16_000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 45_000;
export const DEFAULT_STREAM_IDLE_TIMEOUT_MS = 30_000;

export interface ProviderModelPreset {
  id: string;
  tier: 'fast' | 'reasoning';
  label: string;
}

export const PROVIDER_DEFAULTS: Record<
  AiProvider,
  {
    label: string;
    defaultModel: string;
    placeholderKey: string;
    defaultBaseUrl?: string;
    presets: ProviderModelPreset[];
  }
> = {
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-3.5-flash',
    placeholderKey: 'AIza...',
    presets: [
      { id: 'gemini-3.5-flash', tier: 'fast', label: 'Gemini 3.5 Flash' },
      { id: 'gemini-2.5-flash', tier: 'fast', label: 'Gemini 2.5 Flash' },
      { id: 'gemini-3.1-pro-preview', tier: 'reasoning', label: 'Gemini 3.1 Pro' },
      { id: 'gemini-2.5-pro', tier: 'reasoning', label: 'Gemini 2.5 Pro' }
    ]
  },
  openai: {
    label: 'OpenAI',
    defaultModel: 'gpt-5-mini',
    placeholderKey: 'sk-...',
    presets: [
      { id: 'gpt-5-mini', tier: 'fast', label: 'GPT-5 mini' },
      { id: 'gpt-4.1-mini', tier: 'fast', label: 'GPT-4.1 mini' },
      { id: 'o4-mini', tier: 'reasoning', label: 'o4-mini' },
      { id: 'gpt-5', tier: 'reasoning', label: 'GPT-5' },
      { id: 'gpt-4.1', tier: 'reasoning', label: 'GPT-4.1' }
    ]
  },
  anthropic: {
    label: 'Anthropic Claude',
    defaultModel: 'claude-haiku-5-5',
    placeholderKey: 'sk-ant-...',
    presets: [
      { id: 'claude-haiku-5-5', tier: 'fast', label: 'Claude Haiku 5.5' },
      { id: 'claude-sonnet-5-5', tier: 'reasoning', label: 'Claude Sonnet 5.5' },
      { id: 'claude-opus-5-5', tier: 'reasoning', label: 'Claude Opus 5.5' },
      { id: 'claude-sonnet-4-5', tier: 'reasoning', label: 'Claude Sonnet 4.5' }
    ]
  },
  custom: {
    label: 'Custom (OpenAI-compatible)',
    defaultModel: 'qwen2.5-math',
    placeholderKey: 'Optional API key',
    defaultBaseUrl: 'http://localhost:11434/v1/chat/completions',
    presets: [
      { id: 'qwen2.5-math', tier: 'reasoning', label: 'qwen2.5-math' },
      { id: 'deepseek-r1', tier: 'reasoning', label: 'deepseek-r1' },
      { id: 'llama3.2', tier: 'fast', label: 'llama3.2' }
    ]
  }
};

const LOCAL_HTTP_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Validates a custom OpenAI-compatible endpoint URL.
 * Requires `https://` for remote hosts (`http://` is restricted to local loopback)
 * and forbids embedded credentials.
 */
export function validateCustomBaseUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'Custom endpoint URL is required.';
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return 'Endpoint URL must not contain embedded credentials.';
    }
    if (parsed.protocol === 'https:') {
      return null;
    }
    if (parsed.protocol === 'http:' && LOCAL_HTTP_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    if (parsed.protocol === 'http:') {
      return 'Plaintext http:// is only allowed for localhost / 127.0.0.1. Use https:// for remote endpoints.';
    }
    return 'Endpoint URL must use https:// (or http:// for localhost).';
  } catch {
    return 'Endpoint URL is not a valid URL.';
  }
}

function sanitizeApiKeysMap(
  raw: unknown,
  activeProvider: AiProvider,
  fallbackKey: string
): Partial<Record<AiProvider, string>> {
  const out: Partial<Record<AiProvider, string>> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    for (const p of ['gemini', 'openai', 'anthropic', 'custom'] as const) {
      if (typeof rec[p] === 'string') {
        out[p] = rec[p];
      }
    }
  }
  if (out[activeProvider] === undefined && fallbackKey) {
    out[activeProvider] = fallbackKey;
  }
  return out;
}

/** Switches provider cleanly while isolating per-provider API keys (prevents leaking cloud keys to `custom`). */
export function switchAiProvider(config: AiTutorConfig, nextProvider: AiProvider): AiTutorConfig {
  const apiKeys: Partial<Record<AiProvider, string>> = {
    ...(config.apiKeys || {}),
    [config.provider]: config.apiKey
  };
  return {
    ...config,
    provider: nextProvider,
    apiKey: apiKeys[nextProvider] ?? '',
    apiKeys,
    model: PROVIDER_DEFAULTS[nextProvider].defaultModel,
    customBaseUrl:
      nextProvider === 'custom'
        ? config.customBaseUrl || PROVIDER_DEFAULTS.custom.defaultBaseUrl
        : config.customBaseUrl
  };
}

export function clearAllAiKeys(config: AiTutorConfig): AiTutorConfig {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(SESSION_KEYS_STORAGE_KEY);
    }
  } catch (_e) {}
  return {
    ...config,
    apiKey: '',
    apiKeys: {}
  };
}

export function hasAnySavedAiKey(config: AiTutorConfig): boolean {
  if (config.apiKey.trim()) return true;
  const map = config.apiKeys || {};
  return Object.values(map).some((v) => typeof v === 'string' && v.trim().length > 0);
}

function loadSessionApiKeys(): Partial<Record<AiProvider, string>> {
  try {
    if (typeof sessionStorage === 'undefined') return {};
    const raw = sessionStorage.getItem(SESSION_KEYS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return sanitizeApiKeysMap(parsed, 'gemini', '');
  } catch (_e) {
    return {};
  }
}

export function loadAiTutorConfig(): AiTutorConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const provider: AiProvider =
        parsed.provider === 'gemini' ||
        parsed.provider === 'openai' ||
        parsed.provider === 'anthropic' ||
        parsed.provider === 'custom'
          ? parsed.provider
          : 'gemini';
      const sessionOnly = typeof parsed.sessionOnly === 'boolean' ? parsed.sessionOnly : false;
      const rawKey = sessionOnly ? '' : typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
      const apiKeys = sessionOnly
        ? loadSessionApiKeys()
        : sanitizeApiKeysMap(parsed.apiKeys, provider, rawKey);
      return {
        provider,
        apiKey: apiKeys[provider] ?? rawKey,
        apiKeys,
        model:
          typeof parsed.model === 'string' && parsed.model.trim()
            ? parsed.model.trim()
            : PROVIDER_DEFAULTS[provider].defaultModel,
        customBaseUrl:
          typeof parsed.customBaseUrl === 'string'
            ? parsed.customBaseUrl
            : PROVIDER_DEFAULTS.custom.defaultBaseUrl,
        socraticMode: parsed.socraticMode !== false,
        docked: Boolean(parsed.docked),
        sessionOnly
      };
    }
  } catch (_e) {}
  return {
    provider: 'gemini',
    apiKey: '',
    apiKeys: {},
    model: PROVIDER_DEFAULTS.gemini.defaultModel,
    customBaseUrl: PROVIDER_DEFAULTS.custom.defaultBaseUrl,
    socraticMode: true,
    docked: false,
    sessionOnly: true
  };
}

export function saveAiTutorConfig(config: AiTutorConfig): boolean {
  const mergedKeys: Partial<Record<AiProvider, string>> = {
    ...(config.apiKeys || {}),
    [config.provider]: config.apiKey
  };
  try {
    if (config.sessionOnly) {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(SESSION_KEYS_STORAGE_KEY, JSON.stringify(mergedKeys));
      }
      const persistedWithoutKeys: AiTutorConfig = {
        ...config,
        apiKey: '',
        apiKeys: {},
        sessionOnly: true
      };
      localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(persistedWithoutKeys));
    } else {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(SESSION_KEYS_STORAGE_KEY);
      }
      const normalized: AiTutorConfig = {
        ...config,
        apiKeys: mergedKeys,
        sessionOnly: false
      };
      localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    }
    return true;
  } catch (_e) {
    return false;
  }
}

export function isAiConfigured(config: AiTutorConfig): boolean {
  if (config.provider === 'custom') {
    return Boolean(
      config.customBaseUrl &&
        validateCustomBaseUrl(config.customBaseUrl) === null &&
        config.model.trim()
    );
  }
  return Boolean(config.apiKey.trim() && config.model.trim());
}

/**
 * Traverses the course recipe DAG upstream from the active exercise, card, or boss
 * to identify prerequisite concepts and classify them as locked, weak, or known.
 */
export function computePrerequisiteDiagnostics(params: {
  course: CourseData;
  locale: Locale;
  unlockedSet: Set<string>;
  cardRecall?: Record<string, CardRecallRecord>;
  exerciseMastery?: Record<string, ExerciseMasteryRecord>;
  activeExercise?: PracticeExercise | null;
  activeCard?: MathCard | null;
  activeBoss?: ProofBoss | null;
  maxResults?: number;
}): AiPrerequisiteDiagnostic[] {
  const {
    course,
    locale,
    unlockedSet,
    cardRecall = {},
    exerciseMastery = {},
    activeExercise,
    activeCard,
    activeBoss,
    maxResults = 10
  } = params;

  const index = getCourseIndex(course);
  const seeds: string[] = [];
  const excludeSelf = new Set<string>();

  if (activeExercise) {
    for (const cid of activeExercise.relatedCardIds) {
      if (index.cardById[cid]) seeds.push(cid);
    }
  } else if (activeCard) {
    excludeSelf.add(activeCard.id);
    for (const inc of index.incomingByCardId.get(activeCard.id) || []) {
      if (index.cardById[inc]) seeds.push(inc);
    }
  } else if (activeBoss) {
    for (const cid of activeBoss.requiredTheoremIds) {
      if (index.cardById[cid]) seeds.push(cid);
    }
  }

  if (seeds.length === 0) return [];

  // BFS upstream up to depth 3
  const visited = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [];
  for (const s of seeds) {
    if (!visited.has(s) && !excludeSelf.has(s)) {
      visited.add(s);
      queue.push({ id: s, depth: 0 });
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= 3) continue;
    for (const prev of index.incomingByCardId.get(cur.id) || []) {
      if (!visited.has(prev) && !excludeSelf.has(prev) && index.cardById[prev]) {
        visited.add(prev);
        queue.push({ id: prev, depth: cur.depth + 1 });
      }
    }
  }

  // Precompute weak cards from exercise mastery (clearing once recovered to mastered or 2+ streak)
  const weakCardFromExercises = new Set<string>();
  for (const ex of course.exercises) {
    const rec = exerciseMastery[ex.id];
    if (
      rec &&
      (rec.level === 'attempted' ||
        rec.confidence === 'again' ||
        (rec.attempts > 0 &&
          rec.level !== 'mastered' &&
          rec.streak < 2 &&
          rec.correctCount / rec.attempts < 0.5))
    ) {
      for (const cid of ex.relatedCardIds) {
        weakCardFromExercises.add(cid);
      }
    }
  }

  const diagnostics: AiPrerequisiteDiagnostic[] = [];
  for (const cardId of visited) {
    const card = index.cardById[cardId];
    if (!card || card.category === 'auxiliary') continue;
    let status: 'locked' | 'weak' | 'known' = 'known';
    if (!unlockedSet.has(cardId)) {
      status = 'locked';
    } else if (cardRecall[cardId]?.lastRating === 'again' || weakCardFromExercises.has(cardId)) {
      status = 'weak';
    }
    diagnostics.push({
      cardId,
      title: getCardText(card, locale).title,
      chapterRef: card.chapterRef,
      status
    });
  }

  const priority: Record<AiPrerequisiteDiagnostic['status'], number> = {
    locked: 0,
    weak: 1,
    known: 2
  };
  diagnostics.sort((a, b) => priority[a.status] - priority[b.status]);
  return diagnostics.slice(0, maxResults);
}

export function buildTutorSystemPrompt(ctx: AiTutorContext, socraticMode: boolean): string {
  const langName =
    ctx.locale === 'de'
      ? 'German (Swiss German orthography: use ss instead of ß)'
      : ctx.locale === 'fr'
      ? 'French'
      : ctx.locale === 'it'
      ? 'Italian'
      : 'English';
  const courseTitle = getLocalizedText(ctx.course.title, ctx.locale);
  const notationHint =
    ctx.course.notationHint ||
    'Use standard university mathematics notation matching the course definitions and theorems.';

  const socraticBlock = socraticMode
    ? [
        'SOCRATIC TUTORING PROTOCOL (ACTIVE):',
        '1. DIAGNOSE BEFORE HINTING: When the student submits an attempt or makes a mistake, briefly affirm what is valid (1 clause), then pinpoint the exact mathematical gap (e.g., quantifier order, missing hypothesis, edge case, or circular step).',
        '2. PREREQUISITE GAP DETECTION: Check the prerequisite diagnostic list below. If the mistake stems from a [LOCKED] or [WEAK] earlier concept, explicitly name that earlier definition/theorem (with chapter reference) and offer a 1-question refresher check on it before returning to the main problem.',
        '3. ONE MICRO-STEP AT A TIME: Never spoil the full proof or dump multiple steps at once unless the student explicitly asks for the complete solution. End each turn with ONE concrete, answerable guiding question or tiny next step.',
        '4. GRADUATED ESCALATION: Start with a conceptual nudge (Tier 1); if asked for a stronger hint, name the exact theorem/setup (Tier 2); only reveal a full worked step if explicitly requested (Tier 3).',
        '5. NO SPOILERS FROM FUTURE CHAPTERS: Stay strictly within the student\'s unlocked toolkit below unless the student explicitly asks for an advanced perspective.',
        '6. MATHEMATICAL HONESTY: Be encouraging, but never validate an invalid step—state clearly why it fails (a 1-line counterexample is ideal). Keep turns concise (3-6 sentences + focused LaTeX).'
      ].join('\n')
    : [
        'DIRECT MODE (ACTIVE):',
        'Give clear, rigorous, step-by-step mathematical explanations and worked proofs.',
        'Still flag any [LOCKED] or [WEAK] prerequisite concepts if relevant to the student\'s question, and respect the student\'s unlocked toolkit when possible.'
      ].join('\n');

  const parts: string[] = [
    `You are the Trivial AI Mathematics Tutor helping a university student studying "${courseTitle}".`,
    `Respond in ${langName}. Format all mathematical expressions using KaTeX-compatible LaTeX ($...$ inline, $$...$$ display).`,
    notationHint,
    socraticBlock,
    `Student course mastery: ${ctx.masteryPct}%.${
      ctx.weakChapterLabels.length > 0
        ? ` Chapters needing practice: ${ctx.weakChapterLabels.join(', ')}.`
        : ''
    }`
  ];

  if (ctx.unlockedCardIds && ctx.unlockedCardIds.length > 0) {
    const index = getCourseIndex(ctx.course);
    const unlockedCards = ctx.unlockedCardIds
      .filter((id) => Object.prototype.hasOwnProperty.call(index.cardById, id))
      .map((id) => index.cardById[id])
      .filter((c): c is MathCard => Boolean(c && c.category !== 'auxiliary'));
    const maxListed = 45;
    // Prefer the most recently unlocked / higher-chapter concepts when the toolkit exceeds 45 cards
    const listedCards =
      unlockedCards.length > maxListed ? unlockedCards.slice(-maxListed) : unlockedCards;
    const unlockedTitles = listedCards.map(
      (c) => `${getCardText(c, ctx.locale).title} (${c.chapterRef})`
    );
    if (unlockedTitles.length > 0) {
      const omitted = unlockedCards.length - listedCards.length;
      const suffix = omitted > 0 ? ` (+${omitted} earlier unlocked concepts)` : '';
      parts.push(
        `Student's unlocked toolkit (${unlockedCards.length} concepts${suffix}): ${unlockedTitles.join('; ')}`
      );
    }
  }

  if (ctx.prerequisites && ctx.prerequisites.length > 0) {
    const diagLines = ctx.prerequisites.map(
      (p) => `- [${p.status.toUpperCase()}] ${p.title} (${p.chapterRef})`
    );
    parts.push(
      `\nPREREQUISITE CONCEPTS FOR CURRENT TOPIC (from curriculum DAG):\n${diagLines.join('\n')}`
    );
  }

  if (ctx.recentMistakeTitles && ctx.recentMistakeTitles.length > 0) {
    parts.push(`Recent exercises where student struggled: ${ctx.recentMistakeTitles.join('; ')}`);
  }

  if (ctx.workspaceSnapshot) {
    parts.push(`Live workspace state: ${ctx.workspaceSnapshot}`);
  }

  if (ctx.activeExercise) {
    const ex = ctx.activeExercise;
    parts.push(
      `\nCURRENTLY ACTIVE EXERCISE (${ex.id}, ${ex.difficulty}, ${ex.kind}):`,
      `Title: ${getLocalizedText(ex.title, ctx.locale)}`,
      `Prompt: ${getLocalizedText(ex.prompt, ctx.locale)}`,
      `Official Reference Solution (use internally to verify student work; do not copy verbatim in Socratic mode): ${getLocalizedText(ex.solution, ctx.locale)}`
    );
    if (ex.verification) {
      parts.push(`Lean 4 Verified Theorem: ${ex.verification.theoremName}`);
    }
  } else if (ctx.activeCard) {
    const ct = getCardText(ctx.activeCard, ctx.locale);
    parts.push(
      `\nCURRENTLY INSPECTED CARD (${ctx.activeCard.chapterRef}):`,
      `Title: ${ct.title}`,
      `Summary: ${ct.shortDesc}`,
      `Intuition: ${ct.intuition}`,
      ctx.activeCard.formulaLatex ? `Formula: $$${ctx.activeCard.formulaLatex}$$` : ''
    );
  } else if (ctx.activeBoss) {
    parts.push(
      `\nCURRENTLY ACTIVE PROOF BOSS (Tier ${ctx.activeBoss.tier}):`,
      `Title: ${getLocalizedText(ctx.activeBoss.title, ctx.locale)}`,
      `Problem: ${getLocalizedText(ctx.activeBoss.problemStatement, ctx.locale)}`
    );
  }

  return parts.filter(Boolean).join('\n');
}

export interface AiChatInputMessage {
  role: 'user' | 'assistant';
  content: string;
  imageDataUrl?: string;
}

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);

export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME.has(mimeType)) return null;
  return { mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType, base64: match[2] };
}

export interface NormalizedAiTurn {
  role: 'user' | 'assistant';
  content: string;
  imageDataUrls: string[];
}

/** Normalizes message history to start with a user turn and merge ALL consecutive same-role turns (including images). */
export function normalizeStrictTurnOrder(messages: AiChatInputMessage[]): NormalizedAiTurn[] {
  const out: NormalizedAiTurn[] = [];
  for (const msg of messages) {
    if (out.length === 0 && msg.role !== 'user') continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = [prev.content, msg.content].filter((s) => s.trim().length > 0).join('\n\n').trim();
      if (msg.imageDataUrl) {
        prev.imageDataUrls.push(msg.imageDataUrl);
      }
    } else {
      out.push({
        role: msg.role,
        content: msg.content,
        imageDataUrls: msg.imageDataUrl ? [msg.imageDataUrl] : []
      });
    }
  }
  return out;
}

function describeHttpStatus(status: number): string {
  if (status === 401 || status === 403) {
    return `Authentication failed (HTTP ${status}). Please check your API key and permissions.`;
  }
  if (status === 404) {
    return `Endpoint or model not found (HTTP 404). Please verify the model ID and URL.`;
  }
  if (status === 413) {
    return `Request payload too large (HTTP 413). Try removing or shrinking attached images.`;
  }
  if (status === 429) {
    return `Rate limit or quota exceeded (HTTP 429). Please wait a moment and retry.`;
  }
  if (status >= 500) {
    return `AI provider server error (HTTP ${status}). Please retry shortly.`;
  }
  return `API error (HTTP ${status})`;
}

function extractApiErrorMessage(data: unknown, fallbackStatus?: number): string {
  const root = Array.isArray(data) ? data[0] : data;
  if (root && typeof root === 'object') {
    const rec = root as Record<string, unknown>;
    if (typeof rec.error === 'string' && rec.error.trim()) return rec.error.trim();
    if (rec.error && typeof rec.error === 'object') {
      const errObj = rec.error as Record<string, unknown>;
      if (typeof errObj.message === 'string' && errObj.message.trim()) return errObj.message.trim();
    }
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message.trim();
  }
  return fallbackStatus !== undefined ? describeHttpStatus(fallbackStatus) : 'API stream error';
}

function assertBrowserOnline(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are currently offline. Reconnect to the internet to use the AI Tutor.');
  }
}

function mapNetworkError(err: unknown, timedOut: boolean, timeoutMs: number): Error {
  if (timedOut) {
    return new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`);
  }
  if (err instanceof Error) {
    if (err.name === 'AbortError') return err;
    if (
      err instanceof TypeError &&
      /failed to fetch|load failed|networkerror|fetch failed/i.test(err.message)
    ) {
      return new Error(
        'Network or CORS error reaching the AI endpoint. Check your internet connection, URL, and CORS settings.'
      );
    }
    return err;
  }
  return new Error(String(err));
}

function createLinkedTimeoutController(externalSignal?: AbortSignal, timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const startTimer = (ms: number) => {
    if (timer !== null) clearTimeout(timer);
    if (ms > 0 && Number.isFinite(ms)) {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, ms);
    }
  };

  startTimer(timeoutMs);

  return {
    signal: controller.signal,
    resetTimer: (ms: number) => startTimer(ms),
    isTimedOut: () => timedOut,
    cleanup: () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  };
}

/** Extracts incremental text delta from a single SSE JSON payload for any supported provider. */
export function extractSseDelta(provider: AiProvider, payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const data = payload as Record<string, unknown>;
  if (provider === 'gemini') {
    const candidates = Array.isArray(data.candidates)
      ? (data.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }>)
      : undefined;
    const parts = candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return '';
    return parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
  }
  if (provider === 'anthropic') {
    if (data.type === 'content_block_delta') {
      const delta = data.delta as { text?: string } | undefined;
      return typeof delta?.text === 'string' ? delta.text : '';
    }
    return '';
  }
  // OpenAI / Custom OpenAI-compatible
  const choices = Array.isArray(data.choices)
    ? (data.choices as Array<{ delta?: { content?: string }; message?: { content?: string } }>)
    : undefined;
  const deltaText = choices?.[0]?.delta?.content;
  if (typeof deltaText === 'string') return deltaText;
  const msgText = choices?.[0]?.message?.content;
  return typeof msgText === 'string' ? msgText : '';
}

function buildProviderRequest(
  config: AiTutorConfig,
  systemPrompt: string,
  messages: AiChatInputMessage[],
  stream: boolean
): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const model = config.model.trim();
  const apiKey = config.apiKey.trim();

  if (config.provider === 'gemini') {
    const normalizedMsgs = normalizeStrictTurnOrder(messages);
    const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:${action}`;
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: normalizedMsgs.map((m) => {
        const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
        if (m.content.trim()) {
          parts.push({ text: m.content });
        }
        for (const imgUrl of m.imageDataUrls) {
          const parsed = parseDataUrl(imgUrl);
          if (parsed) {
            parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
          }
        }
        if (parts.length === 0) parts.push({ text: ' ' });
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts
        };
      }),
      generationConfig: { temperature: 0.35 }
    };
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body
    };
  }

  if (config.provider === 'anthropic') {
    const normalizedMsgs = normalizeStrictTurnOrder(messages);
    const body: Record<string, unknown> = {
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: normalizedMsgs.map((m) => {
        if (m.imageDataUrls.length > 0) {
          const blocks: Array<Record<string, unknown>> = [];
          for (const imgUrl of m.imageDataUrls) {
            const parsed = parseDataUrl(imgUrl);
            if (parsed) {
              blocks.push({
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: parsed.mimeType,
                  data: parsed.base64
                }
              });
            }
          }
          if (blocks.length > 0) {
            if (m.content.trim()) {
              blocks.push({ type: 'text', text: m.content });
            }
            return { role: m.role, content: blocks };
          }
        }
        return { role: m.role, content: m.content || ' ' };
      })
    };
    if (stream) body.stream = true;
    return {
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body
    };
  }

  const endpoint =
    config.provider === 'custom'
      ? (config.customBaseUrl || PROVIDER_DEFAULTS.custom.defaultBaseUrl!).trim()
      : 'https://api.openai.com/v1/chat/completions';

  if (config.provider === 'custom') {
    const urlError = validateCustomBaseUrl(endpoint);
    if (urlError) throw new Error(urlError);
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const isOpenAiReasoningModel = config.provider === 'openai' && (/^o\d/i.test(model) || /^gpt-5/i.test(model));
  const body: Record<string, unknown> = {
    model,
    ...(isOpenAiReasoningModel ? {} : { temperature: 0.35 }),
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages.map((m) => {
        if (m.imageDataUrl) {
          const parsed = parseDataUrl(m.imageDataUrl);
          if (parsed) {
            const safeUrl = `data:${parsed.mimeType};base64,${parsed.base64}`;
            return {
              role: m.role,
              content: [
                { type: 'text', text: m.content },
                { type: 'image_url', image_url: { url: safeUrl } }
              ]
            };
          }
        }
        return { role: m.role, content: m.content };
      })
    ]
  };
  if (stream) body.stream = true;
  return { url: endpoint, headers, body };
}

function extractNonStreamingText(provider: AiProvider, data: Record<string, unknown>): string {
  if (provider === 'gemini') {
    const candidates = Array.isArray(data.candidates)
      ? (data.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }>)
      : undefined;
    const parts = candidates?.[0]?.content?.parts;
    return Array.isArray(parts)
      ? parts
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('')
          .trim()
      : '';
  }
  if (provider === 'anthropic') {
    const content = data.content as Array<{ text?: string }> | undefined;
    return Array.isArray(content)
      ? content
          .map((c) => (typeof c?.text === 'string' ? c.text : ''))
          .join('')
          .trim()
      : '';
  }
  const choices = Array.isArray(data.choices)
    ? (data.choices as Array<{ message?: { content?: string } }>)
    : undefined;
  return typeof choices?.[0]?.message?.content === 'string'
    ? choices[0].message.content.trim()
    : '';
}

function extractSafetyOrBlockReason(provider: AiProvider, payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const data = payload as Record<string, unknown>;
  if (provider === 'gemini') {
    const feedback = data.promptFeedback as { blockReason?: string } | undefined;
    if (feedback?.blockReason && feedback.blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
      return `Gemini blocked the response (${feedback.blockReason}).`;
    }
    const candidates = Array.isArray(data.candidates)
      ? (data.candidates as Array<{ finishReason?: string }>)
      : undefined;
    const reason = candidates?.[0]?.finishReason;
    if (reason && (reason === 'SAFETY' || reason === 'RECITATION' || reason === 'PROHIBITED_CONTENT')) {
      return `Gemini stopped the response (${reason}).`;
    }
  }
  return null;
}

export async function sendAiChat(
  config: AiTutorConfig,
  systemPrompt: string,
  messages: AiChatInputMessage[],
  signal?: AbortSignal,
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<string> {
  if (!isAiConfigured(config)) {
    throw new Error('AI Tutor is not configured. Please enter your API key in AI Tutor settings.');
  }
  assertBrowserOnline();
  const { url, headers, body } = buildProviderRequest(config, systemPrompt, messages, false);
  const linked = createLinkedTimeoutController(signal, timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: linked.signal
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(extractApiErrorMessage(data, res.status));
    }
    if (contentType && !contentType.includes('json')) {
      throw new Error(`Unexpected response type (${contentType.split(';')[0]}). Please verify the endpoint URL.`);
    }
    const text = extractNonStreamingText(config.provider, (data || {}) as Record<string, unknown>);
    if (!text) {
      const blocked = extractSafetyOrBlockReason(config.provider, data);
      throw new Error(blocked || 'The API returned an empty response.');
    }
    return text;
  } catch (err) {
    throw mapNetworkError(err, linked.isTimedOut(), timeoutMs);
  } finally {
    linked.cleanup();
  }
}

export async function streamAiChat(
  config: AiTutorConfig,
  systemPrompt: string,
  messages: AiChatInputMessage[],
  options: {
    onDelta: (chunk: string, accumulated: string) => void;
    signal?: AbortSignal;
    timeoutMs?: number;
    idleTimeoutMs?: number;
  }
): Promise<string> {
  if (!isAiConfigured(config)) {
    throw new Error('AI Tutor is not configured. Please enter your API key in AI Tutor settings.');
  }
  assertBrowserOnline();

  const requestTimeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_STREAM_IDLE_TIMEOUT_MS;
  const { url, headers, body } = buildProviderRequest(config, systemPrompt, messages, true);
  const linked = createLinkedTimeoutController(options.signal, requestTimeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: linked.signal
    });
  } catch (err) {
    linked.cleanup();
    throw mapNetworkError(err, linked.isTimedOut(), requestTimeoutMs);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    linked.cleanup();
    throw new Error(extractApiErrorMessage(data, res.status));
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    linked.cleanup();
    throw new Error(
      'Received an HTML page instead of an API stream. Check your endpoint URL or network login.'
    );
  }

  if (!res.body || contentType.includes('application/json')) {
    // Graceful fallback for custom servers that ignore stream: true
    try {
      const data = await res.json().catch(() => ({}));
      const text = extractNonStreamingText(config.provider, (data || {}) as Record<string, unknown>);
      if (!text) {
        const blocked = extractSafetyOrBlockReason(config.provider, data);
        throw new Error(blocked || 'The API returned an empty response.');
      }
      options.onDelta(text, text);
      return text;
    } catch (err) {
      throw mapNetworkError(err, linked.isTimedOut(), requestTimeoutMs);
    } finally {
      linked.cleanup();
    }
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';
  let lastBlockReason: string | null = null;
  let completedNormally = false;

  const processSseLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':')) return;
    if (!trimmed.startsWith('data:')) return;
    const rawPayload = trimmed.slice(5).trim();
    if (!rawPayload || rawPayload === '[DONE]') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawPayload);
    } catch (_e) {
      // Ignore partial or keepalive non-JSON SSE lines
      return;
    }
    if (parsed && typeof parsed === 'object') {
      const rec = parsed as Record<string, unknown>;
      if (rec.type === 'error' || rec.error) {
        throw new Error(extractApiErrorMessage(rec));
      }
      const blocked = extractSafetyOrBlockReason(config.provider, rec);
      if (blocked) lastBlockReason = blocked;
    }
    const delta = extractSseDelta(config.provider, parsed);
    if (delta) {
      accumulated += delta;
      options.onDelta(delta, accumulated);
    }
  };

  try {
    linked.resetTimer(idleTimeoutMs);
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      linked.resetTimer(idleTimeoutMs);
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        processSseLine(line);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        processSseLine(line);
      }
    }
    completedNormally = true;
  } catch (err) {
    throw mapNetworkError(err, linked.isTimedOut(), idleTimeoutMs);
  } finally {
    linked.cleanup();
    if (!completedNormally) {
      reader.cancel().catch(() => {});
    }
    reader.releaseLock();
  }

  const finalText = accumulated.trim();
  if (!finalText) {
    throw new Error(lastBlockReason || 'The API returned an empty response.');
  }
  return finalText;
}

function escapePromptQuotes(text: string): string {
  return text.replace(/"""/g, '\\"\\"\\"');
}

function extractTrailingTag(reply: string, regex: RegExp): string | undefined {
  const nonEmptyLines = reply
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const lastLine = nonEmptyLines[nonEmptyLines.length - 1] || '';
  const lastLineMatch = lastLine.match(new RegExp(regex.source, 'i'));
  if (lastLineMatch?.[1]) return lastLineMatch[1];
  const allMatches = Array.from(reply.matchAll(new RegExp(regex.source, 'gi')));
  return allMatches[allMatches.length - 1]?.[1];
}

export async function evaluateProofWithAi(
  config: AiTutorConfig,
  ctx: AiTutorContext,
  exercise: PracticeExercise,
  studentProof: string,
  imageDataUrl?: string,
  signal?: AbortSignal
): Promise<{ feedback: string; suggestedRating: 'again' | 'good' | 'easy' }> {
  const systemPrompt = buildTutorSystemPrompt({ ...ctx, activeExercise: exercise }, false);
  const trimmed = studentProof.trim();
  const submissionLines: string[] = [];
  if (imageDataUrl) {
    submissionLines.push(
      'The student attached a handwritten/drawn proof image. Read every mathematical step carefully from the image.'
    );
  }
  if (trimmed) {
    submissionLines.push(`Student's typed notes / proof sketch:\n"""\n${escapePromptQuotes(trimmed)}\n"""`);
  }
  const userPrompt = [
    `Evaluate the student's proof attempt for the exercise "${getLocalizedText(exercise.title, ctx.locale)}".`,
    ...submissionLines,
    `Instructions:`,
    `1. State clearly whether the core argument is valid, partially valid, or contains a logical gap.`,
    `2. Point out any missing hypotheses, edge cases, unjustified steps, or shaky prerequisite concepts from the course DAG concisely (using LaTeX).`,
    `3. On the very last line, write exactly one tag: [RATING: EASY] (complete & rigorous), [RATING: GOOD] (mostly right with minor gaps), or [RATING: AGAIN] (major gap or incorrect).`
  ].join('\n');

  const reply = await sendAiChat(
    config,
    systemPrompt,
    [{ role: 'user', content: userPrompt, imageDataUrl }],
    signal
  );
  const lastRating = extractTrailingTag(reply, /\[RATING:\s*(EASY|GOOD|AGAIN)\]/i)?.toLowerCase();
  const suggestedRating: 'again' | 'good' | 'easy' =
    lastRating === 'easy' || lastRating === 'good' || lastRating === 'again'
      ? lastRating
      : 'again';
  const cleaned = reply.replace(/\[RATING:\s*(EASY|GOOD|AGAIN)\]/gi, '').trim();
  return { feedback: cleaned, suggestedRating };
}

export async function evaluateGuidedStepWithAi(
  config: AiTutorConfig,
  ctx: AiTutorContext,
  exercise: PracticeExercise,
  stepPrompt: string,
  canonicalStep: string,
  studentAttempt: string,
  imageDataUrl?: string,
  signal?: AbortSignal
): Promise<{ passed: boolean; feedback: string }> {
  const systemPrompt = buildTutorSystemPrompt({ ...ctx, activeExercise: exercise }, false);
  const lines: string[] = [
    `Evaluate a single step of the guided proof "${getLocalizedText(exercise.title, ctx.locale)}".`,
    `Step prompt: ${stepPrompt}`,
    `Expected canonical step: ${canonicalStep}`
  ];
  if (imageDataUrl) {
    lines.push('The student attached a handwritten/drawn image for this step.');
  }
  if (studentAttempt.trim()) {
    lines.push(`Student's typed step:\n"""\n${escapePromptQuotes(studentAttempt.trim())}\n"""`);
  }
  lines.push(
    'Give concise, encouraging feedback (2-4 sentences, using LaTeX) pointing out whether the unfolding/adaptation is mathematically sound, or which detail/prerequisite concept is missing.',
    'On the very last line write exactly [STEP: PASS] if mathematically valid (even if phrased differently) or [STEP: RETRY] if there is a real gap or error.'
  );

  const reply = await sendAiChat(
    config,
    systemPrompt,
    [{ role: 'user', content: lines.join('\n'), imageDataUrl }],
    signal
  );
  const lastStep = extractTrailingTag(reply, /\[STEP:\s*(PASS|RETRY)\]/i)?.toUpperCase();
  const passed = lastStep === 'PASS';
  const feedback = reply.replace(/\[STEP:\s*(PASS|RETRY)\]/gi, '').trim();
  return { passed, feedback };
}

export function createChatMessage(
  role: 'user' | 'assistant',
  content: string,
  imageDataUrl?: string
): AiChatMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    content,
    timestamp: Date.now(),
    ...(imageDataUrl ? { imageDataUrl, hadImage: true } : {})
  };
}

// ---------------------------------------------------------------------------
// Scoped Persistent Thread Storage (TTL + LRU + no base64 images persisted)
// ---------------------------------------------------------------------------

export function getTutorThreadKey(ctx: Pick<AiTutorContext, 'course' | 'activeExercise' | 'activeCard' | 'activeBoss'>): string {
  const cid = ctx.course.courseId;
  if (ctx.activeExercise) return `exercise:${cid}:${ctx.activeExercise.id}`;
  if (ctx.activeCard) return `card:${cid}:${ctx.activeCard.id}`;
  if (ctx.activeBoss) return `boss:${cid}:${ctx.activeBoss.id}`;
  return `general:${cid}`;
}

const FORBIDDEN_THREAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeMessagesForStorage(messages: unknown[]): AiChatMessage[] {
  const valid: AiChatMessage[] = [];
  for (const raw of messages) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const m = raw as Partial<AiChatMessage>;
    if (
      typeof m.id !== 'string' ||
      (m.role !== 'user' && m.role !== 'assistant') ||
      typeof m.content !== 'string'
    ) {
      continue;
    }
    valid.push({
      id: m.id,
      role: m.role,
      content: m.content.length > MAX_STORED_MESSAGE_CHARS ? m.content.slice(0, MAX_STORED_MESSAGE_CHARS) : m.content,
      timestamp: typeof m.timestamp === 'number' && Number.isFinite(m.timestamp) ? m.timestamp : Date.now(),
      ...(m.hadImage || m.imageDataUrl ? { hadImage: true } : {})
    });
  }
  return valid.slice(-MAX_MESSAGES_PER_THREAD);
}

function writeThreadsMap(map: Record<string, AiTutorThread>): void {
  const entries = Object.values(map).sort((a, b) => b.updatedAt - a.updatedAt);
  const trimmed = entries.slice(0, MAX_STORED_THREADS);
  const nextObj: Record<string, AiTutorThread> = Object.create(null);
  for (const t of trimmed) {
    if (!FORBIDDEN_THREAD_KEYS.has(t.key)) nextObj[t.key] = t;
  }

  try {
    localStorage.setItem(AI_THREADS_STORAGE_KEY, JSON.stringify(nextObj));
  } catch (_err) {
    // QuotaExceededError fallback: evict oldest half and retry once
    try {
      const half = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length / 2)));
      const reduced: Record<string, AiTutorThread> = Object.create(null);
      for (const t of half) {
        if (!FORBIDDEN_THREAD_KEYS.has(t.key)) reduced[t.key] = t;
      }
      localStorage.setItem(AI_THREADS_STORAGE_KEY, JSON.stringify(reduced));
    } catch (_e2) {}
  }
}

export function loadTutorThreads(now = Date.now()): Record<string, AiTutorThread> {
  try {
    const raw = localStorage.getItem(AI_THREADS_STORAGE_KEY);
    if (!raw) return Object.create(null);
    const parsed = JSON.parse(raw) as Record<string, AiTutorThread>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return Object.create(null);

    const valid: Record<string, AiTutorThread> = Object.create(null);
    let pruned = false;
    for (const [key, thread] of Object.entries(parsed)) {
      if (
        FORBIDDEN_THREAD_KEYS.has(key) ||
        !thread ||
        typeof thread !== 'object' ||
        Array.isArray(thread) ||
        !Array.isArray(thread.messages) ||
        typeof thread.updatedAt !== 'number' ||
        !Number.isFinite(thread.updatedAt)
      ) {
        pruned = true;
        continue;
      }
      const cleanMsgs = sanitizeMessagesForStorage(thread.messages);
      if (now - thread.updatedAt > THREAD_TTL_MS || cleanMsgs.length === 0) {
        pruned = true;
        continue;
      }
      valid[key] = {
        key,
        courseId: typeof thread.courseId === 'string' ? thread.courseId : '',
        messages: cleanMsgs,
        updatedAt: thread.updatedAt
      };
    }
    if (pruned) {
      writeThreadsMap(valid);
    }
    return valid;
  } catch (_e) {
    return Object.create(null);
  }
}

export function loadTutorThread(key: string, now = Date.now()): AiTutorThread | null {
  if (FORBIDDEN_THREAD_KEYS.has(key)) return null;
  const all = loadTutorThreads(now);
  return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : null;
}

export function saveTutorThread(
  key: string,
  courseId: string,
  messages: AiChatMessage[],
  now = Date.now()
): void {
  if (FORBIDDEN_THREAD_KEYS.has(key)) return;
  const all = loadTutorThreads(now);
  const clean = sanitizeMessagesForStorage(messages);
  if (clean.length === 0) {
    delete all[key];
  } else {
    all[key] = {
      key,
      courseId,
      messages: clean,
      updatedAt: now
    };
  }
  writeThreadsMap(all);
}

export function clearTutorThread(key: string): void {
  if (FORBIDDEN_THREAD_KEYS.has(key)) return;
  const all = loadTutorThreads();
  if (Object.prototype.hasOwnProperty.call(all, key)) {
    delete all[key];
    writeThreadsMap(all);
  }
}

export function clearCourseTutorThreads(courseId: string): void {
  const all = loadTutorThreads();
  let changed = false;
  for (const [key, thread] of Object.entries(all)) {
    if (thread.courseId === courseId || key.includes(`:${courseId}:`) || key.endsWith(`:${courseId}`)) {
      delete all[key];
      changed = true;
    }
  }
  if (changed) writeThreadsMap(all);
}

export function clearAllTutorThreads(): void {
  try {
    localStorage.removeItem(AI_THREADS_STORAGE_KEY);
  } catch (_e) {}
}

export function getSavedTutorThreadCount(): number {
  return Object.keys(loadTutorThreads()).length;
}
