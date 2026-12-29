/**
 * Headless Microsoft Edge / Chromium CDP E2E suite for Trivial's code-split PWA (`dist/`).
 * Runs purely on Node.js 22 built-in `node:http` and global `WebSocket` (zero extra deps).
 *
 * Usage:
 *   npm run test:e2e
 *   node tests/e2e.ts
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CdpClient,
  resolveBrowserExe,
  sleep,
  startStaticServer,
  type E2eResult
} from './e2e/harness.ts';
import { runCoreFlows } from './e2e/flowsCore.ts';
import { runPedagogyFlows } from './e2e/flowsPedagogy.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');

async function runSuite(baseUrl: string, wsUrl: string): Promise<E2eResult[]> {
  const results: E2eResult[] = [];
  const cdp = await CdpClient.connect(wsUrl);
  try {
    await runCoreFlows(cdp, baseUrl, results);
    await runPedagogyFlows(cdp, results);
  } catch (err) {
    if (cdp.pageErrors.length > 0 || cdp.consoleErrors.length > 0) {
      console.error('[DIAGNOSTIC] pageErrors:', cdp.pageErrors);
      console.error('[DIAGNOSTIC] consoleErrors:', cdp.consoleErrors);
    }
    throw err;
  } finally {
    cdp.close();
  }
  return results;
}

async function main(): Promise<number> {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.error('[FAIL] dist/index.html not found. Run `npm run build` first.');
    return 1;
  }

  const browserExe = resolveBrowserExe();
  const { server, baseUrl } = await startStaticServer(DIST_DIR);
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trivial_e2e_'));

  const browserArgs = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    'about:blank'
  ];
  if (process.env.CI === 'true') {
    browserArgs.unshift('--no-sandbox');
  }
  const browser = spawn(browserExe, browserArgs, { stdio: ['ignore', 'ignore', 'pipe'] });

  let wsUrl: string | null = null;
  try {
    const devToolsPort = await new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out waiting for DevTools port')), 15_000);
      let stderrBuf = '';
      browser.stderr.on('data', (chunk) => {
        stderrBuf += String(chunk);
        const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(stderrBuf);
        if (m) {
          clearTimeout(timeout);
          resolve(Number(m[1]));
        }
      });
      browser.once('exit', (code) => {
        clearTimeout(timeout);
        reject(new Error(`Browser exited early with code ${code}: ${stderrBuf}`));
      });
    });

    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      try {
        const resp = await fetch(`http://127.0.0.1:${devToolsPort}/json/list`);
        const targets = (await resp.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page?.webSocketDebuggerUrl) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {
        // Retry until ready
      }
      await sleep(200);
    }
    if (!wsUrl) throw new Error('Could not discover browser CDP WebSocket target.');

    const results = await runSuite(baseUrl, wsUrl);
    for (const [name, ok, detail] of results) {
      console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}: ${detail}`);
    }
    console.log(`\nSummary: ${results.filter(([, ok]) => ok).length}/${results.length} passed`);
    return results.every(([, ok]) => ok) ? 0 : 1;
  } finally {
    browser.kill();
    server.close();
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows temp handle race
    }
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`[FAIL] ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
    process.exit(1);
  });
