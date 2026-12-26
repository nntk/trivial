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

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  TrivialCompanionStore,
  getOrCreateCompanionToken,
  getTrivialHomeDir,
  handleMcpJsonRpc,
  type JsonRpcRequest
} from './mcp/core.ts';

const MAX_BODY_BYTES = 2_500_000;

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
      (u.hostname === 'localhost' || u.hostname === '127.0.0.1')
    ) {
      return true;
    }
    if (u.protocol === 'https:' && u.hostname.endsWith('.github.io')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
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
    'Content-Type, X-Trivial-Token, Authorization'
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

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

export function createCompanionServer(options?: {
  homeDir?: string;
  token?: string;
}): { server: http.Server; store: TrivialCompanionStore; token: string } {
  const homeDir = options?.homeDir || getTrivialHomeDir();
  const store = new TrivialCompanionStore(homeDir);
  const token = options?.token || getOrCreateCompanionToken(homeDir);

  const server = http.createServer(async (req, res) => {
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

    const supplied = extractToken(req);
    if (!supplied || supplied !== token) {
      sendJson(res, 401, { error: 'Invalid or missing X-Trivial-Token' });
      return;
    }

    try {
      if (req.method === 'PUT' && pathname === '/api/state') {
        const raw = await readBody(req);
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const snap = store.saveLiveState(parsed);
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

      if (req.method === 'POST' && pathname === '/mcp') {
        const raw = await readBody(req);
        const rpc = JSON.parse(raw) as JsonRpcRequest;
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
      sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  return { server, store, token };
}

const isMain = process.argv[1] && process.argv[1].endsWith('companion.ts');
if (isMain) {
  const port = Number(process.env.TRIVIAL_COMPANION_PORT || 4177);
  const { server, store, token } = createCompanionServer();
  server.listen(port, '127.0.0.1', () => {
    const addr = server.address() as AddressInfo;
    console.log(`[Trivial Companion] Listening on http://127.0.0.1:${addr.port}`);
    console.log(`[Trivial Companion] Snapshot dir: ${store.homeDir}`);
    console.log(`[Trivial Companion] Pairing token: ${token}`);
    console.log(`[Trivial Companion] MCP endpoint:  http://127.0.0.1:${addr.port}/mcp`);
  });
}
