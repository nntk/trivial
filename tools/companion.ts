/**
 * Localhost Companion server (`127.0.0.1:4177`) for Trivial:
 *   - Receives opt-in live state pushes & optional proof PNG from the browser tab
 *   - Serves staged MCP proof critiques back to the browser tab
 *   - Exposes Streamable HTTP MCP JSON-RPC 2.0 at `/mcp`
 *
 * Usage:
 *   npm run companion
 *   node tools/companion.ts
 */

import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  TrivialCompanionStore,
  getOrCreateCompanionToken,
  getTrivialHomeDir,
  handleMcpJsonRpc
} from './mcp/core.ts';

const MAX_BODY_BYTES = 2_500_000;
const HARD_ABORT_BODY_BYTES = MAX_BODY_BYTES * 4;
const AUTH_WINDOW_MS = 60_000;
const AUTH_MAX_FAILURES = 30;
const MAX_AUTH_RATE_LIMIT_BUCKETS = 256;
const ALLOWED_LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

class PayloadTooLargeError extends Error {
  constructor() {
    super('Payload too large');
    this.name = 'PayloadTooLargeError';
  }
}

export function isAllowedHost(hostHeader: string | undefined): boolean {
  if (!hostHeader || typeof hostHeader !== 'string') return false;
  try {
    const parsed = new URL(`http://${hostHeader.trim()}`);
    return ALLOWED_LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // Non-browser local CLI callers
  const extra = (process.env.TRIVIAL_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (extra.includes(origin)) return true;
  try {
    const u = new URL(origin);
    if (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      ALLOWED_LOOPBACK_HOSTS.has(u.hostname.toLowerCase())
    ) {
      return true;
    }
    // Intentionally allows any GitHub Pages origin (`https://*.github.io`) by default so forks
    // and other users hosting Trivial on their own GitHub Pages account can pair with the Local
    // Companion using their own local `X-Trivial-Token`. Set `TRIVIAL_ALLOWED_GITHUB_OWNERS`
    // (comma-separated GitHub usernames) to pin allowed Pages subdomains.
    if (u.protocol === 'https:' && u.hostname.endsWith('.github.io')) {
      const pinnedOwners = (process.env.TRIVIAL_ALLOWED_GITHUB_OWNERS || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (pinnedOwners.length > 0) {
        const ownerHost = u.hostname.toLowerCase();
        return pinnedOwners.some((owner) => ownerHost === `${owner}.github.io`);
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function buildAuthRateLimitKey(req: http.IncomingMessage): string {
  const remote = req.socket?.remoteAddress || 'local';
  const rawOrigin =
    typeof req.headers.origin === 'string' ? req.headers.origin.trim().toLowerCase() : '';
  return `${remote}|${rawOrigin || 'no-origin'}`;
}

function tokensEqual(supplied: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(supplied, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    let settled = false;
    let tooLarge = false;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      size += chunk.length;
      if (size > HARD_ABORT_BODY_BYTES) {
        settled = true;
        chunks.length = 0;
        req.destroy();
        reject(new PayloadTooLargeError());
        return;
      }
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0; // Drop buffered data immediately; drain remaining bytes so client receives clean HTTP 413
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (tooLarge) {
        reject(new PayloadTooLargeError());
        return;
      }
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function setCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse): void {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-Trivial-Token, Authorization, MCP-Protocol-Version, Mcp-Session-Id'
  );
  // Chromium Private Network Access (HTTPS GitHub Pages -> http://127.0.0.1)
  if (req.headers['access-control-request-private-network'] === 'true') {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
}

function extractToken(req: http.IncomingMessage): string {
  const h = req.headers['x-trivial-token'];
  if (typeof h === 'string' && h.trim()) return h.trim();
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>
): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...(extraHeaders || {})
  });
  res.end(JSON.stringify(body));
}

export function createCompanionServer(options?: {
  homeDir?: string;
  token?: string;
}): { server: http.Server; store: TrivialCompanionStore; token: string } {
  const homeDir = options?.homeDir || getTrivialHomeDir();
  const store = new TrivialCompanionStore(homeDir);
  const token = options?.token || getOrCreateCompanionToken(homeDir);
  const authFailureTimestamps = new Map<string, number[]>();

  const isAuthRateLimited = (key: string, now: number): boolean => {
    const existing = authFailureTimestamps.get(key);
    if (!existing || existing.length === 0) return false;
    const recent = existing.filter((ts) => now - ts < AUTH_WINDOW_MS);
    if (recent.length === 0) {
      authFailureTimestamps.delete(key);
      return false;
    }
    authFailureTimestamps.set(key, recent);
    return recent.length >= AUTH_MAX_FAILURES;
  };

  const recordAuthFailure = (key: string, now: number): void => {
    if (!authFailureTimestamps.has(key) && authFailureTimestamps.size >= MAX_AUTH_RATE_LIMIT_BUCKETS) {
      for (const [bucketKey, timestamps] of authFailureTimestamps.entries()) {
        if (timestamps.every((ts) => now - ts >= AUTH_WINDOW_MS)) {
          authFailureTimestamps.delete(bucketKey);
        }
      }
      if (authFailureTimestamps.size >= MAX_AUTH_RATE_LIMIT_BUCKETS) {
        const oldestKey = authFailureTimestamps.keys().next().value;
        if (oldestKey !== undefined) authFailureTimestamps.delete(oldestKey);
      }
    }
    const recent = (authFailureTimestamps.get(key) || []).filter(
      (ts) => now - ts < AUTH_WINDOW_MS
    );
    recent.push(now);
    authFailureTimestamps.set(key, recent);
  };

  const server = http.createServer(async (req, res) => {
    // Block DNS-rebinding attacks by verifying loopback Host header
    if (!isAllowedHost(req.headers.host)) {
      sendJson(res, 403, { error: 'Host not allowed' });
      return;
    }

    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
      sendJson(res, 403, { error: 'Origin not allowed' });
      return;
    }
    setCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { ok: true, version: 1 });
      return;
    }

    const clientKey = buildAuthRateLimitKey(req);
    const now = Date.now();
    if (isAuthRateLimited(clientKey, now)) {
      sendJson(
        res,
        429,
        { error: 'Too many authentication failures. Try again shortly.' },
        { 'Retry-After': '60' }
      );
      return;
    }

    const supplied = extractToken(req);
    if (!supplied || !tokensEqual(supplied, token)) {
      recordAuthFailure(clientKey, now);
      sendJson(res, 401, { error: 'Invalid or missing X-Trivial-Token' });
      return;
    }

    try {
      if (req.method === 'GET' && pathname === '/api/ping') {
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'PUT' && pathname === '/api/state') {
        const raw = await readBody(req);
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          sendJson(res, 400, { error: 'State payload must be a JSON object' });
          return;
        }
        const snap = store.saveLiveState(parsed as Record<string, unknown>);
        sendJson(res, 200, { ok: true, updatedAt: snap.updatedAt });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/critiques') {
        sendJson(res, 200, { critiques: store.readCritiques() });
        return;
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/critiques/')) {
        const id = decodeURIComponent(pathname.slice('/api/critiques/'.length));
        const deleted = store.deleteCritique(id);
        sendJson(res, deleted ? 200 : 404, { ok: deleted });
        return;
      }

      if (pathname === '/mcp') {
        if (req.method !== 'POST') {
          sendJson(
            res,
            405,
            { error: 'Method Not Allowed. Use POST for MCP JSON-RPC.' },
            { Allow: 'POST, OPTIONS' }
          );
          return;
        }
        const raw = await readBody(req);
        let rpc: unknown;
        try {
          rpc = JSON.parse(raw);
        } catch {
          sendJson(res, 400, {
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: 'Parse error' }
          });
          return;
        }
        const reply = handleMcpJsonRpc(rpc, store);
        if (!reply) {
          res.writeHead(202);
          res.end();
          return;
        }
        sendJson(res, 200, reply);
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      if (err instanceof PayloadTooLargeError) {
        sendJson(res, 413, { error: 'Payload too large' }, { Connection: 'close' });
        return;
      }
      sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;

  return { server, store, token };
}

const isMain = process.argv[1] && process.argv[1].endsWith('companion.ts');
if (isMain) {
  const port = Number(process.env.TRIVIAL_COMPANION_PORT || 4177);
  const { server, store, token } = createCompanionServer();
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[Trivial Companion] Port ${port} is already in use. Stop the existing companion or set TRIVIAL_COMPANION_PORT=<port>.`
      );
      process.exit(1);
    }
    console.error(`[Trivial Companion] Server error: ${err.message}`);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    const addr = server.address() as AddressInfo;
    console.log(`[Trivial Companion] Listening on http://127.0.0.1:${addr.port}`);
    console.log(`[Trivial Companion] Snapshot dir: ${store.homeDir}`);
    console.log(`[Trivial Companion] Pairing token: ${token}`);
    console.log(`[Trivial Companion] MCP endpoint:  http://127.0.0.1:${addr.port}/mcp`);
  });
}
