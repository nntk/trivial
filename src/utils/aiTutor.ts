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

const STORAGE_KEY = 'trivial_ai_tutor_config_v1';
const THREADS_STORAGE_KEY = 'trivial_ai_tutor_threads_v1';

export const THREAD_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const MAX_STORED_THREADS = 25;
export const MAX_MESSAGES_PER_THREAD = 30;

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

/** Validates a custom OpenAI-compatible endpoint URL (must be http:// or https://). */
export function validateCustomBaseUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'Custom endpoint URL is required.';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'Endpoint URL must use https:// or http://.';
    }
    return null;
  } catch {
    return 'Endpoint URL is not a valid URL.';
  }
}

export function loadAiTutorConfig(): AiTutorConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const provider: AiProvider =
        parsed.provider === 'gemini' ||
        parsed.provider === 'openai' ||
        parsed.provider === 'anthropic' ||
        parsed.provider === 'custom'
          ? parsed.provider
          : 'gemini';
      return {
        provider,
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        model:
          typeof parsed.model === 'string' && parsed.model.trim()
            ? parsed.model.trim()
            : PROVIDER_DEFAULTS[provider].defaultModel,
        customBaseUrl:
          typeof parsed.customBaseUrl === 'string'
            ? parsed.customBaseUrl
            : PROVIDER_DEFAULTS.custom.defaultBaseUrl,
        socraticMode: parsed.socraticMode !== false,
        docked: Boolean(parsed.docked)
      };
    }
  } catch (_e) {}
  return {
    provider: 'gemini',
    apiKey: '',
    model: PROVIDER_DEFAULTS.gemini.defaultModel,
    customBaseUrl: PROVIDER_DEFAULTS.custom.defaultBaseUrl,
    socraticMode: true,
    docked: false
  };
}

export function saveAiTutorConfig(config: AiTutorConfig) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (_e) {}
}

export function isAiConfigured(config: AiTutorConfig): boolean {
  if (config.provider === 'custom') {
    return Boolean(config.customBaseUrl && config.customBaseUrl.trim() && config.model.trim());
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

  // Precompute weak cards from exercise mastery
  const weakCardFromExercises = new Set<string>();
  for (const ex of course.exercises) {
    const rec = exerciseMastery[ex.id];
    if (
      rec &&
      (rec.confidence === 'again' ||
        (rec.attempts > 0 && rec.correctCount / rec.attempts < 0.5))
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
    const unlockedTitles = ctx.unlockedCardIds
      .map((id) => index.cardById[id])
      .filter((c): c is MathCard => Boolean(c && c.category !== 'auxiliary'))
      .slice(0, 45)
      .map((c) => `${getCardText(c, ctx.locale).title} (${c.chapterRef})`);
    if (unlockedTitles.length > 0) {
      parts.push(
        `Student's unlocked toolkit (${ctx.unlockedCardIds.length} concepts): ${unlockedTitles.join('; ')}`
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

export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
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
    const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:${action}`;
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: messages.map((m) => {
        const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
          { text: m.content }
        ];
        if (m.imageDataUrl) {
          const parsed = parseDataUrl(m.imageDataUrl);
          if (parsed) {
            parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
          }
        }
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
    const body: Record<string, unknown> = {
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: messages.map((m) => {
        if (m.imageDataUrl) {
          const parsed = parseDataUrl(m.imageDataUrl);
          if (parsed) {
            return {
              role: m.role,
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: parsed.mimeType,
                    data: parsed.base64
                  }
                },
                { type: 'text', text: m.content }
              ]
            };
          }
        }
        return { role: m.role, content: m.content };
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
          return {
            role: m.role,
            content: [
              { type: 'text', text: m.content },
              { type: 'image_url', image_url: { url: m.imageDataUrl } }
            ]
          };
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

export async function sendAiChat(
  config: AiTutorConfig,
  systemPrompt: string,
  messages: AiChatInputMessage[],
  signal?: AbortSignal
): Promise<string> {
  if (!isAiConfigured(config)) {
    throw new Error('AI Tutor is not configured. Please enter your API key in AI Tutor settings.');
  }
  const { url, headers, body } = buildProviderRequest(config, systemPrompt, messages, false);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = data.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `API error (${res.status})`);
  }
  const text = extractNonStreamingText(config.provider, data);
  if (!text) throw new Error('The API returned an empty response.');
  return text;
}

export async function streamAiChat(
  config: AiTutorConfig,
  systemPrompt: string,
  messages: AiChatInputMessage[],
  options: {
    onDelta: (chunk: string, accumulated: string) => void;
    signal?: AbortSignal;
  }
): Promise<string> {
  if (!isAiConfigured(config)) {
    throw new Error('AI Tutor is not configured. Please enter your API key in AI Tutor settings.');
  }

  const { url, headers, body } = buildProviderRequest(config, systemPrompt, messages, true);
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: options.signal
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const errObj = data.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `API error (${res.status})`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.body || contentType.includes('application/json')) {
    // Graceful fallback for custom servers that ignore stream: true
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const text = extractNonStreamingText(config.provider, data);
    if (!text) throw new Error('The API returned an empty response.');
    options.onDelta(text, text);
    return text;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';

  const processSseLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':')) return;
    if (!trimmed.startsWith('data:')) return;
    const rawPayload = trimmed.slice(5).trim();
    if (!rawPayload || rawPayload === '[DONE]') return;
    try {
      const parsed = JSON.parse(rawPayload);
      const delta = extractSseDelta(config.provider, parsed);
      if (delta) {
        accumulated += delta;
        options.onDelta(delta, accumulated);
      }
    } catch (_e) {
      // Ignore partial or keepalive non-JSON SSE lines
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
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
  } finally {
    reader.releaseLock();
  }

  const finalText = accumulated.trim();
  if (!finalText) throw new Error('The API returned an empty response.');
  return finalText;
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
    submissionLines.push(`Student's typed notes / proof sketch:\n"""\n${trimmed}\n"""`);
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
  // Always take the LAST rating tag so earlier explanatory mentions cannot spoof the grade.
  const ratingMatches = Array.from(reply.matchAll(/\[RATING:\s*(EASY|GOOD|AGAIN)\]/gi));
  const lastRating = ratingMatches[ratingMatches.length - 1]?.[1]?.toLowerCase();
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
    lines.push(`Student's typed step:\n"""\n${studentAttempt.trim()}\n"""`);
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
  const stepMatches = Array.from(reply.matchAll(/\[STEP:\s*(PASS|RETRY)\]/gi));
  const lastStep = stepMatches[stepMatches.length - 1]?.[1]?.toUpperCase();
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

function sanitizeMessagesForStorage(messages: AiChatMessage[]): AiChatMessage[] {
  return messages.slice(-MAX_MESSAGES_PER_THREAD).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    timestamp: m.timestamp,
    ...(m.hadImage || m.imageDataUrl ? { hadImage: true } : {})
  }));
}

function writeThreadsMap(map: Record<string, AiTutorThread>): void {
  const entries = Object.values(map).sort((a, b) => b.updatedAt - a.updatedAt);
  const trimmed = entries.slice(0, MAX_STORED_THREADS);
  const nextObj: Record<string, AiTutorThread> = {};
  for (const t of trimmed) nextObj[t.key] = t;

  try {
    localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(nextObj));
  } catch (_err) {
    // QuotaExceededError fallback: evict oldest half and retry once
    try {
      const half = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length / 2)));
      const reduced: Record<string, AiTutorThread> = {};
      for (const t of half) reduced[t.key] = t;
      localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(reduced));
    } catch (_e2) {}
  }
}

export function loadTutorThreads(now = Date.now()): Record<string, AiTutorThread> {
  try {
    const raw = localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AiTutorThread>;
    if (!parsed || typeof parsed !== 'object') return {};

    const valid: Record<string, AiTutorThread> = {};
    let pruned = false;
    for (const [key, thread] of Object.entries(parsed)) {
      if (
        !thread ||
        typeof thread !== 'object' ||
        !Array.isArray(thread.messages) ||
        typeof thread.updatedAt !== 'number'
      ) {
        pruned = true;
        continue;
      }
      if (now - thread.updatedAt > THREAD_TTL_MS || thread.messages.length === 0) {
        pruned = true;
        continue;
      }
      valid[key] = {
        key,
        courseId: typeof thread.courseId === 'string' ? thread.courseId : '',
        messages: sanitizeMessagesForStorage(thread.messages),
        updatedAt: thread.updatedAt
      };
    }
    if (pruned) {
      writeThreadsMap(valid);
    }
    return valid;
  } catch (_e) {
    return {};
  }
}

export function loadTutorThread(key: string, now = Date.now()): AiTutorThread | null {
  const all = loadTutorThreads(now);
  return all[key] || null;
}

export function saveTutorThread(
  key: string,
  courseId: string,
  messages: AiChatMessage[],
  now = Date.now()
): void {
  const all = loadTutorThreads(now);
  if (messages.length === 0) {
    delete all[key];
  } else {
    all[key] = {
      key,
      courseId,
      messages: sanitizeMessagesForStorage(messages),
      updatedAt: now
    };
  }
  writeThreadsMap(all);
}

export function clearTutorThread(key: string): void {
  const all = loadTutorThreads();
  if (key in all) {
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
    localStorage.removeItem(THREADS_STORAGE_KEY);
  } catch (_e) {}
}

export function getSavedTutorThreadCount(): number {
  return Object.keys(loadTutorThreads()).length;
}
