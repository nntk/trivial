import type { CompanionSyncConfig, StagedProofCritique } from '../../types';

export const COMPANION_SYNC_STORAGE_KEY = 'trivial_companion_sync_v1';
export const DEFAULT_COMPANION_URL = 'http://127.0.0.1:4177';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function validateCompanionUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'Companion URL is required.';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return 'Companion URL must use http:// or https://.';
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
  try {
    const raw = localStorage.getItem(COMPANION_SYNC_STORAGE_KEY);
    if (!raw) {
      return {
        enabled: false,
        baseUrl: DEFAULT_COMPANION_URL,
        token: '',
        includeProofImage: true
      };
    }
    const parsed = JSON.parse(raw) as Partial<CompanionSyncConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim().replace(/\/+$/, '')
          : DEFAULT_COMPANION_URL,
      token: typeof parsed.token === 'string' ? parsed.token.trim() : '',
      includeProofImage: parsed.includeProofImage !== false
    };
  } catch {
    return {
      enabled: false,
      baseUrl: DEFAULT_COMPANION_URL,
      token: '',
      includeProofImage: true
    };
  }
}

export function saveCompanionSyncConfig(cfg: CompanionSyncConfig): void {
  try {
    localStorage.setItem(COMPANION_SYNC_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors
  }
}

export async function testCompanionHealth(baseUrl: string): Promise<{ ok: boolean; error?: string }> {
  const err = validateCompanionUrl(baseUrl);
  if (err) return { ok: false, error: err };
  const url = `${baseUrl.replace(/\/+$/, '')}/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as { ok?: boolean };
    return data.ok ? { ok: true } : { ok: false, error: 'Unexpected response' };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(timer);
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
  payload: CompanionLiveStatePayload
): Promise<boolean> {
  if (!cfg.enabled || !cfg.token.trim()) return false;
  if (validateCompanionUrl(cfg.baseUrl)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${cfg.baseUrl.replace(/\/+$/, '')}/api/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Trivial-Token': cfg.token.trim()
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchCompanionCritiques(
  cfg: CompanionSyncConfig
): Promise<StagedProofCritique[] | null> {
  if (!cfg.enabled || !cfg.token.trim()) return null;
  if (validateCompanionUrl(cfg.baseUrl)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${cfg.baseUrl.replace(/\/+$/, '')}/api/critiques`, {
      headers: { 'X-Trivial-Token': cfg.token.trim() },
      signal: controller.signal
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { critiques?: StagedProofCritique[] };
    return Array.isArray(data.critiques) ? data.critiques : [];
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function deleteCompanionCritique(
  cfg: CompanionSyncConfig,
  critiqueId: string
): Promise<boolean> {
  if (!cfg.enabled || !cfg.token.trim()) return false;
  if (validateCompanionUrl(cfg.baseUrl)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(
      `${cfg.baseUrl.replace(/\/+$/, '')}/api/critiques/${encodeURIComponent(critiqueId)}`,
      {
        method: 'DELETE',
        headers: { 'X-Trivial-Token': cfg.token.trim() },
        signal: controller.signal
      }
    );
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
