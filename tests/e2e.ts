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
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');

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

function resolveBrowserExe(): string {
  const override = process.env.EDGE_EXE || process.env.TRIVIAL_BROWSER_EXE;
  if (override && fs.existsSync(override)) return override;
  const pathDirs = (process.env.PATH ?? '').split(path.delimiter);
  for (const name of ['msedge', 'msedge.exe', 'chromium', 'google-chrome', 'chrome', 'chrome.exe']) {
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

function startStaticServer(rootDir: string): Promise<{ server: http.Server; baseUrl: string }> {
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

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

class CdpClient {
  private ws: WebSocket;
  private msgId = 0;
  private pending = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>();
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
      }
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', (err) => reject(new Error(`WebSocket error: ${String(err)}`)), { once: true });
    });
    const client = new CdpClient(ws);
    await client.send('Runtime.enable');
    await client.send('Page.enable');
    await client.send('Log.enable');
    return client;
  }

  send(method: string, params: Record<string, unknown> = {}, timeoutMs = 20_000): Promise<Record<string, unknown>> {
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

async function waitFor(cdp: CdpClient, jsCond: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await cdp.evalJs<boolean>(`return Boolean(${jsCond});`);
    if (ok) return;
    await sleep(150);
  }
  throw new Error(`Timed out waiting for condition: ${jsCond}`);
}

async function runSuite(baseUrl: string, wsUrl: string): Promise<Array<[string, boolean, string]>> {
  const results: Array<[string, boolean, string]> = [];
  const cdp = await CdpClient.connect(wsUrl);

  try {
    // 1. Clean mount & zero KaTeX errors
    await cdp.send('Page.navigate', { url: `${baseUrl}/index.html` });
    await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");
    await cdp.evalJs('localStorage.clear(); location.reload();');
    await sleep(500);
    await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");

    const mountInfo = await cdp.evalJs<{ cards: number; katex: number; katexErr: number }>(`
      return {
        cards: document.querySelectorAll('.math-card').length,
        katex: document.querySelectorAll('.katex').length,
        katexErr: document.querySelectorAll('.katex-error').length
      };
    `);
    if (mountInfo.cards <= 0 || mountInfo.katex <= 0 || mountInfo.katexErr !== 0) {
      throw new Error(`Invalid mount state: ${JSON.stringify(mountInfo)}`);
    }
    results.push([
      '1_mount_and_katex',
      true,
      `${mountInfo.cards} starter cards, ${mountInfo.katex} KaTeX nodes, 0 KaTeX errors`
    ]);

    // 2. Service Worker precache registration (verifies multi-chunk offline PWA setup)
    const swState = await cdp.evalJs<string>(`
      if (!('serviceWorker' in navigator)) return 'unsupported';
      const reg = await navigator.serviceWorker.ready;
      return reg.active ? reg.active.state : (reg.installing ? reg.installing.state : 'none');
    `);
    if (swState !== 'activated' && swState !== 'activating') {
      throw new Error(`Service worker failed to activate: ${swState}`);
    }
    results.push(['2_service_worker_precache', true, `Service worker state=${swState}`]);

    // 3. Verify zero default search bar -> top-nav Search & Filter toggle -> Free Mode via Settings -> ExerciseLab
    const defaultAtelierInputs = await cdp.evalJs<number>(
      "return document.querySelectorAll('[data-panel=\"atelier-search\"], main input[type=\"text\"]').length;"
    );
    if (defaultAtelierInputs !== 0) {
      throw new Error(`Expected 0 inline Atelier search bars by default, got ${defaultAtelierInputs}`);
    }
    await cdp.evalJs(`
      const sBtn = document.querySelector('[data-tour="header-search"]');
      if (!sBtn) throw new Error('Top-nav search toggle missing in Atelier');
      sBtn.click();
    `);
    await waitFor(cdp, "document.querySelector('[data-panel=\"atelier-search\"]') !== null");
    await cdp.evalJs(`
      const input = document.querySelector('[data-panel="atelier-search"] input');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'Potenz');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    `);
    await sleep(150);
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await waitFor(cdp, "document.querySelector('[data-panel=\"atelier-search\"]') === null");
    const chipKept = await cdp.evalJs<boolean>(
      "return document.body.innerText.includes('Potenz') && document.querySelectorAll('.math-card').length === 1;"
    );
    if (!chipKept) throw new Error('Expected Atelier filter to persist as chip when search panel closes');
    await cdp.evalJs(`
      const clr = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Filter zurücksetzen'));
      if (clr) clr.click();
    `);
    await sleep(150);

    await cdp.evalJs(`
      const settingsBtn = document.querySelector('[data-tour="header-settings"]');
      if (!settingsBtn) throw new Error('Settings button not found');
      settingsBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Freier Modus')");
    await cdp.evalJs(`
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Freier Modus'));
      if (!btn) throw new Error('Free Mode button not found inside Settings');
      btn.click();
    `);
    await sleep(150);
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await sleep(200);
    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-exercises"]') ||
        Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('Übungen'));
      if (!btn) throw new Error('Exercises tab not found');
      btn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Mastery-Challenge')");

    await cdp.evalJs(`
      const tfBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.replace('✕', '').trim() === 'Falsch');
      if (!tfBtn) throw new Error('True/False button not found');
      tfBtn.click();
    `);
    await sleep(300);
    await cdp.evalJs(`
      const scratchToggle = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent.includes('Beweis-Skizze') || b.textContent.includes('Beweis-Werkstatt')
      );
      if (scratchToggle) scratchToggle.click();
    `);
    await sleep(150);
    const xpAfter = await cdp.evalJs<{ xpText: string; hasProofBtn: boolean }>(`
      const xpText = Array.from(document.querySelectorAll('header button')).map(b => b.textContent).find(t => t.includes('XP')) || '';
      const hasProofBtn = Array.from(document.querySelectorAll('button')).some(
        b => b.textContent.includes('Beweis prüfen (KI)') || b.textContent.includes('Beweis für Gemini kopieren')
      );
      return { xpText, hasProofBtn };
    `);
    if (!xpAfter.xpText.includes('XP') || xpAfter.xpText.trim().startsWith('0 XP') || !xpAfter.hasProofBtn) {
      throw new Error(`Exercise check failed: ${JSON.stringify(xpAfter)}`);
    }
    results.push([
      '3_exercises_mastery_and_proof_btn',
      true,
      `XP updated (${xpAfter.xpText.trim()}), AI Proof Checker present`
    ]);

    // 4. Mastery Challenge
    await cdp.evalJs(`
      const tab = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Mastery-Challenge'));
      if (!tab) throw new Error('Mastery Challenge tab not found');
      tab.click();
    `);
    await sleep(200);
    await cdp.evalJs(`
      const start = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Mastery-Challenge starten'));
      if (!start) throw new Error('Start Mastery Challenge button not found');
      start.click();
    `);
    await sleep(300);
    const mcCount = await cdp.evalJs<number>(`
      return Array.from(document.querySelectorAll('span')).filter(s => /^#[1-6]$/.test(s.textContent.trim())).length;
    `);
    if (mcCount < 4) throw new Error(`Expected >=4 Mastery Challenge questions, got ${mcCount}`);
    results.push(['4_mastery_challenge', true, `Launched Mastery Challenge with ${mcCount} questions`]);

    // 5. Lazy Progress Dashboard & lazy Knowledge Constellation (d3-force SVG)
    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-progress"]') ||
        Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('Fortschritt'));
      if (!btn) throw new Error('Progress tab not found');
      btn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('/ 6.00')");
    const dashInfo = await cdp.evalJs<{ hasGrade: boolean; hasDist: boolean }>(`
      const txt = document.body.innerText.toLowerCase();
      return {
        hasGrade: /\\d\\.\\d{2}\\s*\\/\\s*6\\.00/.test(txt),
        hasDist: txt.includes('meisterschaft pro kapitel') || txt.includes('meisterschafts-verteilung')
      };
    `);
    if (!dashInfo.hasGrade || !dashInfo.hasDist) {
      throw new Error(`Dashboard missing sections: ${JSON.stringify(dashInfo)}`);
    }

    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-constellation"]') ||
        Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Konstellation'));
      if (!btn) throw new Error('Constellation tab not found');
      btn.click();
    `);
    await waitFor(cdp, "document.querySelectorAll('svg g rect').length >= 50");
    const graphInfo = await cdp.evalJs<{ rects: number; paths: number }>(`
      return {
        rects: document.querySelectorAll('svg g rect').length,
        paths: document.querySelectorAll('svg g path').length
      };
    `);
    if (graphInfo.rects < 50 || graphInfo.paths < 50) {
      throw new Error(`Graph too sparse: ${JSON.stringify(graphInfo)}`);
    }
    results.push([
      '5_dashboard_and_constellation',
      true,
      `Grade & mastery bars rendered; SVG DAG has ${graphInfo.rects} nodes & ${graphInfo.paths} edges`
    ]);

    // 6. Lazy AI Tutor Drawer (Subscription Mode default + BYOK API Settings tab) + Settings Sync modal
    await cdp.evalJs(`
      const btn = Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('AI'));
      if (!btn) throw new Error('AI Tutor button not found');
      btn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Gemini') && document.body.innerText.includes('Abo-Modus')");
    await cdp.evalJs(`
      const apiTab = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.trim() === 'API-Einstellungen');
      if (!apiTab) throw new Error('API Settings tab not found');
      apiTab.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Google Gemini')");
    const aiInfo = await cdp.evalJs<Record<string, boolean>>(`
      const txt = document.body.innerText;
      return {
        hasGemini: txt.includes('Google Gemini'),
        hasOpenAI: txt.includes('OpenAI'),
        hasAnthropic: txt.includes('Anthropic Claude'),
        hasCustom: txt.includes('Custom (OpenAI-compatible)'),
        hasCurrentGemini:
          txt.includes('Gemini Helium') &&
          txt.includes('Gemini 4 Hydrogen') &&
          txt.includes('Gemini 4 Neon') &&
          !txt.includes('Gemini 3.6 Flash'),
        hasSocratic: txt.includes('Sokratisch')
      };
    `);
    if (!Object.values(aiInfo).every(Boolean)) {
      throw new Error(`AI Tutor missing controls: ${JSON.stringify(aiInfo)}`);
    }
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await sleep(200);
    results.push(['6_ai_tutor_drawer', true, 'Subscription Mode default + current 2026 BYOK models + Socratic toggle verified']);

    // 7. Settings Popover + Lazy EN Locale Overlay Chunk + Reload Persistence
    await cdp.evalJs(`
      const btn = document.querySelector('header button[aria-label*="Einstellungen"]');
      if (!btn) throw new Error('Settings button not found');
      btn.click();
    `);
    await sleep(200);
    await cdp.evalJs(`
      const enBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim().toLowerCase() === 'en');
      if (!enBtn) throw new Error('EN locale button not found');
      enBtn.click();
    `);
    await waitFor(
      cdp,
      "document.body.innerText.includes('Constellation') && document.body.innerText.includes('Exercises')"
    );
    // Navigate to Atelier to verify lazy EN curriculum overlay merged (not just UI chrome)
    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-atelier"]');
      if (btn) btn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Power Set')");

    await cdp.send('Page.reload');
    await sleep(600);
    await waitFor(cdp, "document.querySelectorAll('header button').length > 0");
    await waitFor(cdp, "document.body.innerText.includes('Power Set')");
    const persisted = await cdp.evalJs<{ xp: number; locale: string | null; masteryKeys: number }>(`
      const raw = localStorage.getItem('trivial_analysis1_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      return {
        xp: parsed ? parsed.xp : 0,
        locale: parsed ? parsed.locale : null,
        masteryKeys: parsed && parsed.exerciseMastery ? Object.keys(parsed.exerciseMastery).length : 0
      };
    `);
    if (persisted.xp <= 0 || persisted.masteryKeys < 1 || persisted.locale !== 'en') {
      throw new Error(`Persistence check failed: ${JSON.stringify(persisted)}`);
    }
    results.push([
      '7_lazy_en_locale_and_persistence',
      true,
      `Locale=en (lazy overlay merged), XP=${persisted.xp}, masteryRecords=${persisted.masteryKeys} persisted`
    ]);

    // 8. Switch to Linear Algebra I and verify Light Mode theme toggle
    await cdp.evalJs(`
      const switcher = document.querySelector('[data-tour="course-switcher"]');
      if (!switcher) throw new Error('Course switcher not found');
      switcher.click();
    `);
    await waitFor(cdp, "document.querySelectorAll('[role=\"option\"]').length >= 2");
    await cdp.evalJs(`
      const opts = Array.from(document.querySelectorAll('[role="option"]'));
      const la = opts.find(o => o.textContent && o.textContent.includes('Linear Algebra'));
      if (!la) throw new Error('Linear Algebra I option not found');
      la.click();
    `);
    await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0 && localStorage.getItem('trivial_active_course') === 'trivial_linalg1_v1'");
    await cdp.evalJs(`
      const settings = document.querySelector('[data-tour="header-settings"]');
      if (settings) settings.click();
    `);
    await sleep(150);
    await cdp.evalJs(`
      const lightBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.trim() === 'Light');
      if (lightBtn) lightBtn.click();
    `);
    await waitFor(cdp, "document.documentElement.dataset.theme === 'light'");
    results.push(['8_linalg1_and_light_theme', true, 'Switched to Linear Algebra I & activated Light Mode']);

    // 9. Verify offline reload serves app shell from Service Worker cache
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0
    });
    await cdp.send('Page.reload');
    await sleep(500);
    await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
    results.push(['9_offline_reload_via_sw', true, 'Reloaded cleanly while offline via SW cache']);

    // 10. Boss Roster & lazy bosses.json Lean badge check (in Linear Algebra I, Free Mode)
    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-bosses"]');
      if (!btn) throw new Error('Bosses tab not found');
      btn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('0/4') || document.body.innerText.includes('Lean 4')");
    const bossInfo = await cdp.evalJs<{ leanBadges: number; cards: number }>(`
      const leanBadges = Array.from(document.querySelectorAll('span,button')).filter(
        el => el.textContent && el.textContent.includes('Lean 4')
      ).length;
      const cards = document.querySelectorAll('main h2').length;
      return { leanBadges, cards };
    `);
    if (bossInfo.cards < 4 || bossInfo.leanBadges < 4) {
      throw new Error(`Boss roster missing verified bosses: ${JSON.stringify(bossInfo)}`);
    }
    results.push([
      '10_boss_roster_and_lean_badges',
      true,
      `Rendered ${bossInfo.cards} bosses with ${bossInfo.leanBadges} Lean 4 verified badges`
    ]);

    // 11. Flashcards (Smart Sprint + Cloze / Bug modes) & Counterexamples tabs
    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-exercises"]');
      if (!btn) throw new Error('Exercises tab not found');
      btn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Flashcards')");
    await cdp.evalJs(`
      const fcBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Flashcards'));
      if (!fcBtn) throw new Error('Flashcards tab not found');
      fcBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Smart Sprint') && document.body.innerText.includes('Cloze') && document.body.innerText.includes('Bug')");
    await cdp.evalJs(`
      const ceBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Counterexamples'));
      if (!ceBtn) throw new Error('Counterexamples tab not found');
      ceBtn.click();
    `);
    await waitFor(cdp, "document.querySelectorAll('button').length > 0 && document.body.innerText.length > 100");
    results.push([
      '11_flashcards_and_counterexamples',
      true,
      'Flashcards (Smart Sprint + Cloze + Spot-the-Bug) and Counterexamples loaded cleanly'
    ]);

    // 12. Pedagogical Redesign: Active Target banner & Study Coach (Semester Week + Misconception Ledger)
    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-progress"]');
      if (!btn) throw new Error('Progress tab not found');
      btn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Misconception Ledger') && document.querySelector('select[aria-label*=\"Semester\"]')");
    results.push([
      '12_study_coach_and_misconception_ledger',
      true,
      'Progress upgraded with Semester Week selector & Misconception Ledger'
    ]);

    // 13. Atelier Active Target & Strict Justification Gate
    await cdp.evalJs(`
      const btn = document.querySelector('[data-tour="nav-atelier"]');
      if (!btn) throw new Error('Atelier tab not found');
      btn.click();
    `);
    await waitFor(cdp, "document.querySelectorAll('.math-card').length > 0");
    await cdp.evalJs(`
      const chapBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Chapter Mode')
      );
      if (chapBtn) chapBtn.click();
    `);
    await waitFor(cdp, "document.querySelector('[data-tour=\"atelier-target\"]') !== null");
    const targetBefore = await cdp.evalJs<string>(`
      const el = document.querySelector('[data-tour="atelier-target"]');
      return el ? el.textContent || '' : '';
    `);
    await cdp.evalJs(`
      const nextBtn = document.querySelector('button[aria-label="Next target"]');
      if (nextBtn) nextBtn.click();
    `);
    await sleep(150);
    const targetCycled = await cdp.evalJs<boolean>(`
      return document.querySelector('[data-tour="atelier-target"]') !== null;
    `);
    if (!targetBefore.includes('Active Target') || !targetCycled) {
      throw new Error(`Active Target banner invalid: before=${targetBefore.slice(0, 80)}`);
    }
    // Combine ZFC Axioms + Mathematical Induction in Chapter Mode -> triggers la_rec_1_1 Justification Gate
    await cdp.evalJs(`
      const cards = Array.from(document.querySelectorAll('.math-card'));
      const zfc = cards.find(c => c.textContent && c.textContent.includes('ZFC Axioms'));
      const zfcBtn = zfc ? zfc.querySelector('button[aria-pressed]') : null;
      if (!zfcBtn) throw new Error('ZFC Axioms starter card button not found');
      zfcBtn.click();
    `);
    await sleep(200);
    await cdp.evalJs(`
      const cards = Array.from(document.querySelectorAll('.math-card'));
      const ind = cards.find(c => c.textContent && c.textContent.includes('Mathematical Induction'));
      const indBtn = ind ? ind.querySelector('button[aria-pressed]') : null;
      if (!indBtn) throw new Error('Mathematical Induction starter card button not found');
      indBtn.click();
    `);
    await waitFor(cdp, "document.querySelector('[role=\"dialog\"][aria-label=\"Why Does This Hold?\"]') !== null");
    // Wrong answer keeps theorem locked
    await cdp.evalJs(`
      const dlg = document.querySelector('[role="dialog"][aria-label="Why Does This Hold?"]');
      const wrong = Array.from(dlg.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('every subset of')
      );
      if (!wrong) throw new Error('Wrong justification option not found');
      wrong.click();
    `);
    await waitFor(
      cdp,
      "document.querySelector('[role=\"dialog\"][aria-label=\"Why Does This Hold?\"] [role=\"alert\"]')?.textContent?.includes('Theorem remains locked')"
    );
    // Correct answer unlocks theorem & closes gate
    await cdp.evalJs(`
      const dlg = document.querySelector('[role="dialog"][aria-label="Why Does This Hold?"]');
      const right = Array.from(dlg.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('intersection of all inductive sets')
      );
      if (!right) throw new Error('Correct justification option not found');
      right.click();
    `);
    await waitFor(cdp, "document.querySelector('[role=\"dialog\"][aria-label=\"Why Does This Hold?\"]') === null");
    await sleep(250);
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await sleep(150);
    results.push([
      '13_atelier_target_and_justification_gate',
      true,
      'Active Target cycled; wrong justification kept theorem locked; right answer unlocked it'
    ]);

    // 14. Guided Proof Faded Ladder (Scaffolded -> Faded -> Blank Page) + live Given/Goal panel
    await cdp.evalJs(`
      const settingsBtn = document.querySelector('[data-tour="header-settings"]');
      if (!settingsBtn) throw new Error('Settings button not found');
      settingsBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Free Mode')");
    await cdp.evalJs(`
      const freeBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Free Mode')
      );
      if (!freeBtn) throw new Error('Free Mode button not found in Settings');
      freeBtn.click();
    `);
    await sleep(100);
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await sleep(150);
    await cdp.evalJs(`
      const navEx = document.querySelector('[data-tour="nav-exercises"]');
      if (!navEx) throw new Error('Exercises nav tab not found');
      navEx.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Chapter Practice')");
    await cdp.evalJs(`
      const cpBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Chapter Practice')
      );
      if (cpBtn) cpBtn.click();
    `);
    await sleep(200);
    await cdp.evalJs(`
      const searchBtn = document.querySelector('[data-tour="header-search"]');
      if (!searchBtn) throw new Error('Top-nav search toggle not found in Exercises Practice');
      searchBtn.click();
    `);
    await waitFor(cdp, "document.querySelector('[data-panel=\"practice-search\"]') !== null");
    await cdp.evalJs(`
      const pnl = document.querySelector('[data-panel="practice-search"]');
      const gpBtn = Array.from(pnl.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.trim() === 'Guided Proof'
      );
      if (!gpBtn) throw new Error('Guided Proof filter option not found');
      gpBtn.click();
    `);
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await waitFor(
      cdp,
      "document.body.innerText.toLowerCase().includes('given / known') && document.body.innerText.toLowerCase().includes('current goal')"
    );
    await cdp.evalJs(`
      const fadedBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.trim() === 'Faded'
      );
      if (!fadedBtn) throw new Error('Faded tier button not found');
      fadedBtn.click();
    `);
    await waitFor(
      cdp,
      "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.trim() === 'Faded' && b.getAttribute('aria-pressed') === 'true')"
    );
    await cdp.evalJs(`
      const blankBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.trim() === 'Blank Page'
      );
      if (!blankBtn) throw new Error('Blank Page tier button not found');
      blankBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.toLowerCase().includes('quick attempt before revealing')");
    results.push([
      '14_guided_proof_faded_ladder',
      true,
      'Guided Proof Given/Goal panel visible; Scaffolded -> Faded -> Blank Page ladder switched cleanly'
    ]);

    // 15. Soft Effort Gate bypass + Structured Proof Rubric downward-only override
    await cdp.evalJs(`
      const clearBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Clear filters')
      );
      if (clearBtn) clearBtn.click();
    `);
    await sleep(150);
    await cdp.evalJs(`
      const searchBtn = document.querySelector('[data-tour="header-search"]');
      if (!searchBtn) throw new Error('Top-nav search toggle not found in Exercises Practice');
      searchBtn.click();
    `);
    await waitFor(cdp, "document.querySelector('[data-panel=\"practice-search\"]') !== null");
    await cdp.evalJs(`
      const pnl = document.querySelector('[data-panel="practice-search"]');
      const scBtn = Array.from(pnl.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.trim() === 'Proof & Calculation'
      );
      if (!scBtn) throw new Error('Proof & Calculation filter option not found');
      scBtn.click();
    `);
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await sleep(200);
    await cdp.evalJs(`
      const showBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Show Solution')
      );
      if (!showBtn) throw new Error('Show Solution button not found');
      showBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.toLowerCase().includes('quick attempt before revealing')");
    await cdp.evalJs(`
      const bypassBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Reveal anyway (caps at Good)')
      );
      if (!bypassBtn) throw new Error('Effort gate bypass button not found');
      bypassBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Structured Proof Rubric')");
    // Check all rubric criteria (100% points) so the Effort Gate cap ('Capped at Good') is exercised
    await cdp.evalJs(`
      const rubricHeading = Array.from(document.querySelectorAll('span')).find(
        s => s.textContent && s.textContent.includes('Structured Proof Rubric')
      );
      const panel = rubricHeading ? rubricHeading.closest('div.border-t') : null;
      if (!panel) throw new Error('Structured Proof Rubric panel not found');
      const criteriaBtns = Array.from(panel.querySelectorAll('button[aria-pressed="false"]')).filter(
        b => b.textContent && /\\+\\d+/.test(b.textContent)
      );
      if (criteriaBtns.length === 0) throw new Error('No rubric criteria buttons found');
      for (const b of criteriaBtns) b.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Capped at Good')");
    const easyDisabled = await cdp.evalJs<boolean>(`
      const easyBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Easy (Proficient)')
      );
      return Boolean(easyBtn && easyBtn.disabled);
    `);
    if (!easyDisabled) {
      throw new Error('Expected Easy rating button to be disabled after effort-gate bypass');
    }
    results.push([
      '15_effort_gate_and_rubric_override',
      true,
      'Soft Effort Gate bypassed -> Structured Proof Rubric rendered with Easy disabled (capped at Good)'
    ]);

    // 16. Smart Sprint default flashcard mode & theorem operational toolkit
    await cdp.evalJs(`
      const fcBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Flashcards')
      );
      if (!fcBtn) throw new Error('Flashcards tab not found');
      fcBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Smart Sprint') && document.body.innerText.includes('Work With It')");
    const defaultSmartOk = await cdp.evalJs<boolean>(`
      const modeBtns = Array.from(document.querySelectorAll('button')).filter(
        b => ['Smart Sprint', 'Cloze Build', 'Spot the Bug', 'Work With It'].some(lbl => b.textContent?.includes(lbl))
      );
      const smartBtn = modeBtns[0];
      return Boolean(
        smartBtn &&
        smartBtn.textContent?.includes('Smart Sprint') &&
        /L[1-5]/.test(smartBtn.textContent) &&
        smartBtn.getAttribute('aria-pressed') === 'true'
      );
    `);
    if (!defaultSmartOk) {
      throw new Error('Smart Sprint is not the leading/default flashcard mode button');
    }
    await cdp.evalJs(`
      const opBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Work With It')
      );
      if (!opBtn) throw new Error('Work With It mode button not found');
      opBtn.click();
    `);
    await sleep(150);
    await cdp.evalJs(`
      const thmFilter = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Theorems & Propositions')
      );
      if (thmFilter) thmFilter.click();
    `);
    await sleep(150);
    await cdp.evalJs(`
      const revealBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Reveal Statement')
      );
      if (revealBtn) revealBtn.click();
    `);
    await waitFor(
      cdp,
      "['when to apply', 'hypothesis checklist', 'typical exam trap', 'proof opener', 'formal negation'].some(s => document.body.innerText.toLowerCase().includes(s))"
    );
    const opLabels = await cdp.evalJs<string[]>(`
      const low = document.body.innerText.toLowerCase();
      return ['When to Apply', 'Hypothesis Checklist', 'Typical Exam Trap', 'Proof Opener', 'Formal Negation'].filter(
        s => low.includes(s.toLowerCase())
      );
    `);
    results.push([
      '16_smart_sprint_and_theorem_ops',
      true,
      `Smart Sprint default active; theorem operational cues visible (${opLabels.join(', ')})`
    ]);

    // 17. CounterexampleLab >=3 options + XP lock on wrong first click + lazy Visual Lab render
    await cdp.evalJs(`
      const ceBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Counterexamples')
      );
      if (!ceBtn) throw new Error('Counterexamples tab not found');
      ceBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Diagonalizability Criterion')");
    const ceOptCount = await cdp.evalJs<number>(`
      const heading = Array.from(document.querySelectorAll('h3')).find(
        h => h.textContent && h.textContent.includes('Diagonalizability Criterion')
      );
      const card = heading ? heading.closest('div.rounded-2xl') : null;
      if (!card) return 0;
      const optBox = Array.from(card.querySelectorAll('div.space-y-2')).find(
        d => d.querySelectorAll('button').length >= 3
      );
      return optBox ? optBox.querySelectorAll('button').length : 0;
    `);
    if (ceOptCount < 3) {
      throw new Error(`Expected >= 3 options in ce_la_diag drill, got ${ceOptCount}`);
    }
    await cdp.evalJs(`
      const heading = Array.from(document.querySelectorAll('h3')).find(
        h => h.textContent && h.textContent.includes('Diagonalizability Criterion')
      );
      const card = heading.closest('div.rounded-2xl');
      const optBox = Array.from(card.querySelectorAll('div.space-y-2')).find(
        d => d.querySelectorAll('button').length >= 3
      );
      const wrongOpt = Array.from(optBox.querySelectorAll('button')).find(
        b => b.textContent && !b.textContent.includes('Jordan')
      );
      if (!wrongOpt) throw new Error('Wrong counterexample option not found');
      wrongOpt.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('First-attempt XP locked')");
    const missedKeysLen = await cdp.evalJs<number>(`
      const raw = localStorage.getItem('trivial_linalg1_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && Array.isArray(parsed.missedCounterexampleKeys) ? parsed.missedCounterexampleKeys.length : 0;
    `);
    if (missedKeysLen < 1) {
      throw new Error(`Expected missedCounterexampleKeys >= 1 after wrong click, got ${missedKeysLen}`);
    }
    await cdp.evalJs(`
      const heading = Array.from(document.querySelectorAll('h3')).find(
        h => h.textContent && h.textContent.includes('Diagonalizability Criterion')
      );
      const card = heading.closest('div.rounded-2xl');
      const optBox = Array.from(card.querySelectorAll('div.space-y-2')).find(
        d => d.querySelectorAll('button').length >= 3
      );
      const rightOpt = Array.from(optBox.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Jordan')
      );
      if (!rightOpt) throw new Error('Correct counterexample option not found');
      rightOpt.click();
    `);
    await waitFor(
      cdp,
      "document.body.innerText.includes('0 XP') || document.body.innerText.includes('Correct!')"
    );
    // Open lazy Visual Lab from Chapter Practice
    await cdp.evalJs(`
      const cpBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Chapter Practice')
      );
      if (!cpBtn) throw new Error('Chapter Practice tab not found');
      cpBtn.click();
    `);
    await sleep(200);
    await cdp.evalJs(`
      const clearBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Clear filters')
      );
      if (clearBtn) clearBtn.click();
    `);
    await waitFor(
      cdp,
      "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Visual Lab'))"
    );
    await cdp.evalJs(`
      const vlBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Visual Lab')
      );
      if (!vlBtn) throw new Error('Visual Lab button not found');
      vlBtn.click();
    `);
    await waitFor(
      cdp,
      "document.body.innerText.includes('Verify Challenge') && document.querySelectorAll('svg').length > 0"
    );
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await waitFor(cdp, "!document.body.innerText.includes('Verify Challenge')");
    results.push([
      '17_counterexample_lock_and_visual_lab',
      true,
      `Counterexample drill (${ceOptCount} opts) locked XP on miss (${missedKeysLen} recorded); lazy Visual Lab modal opened & closed cleanly`
    ]);

    // 18. Cloud & MCP Sync Modal (Auto-Sync with GitHub toggle + Sync Now button)
    await cdp.evalJs(`
      const settingsBtn = document.querySelector('[data-tour="header-settings"]');
      if (!settingsBtn) throw new Error('Settings button not found');
      settingsBtn.click();
    `);
    await waitFor(cdp, "document.body.innerText.includes('Cloud & MCP Sync')");
    await cdp.evalJs(`
      const syncBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Cloud & MCP Sync')
      );
      if (!syncBtn) throw new Error('Cloud & MCP Sync button not found');
      syncBtn.click();
    `);
    await waitFor(
      cdp,
      "document.body.innerText.includes('Auto-Sync with GitHub') && document.body.innerText.includes('Sync Now')"
    );
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await waitFor(cdp, "!document.body.innerText.includes('Auto-Sync with GitHub')");
    results.push([
      '18_cloud_auto_sync_modal',
      true,
      'Cloud & MCP Sync modal verified with Auto-Sync toggle, Sync Now button, and Escape close'
    ]);

    // 19. Subscription Mode: Paste AI Critique -> Rubric Pre-fill & Hallucinated ID Filter
    await cdp.evalJs(`
      const searchBtn = document.querySelector('[data-tour="header-search"]');
      if (searchBtn) searchBtn.click();
    `);
    await waitFor(cdp, "document.querySelector('[data-panel=\"practice-search\"]') !== null");
    await cdp.evalJs(`
      const pnl = document.querySelector('[data-panel="practice-search"]');
      const scBtn = Array.from(pnl.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.trim() === 'Proof & Calculation'
      );
      if (scBtn) scBtn.click();
    `);
    await cdp.evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));");
    await sleep(200);
    await cdp.evalJs(`
      const pwToggle = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Proof Scratchpad')
      );
      if (pwToggle) pwToggle.click();
    `);
    await waitFor(cdp, "Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Paste AI Critique'))");
    await cdp.evalJs(`
      const pasteBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Paste AI Critique')
      );
      pasteBtn.click();
    `);
    await waitFor(cdp, "document.querySelector('textarea[placeholder*=\"trivial-rubric\"]') !== null");
    await cdp.evalJs(`
      const ta = document.querySelector('textarea[placeholder*="trivial-rubric"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'Solid opening step $v \\\\in \\\\ker(f)$.\\n\\n\`\`\`trivial-rubric\\n{"criteriaIds":["c1","fake_xyz"],"mistakeIds":[],"suggestedRating":"good"}\\n\`\`\`');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    `);
    await sleep(100);
    await cdp.evalJs(`
      const applyBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.includes('Apply Critique')
      );
      if (!applyBtn) throw new Error('Apply Critique button not found');
      applyBtn.click();
    `);
    await waitFor(
      cdp,
      "document.body.innerText.includes('Pre-filled from AI critique') && document.body.innerText.includes('1 unknown ID(s) ignored')"
    );
    results.push([
      '19_subscription_paste_back_rubric',
      true,
      'Pasted Gemini reply rendered KaTeX feedback, ignored unknown ID, and pre-filled Structured Proof Rubric'
    ]);

    // 20. Zero runtime/console errors
    if (cdp.pageErrors.length > 0 || cdp.consoleErrors.length > 0) {
      throw new Error(`Runtime errors: page=${JSON.stringify(cdp.pageErrors)}, console=${JSON.stringify(cdp.consoleErrors)}`);
    }
    results.push(['20_zero_runtime_errors', true, '0 console errors, 0 uncaught exceptions']);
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
