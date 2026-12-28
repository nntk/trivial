import type { AiProvider, AiTutorConfig } from '../../types';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  PROVIDER_DEFAULTS,
  validateCustomBaseUrl
} from './aiConfig';

export interface AiChatInputMessage {
  role: 'user' | 'assistant';
  content: string;
  imageDataUrl?: string;
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
]);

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
      prev.content = [prev.content, msg.content]
        .filter((s) => s.trim().length > 0)
        .join('\n\n')
        .trim();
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

export function describeHttpStatus(status: number): string {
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

export function extractApiErrorMessage(data: unknown, fallbackStatus?: number): string {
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

export function assertBrowserOnline(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You are currently offline. Reconnect to the internet to use the AI Tutor.');
  }
}

export function mapNetworkError(err: unknown, timedOut: boolean, timeoutMs: number): Error {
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

export function createLinkedTimeoutController(
  externalSignal?: AbortSignal,
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS
) {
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
  const choices = Array.isArray(data.choices)
    ? (data.choices as Array<{ delta?: { content?: string }; message?: { content?: string } }>)
    : undefined;
  const deltaText = choices?.[0]?.delta?.content;
  if (typeof deltaText === 'string') return deltaText;
  const msgText = choices?.[0]?.message?.content;
  return typeof msgText === 'string' ? msgText : '';
}

export function buildProviderRequest(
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
        const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> =
          [];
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

export function extractNonStreamingText(provider: AiProvider, data: Record<string, unknown>): string {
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

export function extractSafetyOrBlockReason(provider: AiProvider, payload: unknown): string | null {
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
    if (
      reason &&
      (reason === 'SAFETY' || reason === 'RECITATION' || reason === 'PROHIBITED_CONTENT')
    ) {
      return `Gemini stopped the response (${reason}).`;
    }
  }
  return null;
}
