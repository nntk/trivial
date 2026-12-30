import type { AiProvider, AiTutorConfig } from '../../types';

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
    defaultModel: 'gemini-helium',
    placeholderKey: 'AIza...',
    presets: [
      { id: 'gemini-helium', tier: 'fast', label: 'Gemini Helium' },
      { id: 'gemini-4-hydrogen', tier: 'fast', label: 'Gemini 4 Hydrogen' },
      { id: 'gemini-3.5-flash-lite', tier: 'fast', label: 'Gemini 3.5 Flash-Lite' },
      { id: 'gemini-4-neon', tier: 'reasoning', label: 'Gemini 4 Neon' },
      { id: 'gemini-4-carbon', tier: 'reasoning', label: 'Gemini 4 Carbon' }
    ]
  },
  openai: {
    label: 'OpenAI',
    defaultModel: 'gpt-6.1-terra',
    placeholderKey: 'sk-...',
    presets: [
      { id: 'gpt-6-luna', tier: 'fast', label: 'GPT-6 Luna' },
      { id: 'gpt-6.1-terra', tier: 'fast', label: 'GPT-6.1 Terra' },
      { id: 'gpt-6.2-sol', tier: 'reasoning', label: 'GPT-6.2 Sol' },
      { id: 'gpt-6.3-astra', tier: 'reasoning', label: 'GPT-6.3 Astra' }
    ]
  },
  anthropic: {
    label: 'Anthropic Claude',
    defaultModel: 'claude-haiku-5-5',
    placeholderKey: 'sk-ant-...',
    presets: [
      { id: 'claude-haiku-5-5', tier: 'fast', label: 'Claude Haiku 5.5' },
      { id: 'claude-sonnet-5-6', tier: 'reasoning', label: 'Claude Sonnet 5.6' },
      { id: 'claude-opus-5-6', tier: 'reasoning', label: 'Claude Opus 5.6' },
      { id: 'claude-fable-5-2', tier: 'reasoning', label: 'Claude Fable 5.2' }
    ]
  },
  custom: {
    label: 'Custom (OpenAI-compatible)',
    defaultModel: 'qwen2.5-math',
    placeholderKey: 'Optional API key',
    defaultBaseUrl: 'http://localhost:11434/v1/chat/completions',
    presets: [
      { id: 'qwen2.5-math', tier: 'reasoning', label: 'qwen2.5-math' },
      { id: 'gpt-oss-20b', tier: 'reasoning', label: 'gpt-oss-20b' },
      { id: 'deepseek-r1', tier: 'reasoning', label: 'deepseek-r1' },
      { id: 'llama3.2', tier: 'fast', label: 'llama3.2' }
    ]
  }
};

const LOCAL_HTTP_HOSTS = new Set(['localhost', '127.0.0.1']);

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
      const hasLegacyKey =
        (typeof parsed.apiKey === 'string' && parsed.apiKey.trim().length > 0) ||
        (parsed.apiKeys &&
          typeof parsed.apiKeys === 'object' &&
          Object.values(parsed.apiKeys as Record<string, unknown>).some(
            (v) => typeof v === 'string' && v.trim().length > 0
          ));
      const sessionOnly =
        typeof parsed.sessionOnly === 'boolean' ? parsed.sessionOnly : !hasLegacyKey;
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
  let sessionOk = true;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (config.sessionOnly) {
        sessionStorage.setItem(SESSION_KEYS_STORAGE_KEY, JSON.stringify(mergedKeys));
      } else {
        sessionStorage.removeItem(SESSION_KEYS_STORAGE_KEY);
      }
    }
  } catch (_e) {
    sessionOk = false;
  }

  try {
    if (config.sessionOnly) {
      const persistedWithoutKeys: AiTutorConfig = {
        ...config,
        apiKey: '',
        apiKeys: {},
        sessionOnly: true
      };
      localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(persistedWithoutKeys));
    } else {
      const normalized: AiTutorConfig = {
        ...config,
        apiKeys: mergedKeys,
        sessionOnly: false
      };
      localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    }
    return sessionOk;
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
