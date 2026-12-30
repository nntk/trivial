import type { CompanionSyncConfig, StagedProofCritique } from '../../types';

export const COMPANION_SYNC_STORAGE_KEY = 'trivial_companion_sync_v1';
const COMPANION_SYNC_SESSION_TOKEN_KEY = 'trivial_companion_sync_session_token_v1';
export const DEFAULT_COMPANION_URL = 'http://127.0.0.1:4177';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1']);

export function normalizeCompanionBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return DEFAULT_COMPANION_URL;
  try {
    const u = new URL(trimmed);
    return u.origin;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

export function validateCompanionUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'Companion URL is required.';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return 'Companion URL must use http:// or https://.';
    }
    if (u.username || u.password) {
      return 'Companion URL must not contain embedded credentials.';
    }
    if (u.search || u.hash) {
      return 'Companion URL must not contain query parameters or hash fragments.';
    }
    if (!LOOPBACK_HOSTS.has(u.hostname.toLowerCase())) {
      return 'Local Companion must point to localhost / 127.0.0.1.';
    }
    return null;
  } catch {
    return 'Invalid Companion URL.';
  }
}

export function loadCompanionSyncConfig(): CompanionSyncConfig {
  const sessionToken = (() => {
    try {
      return sessionStorage.getItem(COMPANION_SYNC_SESSION_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  })();

  try {
    const raw = localStorage.getItem(COMPANION_SYNC_STORAGE_KEY);
    if (!raw) {
      return {
        enabled: false,
        baseUrl: DEFAULT_COMPANION_URL,
        token: sessionToken,
        includeProofImage: true,
        sessionOnly: true
      };
    }
    const parsed = JSON.parse(raw) as Partial<CompanionSyncConfig>;
    // Back-compatible: if an older config stored a plaintext token without `sessionOnly`, respect it until changed
    const hasLegacyToken = typeof parsed.token === 'string' && parsed.token.trim().length > 0;
    const sessionOnly =
      typeof parsed.sessionOnly === 'boolean' ? parsed.sessionOnly : !hasLegacyToken;
    return {
      enabled: Boolean(parsed.enabled),
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? normalizeCompanionBaseUrl(parsed.baseUrl)
          : DEFAULT_COMPANION_URL,
      token: sessionOnly
        ? sessionToken
        : typeof parsed.token === 'string'
        ? parsed.token.trim()
        : '',
      includeProofImage: parsed.includeProofImage !== false,
      sessionOnly
    };
  } catch {
    return {
      enabled: false,
      baseUrl: DEFAULT_COMPANION_URL,
      token: sessionToken,
      includeProofImage: true,
      sessionOnly: true
    };
  }
}

export function saveCompanionSyncConfig(cfg: CompanionSyncConfig): void {
  const sessionOnly = cfg.sessionOnly !== false;
  const trimmedToken = cfg.token.trim();
  try {
    if (sessionOnly) {
      sessionStorage.setItem(COMPANION_SYNC_SESSION_TOKEN_KEY, trimmedToken);
    } else {
      sessionStorage.removeItem(COMPANION_SYNC_SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore sessionStorage errors
  }
  try {
    localStorage.setItem(
      COMPANION_SYNC_STORAGE_KEY,
      JSON.stringify({
        ...cfg,
        baseUrl: normalizeCompanionBaseUrl(cfg.baseUrl),
        token: sessionOnly ? '' : trimmedToken,
        sessionOnly
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function createLinkedSignal(timeoutMs: number, externalSignal?: AbortSignal) {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  };
}

export async function testCompanionHealth(
  baseUrl: string,
  token?: string
): Promise<{ ok: boolean; error?: string }> {
  const err = validateCompanionUrl(baseUrl);
  if (err) return { ok: false, error: err };
  const cleanBase = normalizeCompanionBaseUrl(baseUrl);
  const linked = createLinkedSignal(3500);
  try {
    const healthRes = await fetch(`${cleanBase}/health`, {
      credentials: 'omit',
      cache: 'no-store',
      signal: linked.signal
    });
    if (!healthRes.ok) return { ok: false, error: `HTTP ${healthRes.status}` };
    const data = (await healthRes.json()) as { ok?: boolean };
    if (!data.ok) return { ok: false, error: 'Unexpected companion response.' };

    // Also validate pairing token via authenticated endpoint when token is tested
    if (token !== undefined) {
      const trimmed = token.trim();
      if (!trimmed) {
        return { ok: false, error: 'Companion reachable, but pairing token is empty.' };
      }
      const pingRes = await fetch(`${cleanBase}/api/ping`, {
        headers: { 'X-Trivial-Token': trimmed },
        credentials: 'omit',
        cache: 'no-store',
        signal: linked.signal
      });
      if (pingRes.status === 401) {
        return { ok: false, error: 'Companion reachable, but pairing token was rejected (HTTP 401).' };
      }
      if (pingRes.status === 429) {
        return { ok: false, error: 'Too many invalid token attempts (HTTP 429). Wait a moment.' };
      }
      if (!pingRes.ok && pingRes.status !== 404) {
        return { ok: false, error: `Auth check failed (HTTP ${pingRes.status}).` };
      }
      // Fallback for older running companion process without /api/ping
      if (pingRes.status === 404) {
        const crRes = await fetch(`${cleanBase}/api/critiques`, {
          headers: { 'X-Trivial-Token': trimmed },
          credentials: 'omit',
          cache: 'no-store',
          signal: linked.signal
        });
        if (crRes.status === 401) {
          return { ok: false, error: 'Companion reachable, but pairing token was rejected (HTTP 401).' };
        }
        if (!crRes.ok) return { ok: false, error: `Auth check failed (HTTP ${crRes.status}).` };
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    linked.cleanup();
  }
}

export interface CompanionLiveStatePayload {
  updatedAt: number;
  activeCourseId: string;
  locale: string;
  view: string;
  sandboxMode?: boolean;
  workspaceSnapshot?: string | null;
  activeTargetCardId?: string | null;
  atelierHintTier?: number;
  activeExerciseId?: string | null;
  activeCardId?: string | null;
  activeBossId?: string | null;
  activeGuidedTier?: string | null;
  activeDraftText?: string;
  proofImageDataUrl?: string | null;
  progressByCourse: Record<string, unknown>;
}

export async function pushCompanionLiveState(
  cfg: CompanionSyncConfig,
  payload: CompanionLiveStatePayload,
  externalSignal?: AbortSignal
): Promise<boolean> {
  if (!cfg.enabled || !cfg.token.trim()) return false;
  if (validateCompanionUrl(cfg.baseUrl)) return false;
  const linked = createLinkedSignal(4000, externalSignal);
  try {
    const res = await fetch(`${normalizeCompanionBaseUrl(cfg.baseUrl)}/api/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Trivial-Token': cfg.token.trim()
      },
      body: JSON.stringify(payload),
      credentials: 'omit',
      cache: 'no-store',
      signal: linked.signal
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    linked.cleanup();
  }
}

export interface FetchCritiquesResult {
  critiques: StagedProofCritique[] | null;
  status?: number;
}

function sanitizeStagedCritique(raw: unknown): StagedProofCritique | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    !r.id.trim() ||
    typeof r.courseId !== 'string' ||
    !r.courseId.trim() ||
    typeof r.exerciseId !== 'string' ||
    !r.exerciseId.trim()
  ) {
    return null;
  }
  const c = r.critique;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const cr = c as Record<string, unknown>;
  const ratingRaw = typeof cr.suggestedRating === 'string' ? cr.suggestedRating : undefined;
  const suggestedRating =
    ratingRaw === 'again' || ratingRaw === 'good' || ratingRaw === 'easy' ? ratingRaw : undefined;
  return {
    id: r.id,
    courseId: r.courseId,
    exerciseId: r.exerciseId,
    createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
    source: r.source === 'paste' ? 'paste' : 'mcp',
    critique: {
      feedbackMarkdown: typeof cr.feedbackMarkdown === 'string' ? cr.feedbackMarkdown : '',
      criteriaIds: Array.isArray(cr.criteriaIds)
        ? cr.criteriaIds.filter((x): x is string => typeof x === 'string')
        : [],
      mistakeIds: Array.isArray(cr.mistakeIds)
        ? cr.mistakeIds.filter((x): x is string => typeof x === 'string')
        : [],
      suggestedRating,
      invalidCriteriaCount:
        typeof cr.invalidCriteriaCount === 'number' && Number.isFinite(cr.invalidCriteriaCount)
          ? Math.max(0, Math.floor(cr.invalidCriteriaCount))
          : 0,
      hasStructuredBlock: Boolean(cr.hasStructuredBlock)
    }
  };
}

export async function fetchCompanionCritiquesWithStatus(
  cfg: CompanionSyncConfig,
  externalSignal?: AbortSignal
): Promise<FetchCritiquesResult> {
  if (!cfg.enabled || !cfg.token.trim()) return { critiques: null };
  if (validateCompanionUrl(cfg.baseUrl)) return { critiques: null };
  const linked = createLinkedSignal(4000, externalSignal);
  try {
    const res = await fetch(`${normalizeCompanionBaseUrl(cfg.baseUrl)}/api/critiques`, {
      headers: { 'X-Trivial-Token': cfg.token.trim() },
      credentials: 'omit',
      cache: 'no-store',
      signal: linked.signal
    });
    if (!res.ok) return { critiques: null, status: res.status };
    const data = (await res.json()) as { critiques?: unknown[] };
    const sanitized = Array.isArray(data.critiques)
      ? data.critiques
          .map(sanitizeStagedCritique)
          .filter((item): item is StagedProofCritique => item !== null)
      : [];
    return {
      critiques: sanitized,
      status: res.status
    };
  } catch {
    return { critiques: null };
  } finally {
    linked.cleanup();
  }
}

export async function fetchCompanionCritiques(
  cfg: CompanionSyncConfig,
  externalSignal?: AbortSignal
): Promise<StagedProofCritique[] | null> {
  const res = await fetchCompanionCritiquesWithStatus(cfg, externalSignal);
  return res.critiques;
}

export async function deleteCompanionCritique(
  cfg: CompanionSyncConfig,
  critiqueId: string
): Promise<boolean> {
  if (!cfg.enabled || !cfg.token.trim()) return false;
  if (validateCompanionUrl(cfg.baseUrl)) return false;
  const linked = createLinkedSignal(4000);
  try {
    const res = await fetch(
      `${normalizeCompanionBaseUrl(cfg.baseUrl)}/api/critiques/${encodeURIComponent(critiqueId)}`,
      {
        method: 'DELETE',
        headers: { 'X-Trivial-Token': cfg.token.trim() },
        credentials: 'omit',
        cache: 'no-store',
        signal: linked.signal
      }
    );
    return res.ok;
  } catch {
    return false;
  } finally {
    linked.cleanup();
  }
}
