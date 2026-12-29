import type { CourseData, CourseProgressState, GitHubSyncConfig, Locale } from '../../types';
import {
  exportAllProgressJson,
  parseImportedProgressJson,
  type UnknownCoursesMap
} from '../progress';

export const GITHUB_SYNC_STORAGE_KEY = 'trivial_github_sync_v1';
export const GITHUB_SYNC_META_STORAGE_KEY = 'trivial_github_sync_meta_v1';
const GITHUB_SYNC_SESSION_TOKEN_KEY = 'trivial_github_sync_session_token_v1';
const DEFAULT_GITHUB_TIMEOUT_MS = 15_000;
const MAX_KEEPALIVE_BODY_BYTES = 58_000;

export interface GitHubSyncMeta {
  repoKey: string;
  lastSyncedSha: string;
  lastEtag?: string;
  lastSyncedAt?: number;
  lastSyncedFingerprint?: string;
  pendingDirty?: boolean;
}

export function normalizeGitHubConfig(cfg: GitHubSyncConfig): GitHubSyncConfig {
  const owner = cfg.owner.trim();
  const repo = cfg.repo.trim();
  const branch = cfg.branch.trim() || 'main';
  const filePath = cfg.filePath.trim().replace(/^\/+|\/+$/g, '') || 'trivial-sync.json';
  return {
    enabled: Boolean(cfg.enabled),
    autoSync: Boolean(cfg.autoSync),
    owner,
    repo,
    branch,
    filePath,
    token: cfg.token.trim(),
    sessionOnly: cfg.sessionOnly !== false
  };
}

export function buildGitHubRepoKey(cfg: Pick<GitHubSyncConfig, 'owner' | 'repo' | 'branch' | 'filePath'>): string {
  const owner = cfg.owner.trim().toLowerCase();
  const repo = cfg.repo.trim().toLowerCase();
  const branch = cfg.branch.trim() || 'main';
  const filePath = cfg.filePath.trim().replace(/^\/+|\/+$/g, '') || 'trivial-sync.json';
  return `${owner}/${repo}@${branch}:${filePath}`;
}

export function loadGitHubSyncMeta(repoKey: string): GitHubSyncMeta {
  try {
    const raw = localStorage.getItem(GITHUB_SYNC_META_STORAGE_KEY);
    if (!raw) return { repoKey, lastSyncedSha: '' };
    const parsed = JSON.parse(raw) as Partial<GitHubSyncMeta>;
    if (!parsed || parsed.repoKey !== repoKey) {
      return { repoKey, lastSyncedSha: '' };
    }
    return {
      repoKey,
      lastSyncedSha: typeof parsed.lastSyncedSha === 'string' ? parsed.lastSyncedSha : '',
      lastEtag: typeof parsed.lastEtag === 'string' ? parsed.lastEtag : undefined,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : undefined,
      lastSyncedFingerprint:
        typeof parsed.lastSyncedFingerprint === 'string'
          ? parsed.lastSyncedFingerprint
          : undefined,
      pendingDirty: Boolean(parsed.pendingDirty)
    };
  } catch {
    return { repoKey, lastSyncedSha: '' };
  }
}

export function saveGitHubSyncMeta(meta: GitHubSyncMeta): void {
  try {
    localStorage.setItem(GITHUB_SYNC_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function loadGitHubSyncConfig(): GitHubSyncConfig {
  try {
    const raw = localStorage.getItem(GITHUB_SYNC_STORAGE_KEY);
    const sessionToken = (() => {
      try {
        return sessionStorage.getItem(GITHUB_SYNC_SESSION_TOKEN_KEY) || '';
      } catch {
        return '';
      }
    })();
    if (!raw) {
      return {
        enabled: false,
        autoSync: false,
        owner: '',
        repo: '',
        branch: 'main',
        filePath: 'trivial-sync.json',
        token: sessionToken,
        sessionOnly: true
      };
    }
    const parsed = JSON.parse(raw) as Partial<GitHubSyncConfig>;
    const sessionOnly = parsed.sessionOnly !== false;
    const autoSync = Boolean(parsed.autoSync);
    return {
      enabled: Boolean(parsed.enabled) || autoSync,
      autoSync,
      owner: typeof parsed.owner === 'string' ? parsed.owner.trim() : '',
      repo: typeof parsed.repo === 'string' ? parsed.repo.trim() : '',
      branch:
        typeof parsed.branch === 'string' && parsed.branch.trim() ? parsed.branch.trim() : 'main',
      filePath:
        typeof parsed.filePath === 'string' && parsed.filePath.trim()
          ? parsed.filePath.trim().replace(/^\/+|\/+$/g, '') || 'trivial-sync.json'
          : 'trivial-sync.json',
      token: sessionOnly
        ? sessionToken
        : typeof parsed.token === 'string'
        ? parsed.token.trim()
        : '',
      sessionOnly
    };
  } catch {
    return {
      enabled: false,
      autoSync: false,
      owner: '',
      repo: '',
      branch: 'main',
      filePath: 'trivial-sync.json',
      token: '',
      sessionOnly: true
    };
  }
}

export function saveGitHubSyncConfig(cfg: GitHubSyncConfig): void {
  const sessionOnly = cfg.sessionOnly !== false;
  const trimmedToken = cfg.token.trim();
  try {
    if (sessionOnly) {
      sessionStorage.setItem(GITHUB_SYNC_SESSION_TOKEN_KEY, trimmedToken);
    } else {
      sessionStorage.removeItem(GITHUB_SYNC_SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore sessionStorage errors
  }
  try {
    localStorage.setItem(
      GITHUB_SYNC_STORAGE_KEY,
      JSON.stringify({
        ...cfg,
        enabled: Boolean(cfg.enabled) || Boolean(cfg.autoSync),
        autoSync: Boolean(cfg.autoSync),
        token: sessionOnly ? '' : trimmedToken,
        sessionOnly
      })
    );
  } catch {
    // Ignore localStorage errors
  }
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

const GITHUB_OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const GITHUB_REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const GIT_SHA_RE = /^[0-9a-f]{40,64}$/i;

function validateGitHubTarget(norm: GitHubSyncConfig): string | null {
  if (!norm.owner || !norm.repo || !norm.token) {
    return 'GitHub owner, repo, and fine-grained token are required.';
  }
  if (!GITHUB_OWNER_RE.test(norm.owner)) {
    return 'Invalid GitHub owner name.';
  }
  if (!GITHUB_REPO_RE.test(norm.repo) || norm.repo === '.' || norm.repo === '..') {
    return 'Invalid GitHub repository name.';
  }
  const segments = norm.filePath.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((seg) => seg === '.' || seg === '..')) {
    return 'Invalid sync file path (must not contain "." or ".." segments).';
  }
  return null;
}

function isRateLimitResponse(res: Response): boolean {
  if (res.status === 429) return true;
  if (res.status === 403) {
    const remaining = res.headers?.get?.('x-ratelimit-remaining');
    const retryAfter = res.headers?.get?.('retry-after');
    return remaining === '0' || Boolean(retryAfter);
  }
  return false;
}

function buildContentsUrl(cfg: GitHubSyncConfig): string {
  const norm = normalizeGitHubConfig(cfg);
  const pathEnc = norm.filePath
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://api.github.com/repos/${encodeURIComponent(norm.owner)}/${encodeURIComponent(
    norm.repo
  )}/contents/${pathEnc}`;
}

function buildHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
    ...(extra || {})
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = DEFAULT_GITHUB_TIMEOUT_MS,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let caughtErr: unknown;
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal
    });
  } catch (err) {
    caughtErr = err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
  if (timedOut) {
    throw new Error(`GitHub request timed out after ${Math.round(timeoutMs / 1000)}s.`);
  }
  throw caughtErr;
}

export type GitHubPushResult =
  | { ok: true; sha: string; committedAt: string }
  | { ok: false; conflict?: boolean; rateLimited?: boolean; authError?: boolean; error: string };

export async function pushProgressToGitHub(params: {
  config: GitHubSyncConfig;
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  unknownCourses?: UnknownCoursesMap;
  locale: Locale;
  localeUpdatedAt?: number;
  expectedSha?: string;
  /** When true and `expectedSha` is empty, return `conflict: true` if remote file already exists (prevents clobbering on first sync). */
  failIfRemoteExists?: boolean;
  keepalive?: boolean;
  signal?: AbortSignal;
}): Promise<GitHubPushResult> {
  const {
    config,
    courses,
    progressByCourse,
    unknownCourses,
    locale,
    localeUpdatedAt,
    expectedSha,
    failIfRemoteExists = false,
    keepalive = false,
    signal
  } = params;
  const norm = normalizeGitHubConfig(config);
  const targetErr = validateGitHubTarget(norm);
  if (targetErr) {
    return { ok: false, error: targetErr };
  }

  const baseUrl = buildContentsUrl(norm);
  const headers = buildHeaders(norm.token);

  let sha = expectedSha?.trim() || '';
  if (!sha) {
    try {
      const getRes = await fetchWithTimeout(
        `${baseUrl}?ref=${encodeURIComponent(norm.branch)}`,
        { headers },
        DEFAULT_GITHUB_TIMEOUT_MS,
        signal
      );
      if (getRes.ok) {
        const meta = (await getRes.json()) as { sha?: string } | unknown[];
        if (Array.isArray(meta)) {
          return { ok: false, error: `'${norm.filePath}' points to a directory, not a JSON file.` };
        }
        if (typeof meta.sha === 'string' && meta.sha) {
          if (failIfRemoteExists) {
            return {
              ok: false,
              conflict: true,
              error: 'Remote sync file already exists — pulling and merging first.'
            };
          }
          sha = meta.sha;
        }
      } else if (isRateLimitResponse(getRes)) {
        return { ok: false, rateLimited: true, error: `GitHub API rate limit exceeded (HTTP ${getRes.status}).` };
      } else if (getRes.status === 401 || getRes.status === 403) {
        return { ok: false, authError: true, error: `GitHub authentication failed (HTTP ${getRes.status}).` };
      } else if (getRes.status !== 404) {
        return { ok: false, error: `GitHub GET failed (HTTP ${getRes.status}).` };
      }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  const jsonBody = exportAllProgressJson(
    courses,
    progressByCourse,
    locale,
    localeUpdatedAt,
    unknownCourses
  );
  const payload: Record<string, unknown> = {
    message: `chore(trivial): sync study progress (${new Date().toISOString()})`,
    content: utf8ToBase64(jsonBody),
    branch: norm.branch
  };
  if (sha) payload.sha = sha;

  const bodyStr = JSON.stringify(payload);
  const useKeepalive = keepalive && bodyStr.length <= MAX_KEEPALIVE_BODY_BYTES;

  try {
    const putRes = await fetchWithTimeout(
      baseUrl,
      {
        method: 'PUT',
        headers,
        body: bodyStr,
        ...(useKeepalive ? { keepalive: true } : {})
      },
      DEFAULT_GITHUB_TIMEOUT_MS,
      signal
    );
    if (putRes.status === 409 || (putRes.status === 422 && !sha)) {
      return {
        ok: false,
        conflict: true,
        error: 'Remote file changed since last sync (HTTP 409). Pull & merge first.'
      };
    }
    if (isRateLimitResponse(putRes)) {
      return { ok: false, rateLimited: true, error: `GitHub API rate limit exceeded (HTTP ${putRes.status}).` };
    }
    if (putRes.status === 401 || putRes.status === 403) {
      return { ok: false, authError: true, error: `GitHub authentication failed (HTTP ${putRes.status}).` };
    }
    if (!putRes.ok) {
      return { ok: false, error: `GitHub PUT failed (HTTP ${putRes.status}).` };
    }
    const out = (await putRes.json()) as { content?: { sha?: string } };
    return {
      ok: true,
      sha: out.content?.sha || sha || '',
      committedAt: new Date().toISOString()
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export type GitHubPullResult =
  | {
      ok: true;
      notModified?: false;
      sha: string;
      etag?: string;
      exportedAt?: string;
      progressByCourse: Record<string, CourseProgressState>;
      unknownCourses?: UnknownCoursesMap;
      locale?: Locale;
      localeUpdatedAt?: number;
    }
  | {
      ok: true;
      notModified: true;
      etag?: string;
    }
  | {
      ok: false;
      notFound?: boolean;
      rateLimited?: boolean;
      authError?: boolean;
      error: string;
    };

export async function pullProgressFromGitHub(params: {
  config: GitHubSyncConfig;
  courses: CourseData[];
  ifNoneMatch?: string;
  signal?: AbortSignal;
}): Promise<GitHubPullResult> {
  const { config, courses, ifNoneMatch, signal } = params;
  const norm = normalizeGitHubConfig(config);
  const targetErr = validateGitHubTarget(norm);
  if (targetErr) {
    return { ok: false, error: targetErr };
  }
  const url = `${buildContentsUrl(norm)}?ref=${encodeURIComponent(norm.branch)}`;
  const extraHeaders: Record<string, string> = {};
  if (ifNoneMatch?.trim()) {
    extraHeaders['If-None-Match'] = ifNoneMatch.trim();
  }

  try {
    const res = await fetchWithTimeout(
      url,
      { headers: buildHeaders(norm.token, extraHeaders) },
      DEFAULT_GITHUB_TIMEOUT_MS,
      signal
    );
    if (res.status === 304) {
      return {
        ok: true,
        notModified: true,
        etag: res.headers?.get?.('etag') || ifNoneMatch
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        notFound: true,
        error: `File '${norm.filePath}' not found in ${norm.owner}/${norm.repo}.`
      };
    }
    if (isRateLimitResponse(res)) {
      return { ok: false, rateLimited: true, error: `GitHub API rate limit exceeded (HTTP ${res.status}).` };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, authError: true, error: `GitHub authentication failed (HTTP ${res.status}).` };
    }
    if (!res.ok) {
      return { ok: false, error: `GitHub GET failed (HTTP ${res.status}).` };
    }

    const etag = res.headers?.get?.('etag') || undefined;
    const meta = (await res.json()) as
      | { sha?: string; content?: string; encoding?: string; git_url?: string }
      | unknown[];
    if (Array.isArray(meta)) {
      return { ok: false, error: `'${norm.filePath}' points to a directory, not a JSON file.` };
    }

    let rawBase64 = typeof meta.content === 'string' ? meta.content : '';
    // GitHub Contents API omits inline content for files > 1 MB (`encoding: "none"`); fall back to Git Blobs API
    if ((!rawBase64 || meta.encoding === 'none') && typeof meta.sha === 'string' && GIT_SHA_RE.test(meta.sha)) {
      const blobUrl = `https://api.github.com/repos/${encodeURIComponent(
        norm.owner
      )}/${encodeURIComponent(norm.repo)}/git/blobs/${encodeURIComponent(meta.sha)}`;
      const blobRes = await fetchWithTimeout(
        blobUrl,
        { headers: buildHeaders(norm.token) },
        DEFAULT_GITHUB_TIMEOUT_MS,
        signal
      );
      if (isRateLimitResponse(blobRes)) {
        return { ok: false, rateLimited: true, error: `GitHub API rate limit exceeded (HTTP ${blobRes.status}).` };
      }
      if (blobRes.status === 401 || blobRes.status === 403) {
        return { ok: false, authError: true, error: `GitHub authentication failed (HTTP ${blobRes.status}).` };
      }
      if (!blobRes.ok) {
        return { ok: false, error: `GitHub Blob GET failed (HTTP ${blobRes.status}).` };
      }
      const blobData = (await blobRes.json()) as { content?: string };
      if (typeof blobData.content === 'string') rawBase64 = blobData.content;
    }

    if (!rawBase64) {
      return { ok: false, error: 'Unexpected GitHub response (missing file content).' };
    }

    const decoded = base64ToUtf8(rawBase64);
    let exportedAt: string | undefined;
    try {
      const rawObj = JSON.parse(decoded) as { exportedAt?: unknown };
      if (typeof rawObj.exportedAt === 'string') exportedAt = rawObj.exportedAt;
    } catch {
      // Handled by parseImportedProgressJson below
    }
    const parsed = parseImportedProgressJson(decoded, courses);
    if (!parsed) {
      return { ok: false, error: 'Remote JSON file is not a valid Trivial progress backup.' };
    }
    return {
      ok: true,
      notModified: false,
      sha: meta.sha || '',
      etag,
      exportedAt,
      progressByCourse: parsed.progressByCourse,
      ...(parsed.unknownCourses ? { unknownCourses: parsed.unknownCourses } : {}),
      locale: parsed.locale,
      ...(parsed.localeUpdatedAt !== undefined ? { localeUpdatedAt: parsed.localeUpdatedAt } : {})
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
