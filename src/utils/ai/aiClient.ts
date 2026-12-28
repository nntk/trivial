import type {
  AiProvider,
  AiTutorConfig,
  AiTutorContext,
  PracticeExercise
} from '../../types';
import { getLocalizedText } from '../helpers';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_STREAM_IDLE_TIMEOUT_MS,
  PROVIDER_DEFAULTS,
  isAiConfigured,
  validateCustomBaseUrl
} from './aiConfig';
import { buildTutorSystemPrompt } from './aiPrompts';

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
  const root = Array.isArray(payload) ? payload[0] : payload;
  if (!root || typeof root !== 'object') return '';
  const data = root as Record<string, unknown>;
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

  const isOpenAiReasoningModel =
    config.provider === 'openai' && (/^o\d/i.test(model) || /^gpt-[5-9]/i.test(model));
  const openAiTurns =
    config.provider === 'custom'
      ? normalizeStrictTurnOrder(messages)
      : messages.map((m) => ({
          role: m.role,
          content: m.content,
          imageDataUrls: m.imageDataUrl ? [m.imageDataUrl] : []
        }));
  const body: Record<string, unknown> = {
    model,
    ...(isOpenAiReasoningModel ? {} : { temperature: 0.35 }),
    messages: [
      { role: 'system', content: systemPrompt },
      ...openAiTurns.map((m) => {
        if (m.imageDataUrls.length > 0) {
          const contentParts: Array<Record<string, unknown>> = [];
          if (m.content.trim()) {
            contentParts.push({ type: 'text', text: m.content });
          }
          for (const imgUrl of m.imageDataUrls) {
            const parsed = parseDataUrl(imgUrl);
            if (parsed) {
              const safeUrl = `data:${parsed.mimeType};base64,${parsed.base64}`;
              contentParts.push({ type: 'image_url', image_url: { url: safeUrl } });
            }
          }
          if (contentParts.length > 0) {
            return { role: m.role, content: contentParts };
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
      credentials: 'omit',
      ...(config.provider === 'custom' ? { redirect: 'error' as const } : {}),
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
      credentials: 'omit',
      ...(config.provider === 'custom' ? { redirect: 'error' as const } : {}),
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
  let eventDataLines: string[] = [];
  let accumulated = '';
  let lastBlockReason: string | null = null;
  let completedNormally = false;

  const flushSseEvent = () => {
    if (eventDataLines.length === 0) return;
    const rawPayload = eventDataLines.join('\n').trim();
    eventDataLines = [];
    if (!rawPayload || rawPayload === '[DONE]') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawPayload);
    } catch (_e) {
      // Ignore partial or keepalive non-JSON SSE payloads
      return;
    }
    const root = Array.isArray(parsed) ? parsed[0] : parsed;
    if (root && typeof root === 'object') {
      const rec = root as Record<string, unknown>;
      if (rec.type === 'error' || rec.error) {
        throw new Error(extractApiErrorMessage(parsed));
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

  const processSseLine = (line: string) => {
    if (line.trim() === '') {
      flushSseEvent();
      return;
    }
    if (line.startsWith(':')) return;
    if (line.startsWith('data:')) {
      const part = line.slice(5);
      eventDataLines.push(part.startsWith(' ') ? part.slice(1) : part);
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
    flushSseEvent();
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
