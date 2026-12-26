import type { CourseData, CourseProgressState, GitHubSyncConfig, Locale } from '../../types';
import { exportAllProgressJson, parseImportedProgressJson } from '../progress';

export const GITHUB_SYNC_STORAGE_KEY = 'trivial_github_sync_v1';
const GITHUB_SYNC_SESSION_TOKEN_KEY = 'trivial_github_sync_session_token_v1';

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
    return {
      enabled: Boolean(parsed.enabled),
      owner: typeof parsed.owner === 'string' ? parsed.owner.trim() : '',
      repo: typeof parsed.repo === 'string' ? parsed.repo.trim() : '',
      branch:
        typeof parsed.branch === 'string' && parsed.branch.trim() ? parsed.branch.trim() : 'main',
      filePath:
        typeof parsed.filePath === 'string' && parsed.filePath.trim()
          ? parsed.filePath.trim().replace(/^\/+/, '')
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
  try {
    if (sessionOnly) {
      sessionStorage.setItem(GITHUB_SYNC_SESSION_TOKEN_KEY, cfg.token.trim());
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
        token: sessionOnly ? '' : cfg.token.trim(),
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

function buildContentsUrl(cfg: GitHubSyncConfig): string {
  const pathEnc = cfg.filePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(
    cfg.repo
  )}/contents/${pathEnc}`;
}

function buildHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json'
  };
}

export type GitHubPushResult =
  | { ok: true; sha: string; committedAt: string }
  | { ok: false; conflict?: boolean; error: string };

export async function pushProgressToGitHub(params: {
  config: GitHubSyncConfig;
  courses: CourseData[];
  progressByCourse: Record<string, CourseProgressState>;
  locale: Locale;
  expectedSha?: string;
}): Promise<GitHubPushResult> {
  const { config, courses, progressByCourse, locale, expectedSha } = params;
  if (!config.owner || !config.repo || !config.token.trim()) {
    return { ok: false, error: 'GitHub owner, repo, and fine-grained token are required.' };
  }

  const baseUrl = buildContentsUrl(config);
  const headers = buildHeaders(config.token);

  let sha = expectedSha;
  if (!sha) {
    try {
      const getRes = await fetch(`${baseUrl}?ref=${encodeURIComponent(config.branch || 'main')}`, {
        headers
      });
      if (getRes.ok) {
        const meta = (await getRes.json()) as { sha?: string };
        if (typeof meta.sha === 'string') sha = meta.sha;
      } else if (getRes.status !== 404) {
        return { ok: false, error: `GitHub GET failed (HTTP ${getRes.status}).` };
      }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  const jsonBody = exportAllProgressJson(courses, progressByCourse, locale);
  const payload: Record<string, unknown> = {
    message: `chore(trivial): sync study progress (${new Date().toISOString()})`,
    content: utf8ToBase64(jsonBody),
    branch: config.branch || 'main'
  };
  if (sha) payload.sha = sha;

  try {
    const putRes = await fetch(baseUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload)
    });
    if (putRes.status === 409) {
      return {
        ok: false,
        conflict: true,
        error: 'Remote file changed since last sync (HTTP 409). Pull & preview first.'
      };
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
      sha: string;
      exportedAt?: string;
      progressByCourse: Record<string, CourseProgressState>;
      locale?: Locale;
    }
  | { ok: false; error: string };

export async function pullProgressFromGitHub(params: {
  config: GitHubSyncConfig;
  courses: CourseData[];
}): Promise<GitHubPullResult> {
  const { config, courses } = params;
  if (!config.owner || !config.repo || !config.token.trim()) {
    return { ok: false, error: 'GitHub owner, repo, and fine-grained token are required.' };
  }
  const url = `${buildContentsUrl(config)}?ref=${encodeURIComponent(config.branch || 'main')}`;
  try {
    const res = await fetch(url, { headers: buildHeaders(config.token) });
    if (res.status === 404) {
      return { ok: false, error: `File '${config.filePath}' not found in ${config.owner}/${config.repo}.` };
    }
    if (!res.ok) {
      return { ok: false, error: `GitHub GET failed (HTTP ${res.status}).` };
    }
    const meta = (await res.json()) as { sha?: string; content?: string };
    if (typeof meta.content !== 'string') {
      return { ok: false, error: 'Unexpected GitHub response (missing file content).' };
    }
    const decoded = base64ToUtf8(meta.content);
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
      sha: meta.sha || '',
      exportedAt,
      progressByCourse: parsed.progressByCourse,
      locale: parsed.locale
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
