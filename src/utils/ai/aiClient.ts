import type { AiTutorConfig, AiTutorContext, PracticeExercise } from '../../types';
import { getLocalizedText } from '../helpers';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_STREAM_IDLE_TIMEOUT_MS,
  isAiConfigured
} from './aiConfig';
import { buildTutorSystemPrompt, enrichContextForExercise } from './aiPrompts';
import {
  assertBrowserOnline,
  buildProviderRequest,
  createLinkedTimeoutController,
  extractApiErrorMessage,
  extractNonStreamingText,
  extractSafetyOrBlockReason,
  extractSseDelta,
  mapNetworkError,
  normalizeStrictTurnOrder,
  parseDataUrl,
  type AiChatInputMessage,
  type NormalizedAiTurn
} from './aiHttp';

const MAX_STREAM_ACCUMULATED_CHARS = 128_000;

export {
  extractSseDelta,
  normalizeStrictTurnOrder,
  parseDataUrl,
  type AiChatInputMessage,
  type NormalizedAiTurn
};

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
    if (linked.signal.aborted) {
      throw linked.signal.reason instanceof Error
        ? linked.signal.reason
        : new DOMException('Aborted', 'AbortError');
    }
    if (!res.ok) {
      throw new Error(extractApiErrorMessage(data, res.status));
    }
    if (contentType && !contentType.includes('json')) {
      throw new Error(
        `Unexpected response type (${contentType.split(';')[0]}). Please verify the endpoint URL.`
      );
    }
    const root = Array.isArray(data) ? data[0] : data;
    if (root && typeof root === 'object' && ('error' in root || (root as Record<string, unknown>).type === 'error')) {
      throw new Error(extractApiErrorMessage(root));
    }
    const text = extractNonStreamingText(config.provider, (root || {}) as Record<string, unknown>);
    if (!text) {
      const blocked = extractSafetyOrBlockReason(config.provider, root);
      throw new Error(blocked || 'The API returned an empty response.');
    }
    if (text.length > MAX_STREAM_ACCUMULATED_CHARS) {
      throw new Error('AI response exceeded maximum allowed stream size.');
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
    try {
      const data = await res.json().catch(() => ({}));
      if (linked.signal.aborted) {
        throw linked.signal.reason instanceof Error
          ? linked.signal.reason
          : new DOMException('Aborted', 'AbortError');
      }
      const root = Array.isArray(data) ? data[0] : data;
      if (root && typeof root === 'object' && ('error' in root || (root as Record<string, unknown>).type === 'error')) {
        throw new Error(extractApiErrorMessage(root));
      }
      const text = extractNonStreamingText(
        config.provider,
        (root || {}) as Record<string, unknown>
      );
      if (!text) {
        const blocked = extractSafetyOrBlockReason(config.provider, root);
        throw new Error(blocked || 'The API returned an empty response.');
      }
      if (text.length > MAX_STREAM_ACCUMULATED_CHARS) {
        throw new Error('AI response exceeded maximum allowed stream size.');
      }
      options.onDelta(text, text);
      return text;
    } catch (err) {
      throw mapNetworkError(err, linked.isTimedOut(), requestTimeoutMs);
    } finally {
      linked.cleanup();
    }
  }

  const MAX_RAW_STREAM_BYTES = 2 * 1024 * 1024;
  const MAX_SSE_BUFFER_CHARS = 256_000;
  const MAX_STREAM_DURATION_MS = 5 * 60 * 1000;
  const streamStartedAt = Date.now();
  let totalRawBytes = 0;

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let eventDataLines: string[] = [];
  let eventDataChars = 0;
  let accumulated = '';
  let lastBlockReason: string | null = null;
  let completedNormally = false;

  const flushSseEvent = () => {
    if (eventDataLines.length === 0) return;
    const rawPayload = eventDataLines.join('\n').trim();
    eventDataLines = [];
    eventDataChars = 0;
    if (!rawPayload || rawPayload === '[DONE]') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawPayload);
    } catch (_e) {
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
      if (accumulated.length + delta.length > MAX_STREAM_ACCUMULATED_CHARS) {
        throw new Error('AI response exceeded maximum allowed stream size.');
      }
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
      const val = part.startsWith(' ') ? part.slice(1) : part;
      eventDataChars += val.length;
      if (eventDataChars > MAX_SSE_BUFFER_CHARS) {
        throw new Error('AI stream event exceeded maximum allowed buffer size.');
      }
      eventDataLines.push(val);
    }
  };

  try {
    linked.resetTimer(idleTimeoutMs);
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (Date.now() - streamStartedAt > MAX_STREAM_DURATION_MS) {
        throw new Error('AI stream exceeded maximum duration.');
      }
      totalRawBytes += value.byteLength;
      if (totalRawBytes > MAX_RAW_STREAM_BYTES) {
        throw new Error('AI response exceeded maximum allowed stream size.');
      }
      linked.resetTimer(idleTimeoutMs);
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > MAX_SSE_BUFFER_CHARS) {
        throw new Error('AI stream line exceeded maximum allowed buffer size.');
      }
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
  const standaloneRe = new RegExp(`^${regex.source}$`, 'i');
  const inlineTailRe = new RegExp(`${regex.source}[\\s*_.,!;:?]*$`, 'i');
  // Prefer a standalone tag line anywhere (last wins), then fall back to end-of-line tags in the last 2 non-empty lines.
  for (let i = nonEmptyLines.length - 1; i >= 0; i--) {
    const m = nonEmptyLines[i].match(standaloneRe);
    if (m?.[1]) return m[1];
  }
  const tailStart = Math.max(0, nonEmptyLines.length - 2);
  for (let i = nonEmptyLines.length - 1; i >= tailStart; i--) {
    const m = nonEmptyLines[i].match(inlineTailRe);
    if (m?.[1]) return m[1];
  }
  return undefined;
}

export async function evaluateProofWithAi(
  config: AiTutorConfig,
  ctx: AiTutorContext,
  exercise: PracticeExercise,
  studentProof: string,
  imageDataUrl?: string,
  signal?: AbortSignal
): Promise<{ feedback: string; suggestedRating: 'again' | 'good' | 'easy' }> {
  const systemPrompt = buildTutorSystemPrompt(enrichContextForExercise(ctx, exercise), false);
  const trimmed = studentProof.trim();
  const submissionLines: string[] = [];
  if (imageDataUrl) {
    submissionLines.push(
      'The student attached a handwritten/drawn proof image. Read every mathematical step carefully from the image.'
    );
  }
  if (trimmed) {
    submissionLines.push(
      `Student's typed notes / proof sketch:\n"""\n${escapePromptQuotes(trimmed)}\n"""`
    );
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
  const systemPrompt = buildTutorSystemPrompt(enrichContextForExercise(ctx, exercise), false);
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
