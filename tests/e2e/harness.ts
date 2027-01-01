import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
};

export function resolveBrowserExe(): string {
  const override = process.env.EDGE_EXE || process.env.TRIVIAL_BROWSER_EXE;
  if (override && fs.existsSync(override)) return override;
  const pathDirs = (process.env.PATH ?? '').split(path.delimiter);
  for (const name of ['msedge', 'msedge.exe', 'chromium', 'chromium-browser', 'google-chrome', 'chrome', 'chrome.exe']) {
    for (const dir of pathDirs) {
      if (!dir) continue;
      const cand = path.join(dir, name);
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    }
  }
  const defaults = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  ];
  for (const cand of defaults) {
    if (fs.existsSync(cand)) return cand;
  }
  throw new Error('Could not locate Edge/Chrome executable. Set EDGE_EXE or TRIVIAL_BROWSER_EXE.');
}

export function startStaticServer(rootDir: string): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/') relPath = '/index.html';
      const fullPath = path.resolve(rootDir, '.' + relPath);
      if (!fullPath.startsWith(path.resolve(rootDir) + path.sep) || !fs.existsSync(fullPath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export type E2eResult = [string, boolean, string];

export class CdpClient {
  private ws: WebSocket;
  private msgId = 0;
  private pending = new Map<
    number,
    { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }
  >();
  consoleErrors: string[] = [];
  pageErrors: string[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      if (typeof msg.id === 'number') {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(`CDP error: ${JSON.stringify(msg.error)}`));
        } else {
          entry.resolve((msg.result as Record<string, unknown>) ?? {});
        }
        return;
      }
      const method = msg.method;
      const params = (msg.params as Record<string, unknown>) ?? {};
      if (method === 'Runtime.exceptionThrown') {
        const details = (params.exceptionDetails as Record<string, unknown>) ?? {};
        this.pageErrors.push(String(details.text ?? 'exception'));
      } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        const args = Array.isArray(params.args) ? params.args : [];
        const line = args
          .map((a) => {
            const o = a as Record<string, unknown>;
            return String(o.value ?? o.description ?? '');
          })
          .join(' ');
        this.consoleErrors.push(line);
      } else if (method === 'Log.entryAdded') {
        const entry = (params.entry as Record<string, unknown>) ?? {};
        if (entry.level === 'error') {
          this.consoleErrors.push(
            `[${String(entry.source ?? 'log')}] ${String(entry.text ?? 'error')}${
              entry.url ? ` (${String(entry.url)})` : ''
            }`
          );
        }
      }
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', (err) => reject(new Error(`WebSocket error: ${String(err)}`)), {
        once: true
      });
    });
    const client = new CdpClient(ws);
    await client.send('Runtime.enable');
    await client.send('Page.enable');
    await client.send('Log.enable');
    return client;
  }

  send(
    method: string,
    params: Record<string, unknown> = {},
    timeoutMs = 20_000
  ): Promise<Record<string, unknown>> {
    this.msgId += 1;
    const id = this.msgId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP call ${method} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs<T = unknown>(body: string): Promise<T> {
    const res = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${body} })()`,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`JS exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    const inner = res.result as Record<string, unknown> | undefined;
    return inner?.value as T;
  }

  close(): void {
    this.ws.close();
  }
}

export async function waitFor(cdp: CdpClient, jsCond: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await cdp.evalJs<boolean>(`return Boolean(${jsCond});`);
    if (ok) return;
    await sleep(150);
  }
  throw new Error(`Timed out waiting for condition: ${jsCond}`);
}
