/**
 * Automated test for Trivial's Local Companion (`tools/companion.ts`) and
 * standalone stdio MCP server (`tools/mcp-server.ts`).
 *
 * Usage:
 *   node tests/mcp.test.ts
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createCompanionServer, isAllowedHost, isAllowedOrigin } from '../tools/companion.ts';

async function main() {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'trivial_mcp_test_'));
  const token = 'test_token_0123456789abcdef0123456789';
  const { server } = createCompanionServer({ homeDir: tmpHome, token });

  try {
    // 1. Origin & Host allowlists (https://*.github.io intentionally allowed for forks/other users)
    assert.equal(isAllowedOrigin('https://alice.github.io'), true);
    assert.equal(isAllowedOrigin('http://localhost:5173'), true);
    assert.equal(isAllowedOrigin('http://127.0.0.1:4177'), true);
    assert.equal(isAllowedOrigin('http://[::1]:5173'), true);
    assert.equal(isAllowedOrigin('https://evil.example.com'), false);

    assert.equal(isAllowedHost('127.0.0.1:4177'), true);
    assert.equal(isAllowedHost('localhost:4177'), true);
    assert.equal(isAllowedHost('[::1]:4177'), true);
    assert.equal(isAllowedHost('evil.example.com:4177'), false);
    assert.equal(isAllowedHost(undefined), false);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    // 2. Health check, authenticated /api/ping, DNS-rebinding Host rejection, & PNA preflight
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);

    const pingUnauth = await fetch(`${base}/api/ping`);
    assert.equal(pingUnauth.status, 401);
    const pingAuth = await fetch(`${base}/api/ping`, {
      headers: { 'X-Trivial-Token': token }
    });
    assert.equal(pingAuth.status, 200);
    assert.deepEqual(await pingAuth.json(), { ok: true });

    const rebindStatus = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port, path: '/health', method: 'GET', headers: { Host: 'evil.com:4177' } },
        (res) => {
          res.resume();
          resolve(res.statusCode || 0);
        }
      );
      req.on('error', reject);
      req.end();
    });
    assert.equal(rebindStatus, 403);

    const optRes = await fetch(`${base}/api/state`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://alice.github.io',
        'Access-Control-Request-Private-Network': 'true'
      }
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('access-control-allow-private-network'), 'true');
    assert.equal(optRes.headers.get('access-control-allow-origin'), 'https://alice.github.io');
    assert.equal(
      optRes.headers.get('access-control-allow-headers')?.includes('MCP-Protocol-Version'),
      true
    );

    // 3. Unauthorized rejected & HTTP 405 on GET /mcp & HTTP 413 on oversized body
    const unauth = await fetch(`${base}/api/critiques`);
    assert.equal(unauth.status, 401);

    const getMcp = await fetch(`${base}/mcp`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(getMcp.status, 405);

    const hugeRes = await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify({ activeDraftText: 'x'.repeat(2_600_000) })
    });
    assert.equal(hugeRes.status, 413);

    // 4. Push live state + minimal 1x1 PNG, then verify WebP validation & stale image cleanup
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
    const putRes = await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify({
        updatedAt: Date.now(),
        activeCourseId: 'trivial_linalg1_v1',
        locale: 'en',
        view: 'exercises',
        activeExerciseId: 'la_ex_2a_6',
        activeDraftText: 'Let v, w in ker(f).',
        proofImageDataUrl: tinyPng,
        progressByCourse: {
          trivial_linalg1_v1: {
            unlockedIds: [],
            defeatedBossIds: [],
            solvedExerciseIds: [],
            sandboxMode: false,
            exerciseMastery: {},
            xp: 90,
            comboStreak: 1,
            bestCombo: 1,
            dailyActivity: {},
            examHistory: []
          }
        }
      })
    });
    assert.equal(putRes.status, 200);
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.png')), true);

    // Fake WebP payload (missing RIFF...WEBP magic bytes) must NOT be saved and cleans up stale PNG
    const fakeWebp = `data:image/webp;base64,${Buffer.from('NOT_A_REAL_WEBP_HEADER').toString('base64')}`;
    const putFakeWebp = await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify({
        updatedAt: Date.now(),
        activeCourseId: 'trivial_linalg1_v1',
        locale: 'en',
        view: 'exercises',
        activeExerciseId: 'la_ex_2a_6',
        activeDraftText: 'Let v, w in ker(f).',
        proofImageDataUrl: fakeWebp,
        progressByCourse: {
          trivial_linalg1_v1: {
            unlockedIds: [],
            defeatedBossIds: [],
            solvedExerciseIds: [],
            sandboxMode: false,
            exerciseMastery: {},
            xp: 90,
            comboStreak: 1,
            bestCombo: 1,
            dailyActivity: {},
            examHistory: []
          }
        }
      })
    });
    assert.equal(putFakeWebp.status, 200);
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.webp')), false);
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.png')), false);

    // Valid WebP magic header is accepted, then replaced cleanly by PNG (no stale .webp left behind)
    const validWebpBuf = Buffer.from('52494646100000005745425056503820', 'hex');
    const validWebp = `data:image/webp;base64,${validWebpBuf.toString('base64')}`;
    await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify({
        updatedAt: Date.now(),
        activeCourseId: 'trivial_linalg1_v1',
        locale: 'en',
        view: 'exercises',
        activeExerciseId: 'la_ex_2a_6',
        activeDraftText: 'Let v, w in ker(f).',
        proofImageDataUrl: validWebp,
        progressByCourse: {
          trivial_linalg1_v1: {
            unlockedIds: [],
            defeatedBossIds: [],
            solvedExerciseIds: [],
            sandboxMode: false,
            exerciseMastery: {},
            xp: 90,
            comboStreak: 1,
            bestCombo: 1,
            dailyActivity: {},
            examHistory: []
          }
        }
      })
    });
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.webp')), true);

    await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify({
        updatedAt: Date.now(),
        activeCourseId: 'trivial_linalg1_v1',
        locale: 'en',
        view: 'exercises',
        activeExerciseId: 'la_ex_2a_6',
        activeDraftText: 'Let v, w in ker(f).',
        proofImageDataUrl: tinyPng,
        progressByCourse: {
          trivial_linalg1_v1: {
            unlockedIds: [],
            defeatedBossIds: [],
            solvedExerciseIds: [],
            sandboxMode: false,
            exerciseMastery: {},
            xp: 90,
            comboStreak: 1,
            bestCombo: 1,
            dailyActivity: {},
            examHistory: []
          }
        }
      })
    });
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.png')), true);
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.webp')), false);

    // 5. Streamable HTTP /mcp JSON-RPC compliance (-32700, -32600, -32602, notifications) + tool calls
    const badJsonRes = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: '{not-json'
    });
    assert.equal(badJsonRes.status, 400);
    const badJson = (await badJsonRes.json()) as { error?: { code: number } };
    assert.equal(badJson.error?.code, -32700);

    const badReqRes = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: '1.0', id: 9, method: 'ping' })
    });
    const badReq = (await badReqRes.json()) as { error?: { code: number } };
    assert.equal(badReq.error?.code, -32600);

    const notifRes = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'ping' })
    });
    assert.equal(notifRes.status, 202);

    const callMcpRaw = async (method: string, params: Record<string, unknown> = {}) => {
      const r = await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
      });
      assert.equal(r.status, 200);
      return (await r.json()) as {
        result?: { content?: Array<{ text: string }>; tools?: Array<{ name: string }> };
        error?: { code: number; message: string };
      };
    };

    const badArgs = await callMcpRaw('tools/call', { name: 'get_live_context', arguments: [] });
    assert.equal(badArgs.error?.code, -32602);

    const unknownTool = await callMcpRaw('tools/call', { name: 'does_not_exist', arguments: {} });
    assert.equal(unknownTool.error?.code, -32602);

    const list = await callMcpRaw('tools/list');
    assert.equal(list.result?.tools?.length, 5);

    const live = await callMcpRaw('tools/call', { name: 'get_live_context', arguments: {} });
    const liveData = JSON.parse(live.result!.content![0].text);
    assert.equal(liveData.synced, true);
    assert.equal(liveData.activeExercise.id, 'la_ex_2a_6');
    assert.equal(liveData.activeDraftText, 'Let v, w in ker(f).');

    const bossSearch = await callMcpRaw('tools/call', {
      name: 'get_curriculum_item',
      arguments: { query: 'la_boss' }
    });
    const bossMatches = JSON.parse(bossSearch.result!.content![0].text) as {
      matches: Array<{ kind: string; id: string }>;
    };
    assert.equal(bossMatches.matches.some((m) => m.kind === 'boss'), true);

    const submit = await callMcpRaw('tools/call', {
      name: 'submit_proof_feedback',
      arguments: {
        exerciseId: 'la_ex_2a_6',
        feedbackMarkdown: 'Great start on $\\ker(f)$!',
        criteriaIds: ['nonexistent_fake_id'],
        suggestedRating: 'good'
      }
    });
    const submitData = JSON.parse(submit.result!.content![0].text);
    assert.equal(submitData.staged, true);
    assert.equal(String(submitData.message).includes('via MCP'), true);

    // 6. Browser polls and deletes staged critique
    const crRes = await fetch(`${base}/api/critiques`, {
      headers: { 'X-Trivial-Token': token }
    });
    const crJson = (await crRes.json()) as { critiques: Array<{ id: string }> };
    assert.equal(crJson.critiques.length, 1);
    const delRes = await fetch(`${base}/api/critiques/${crJson.critiques[0].id}`, {
      method: 'DELETE',
      headers: { 'X-Trivial-Token': token }
    });
    assert.equal(delRes.status, 200);

    // 7. Standalone stdio MCP server reads disk snapshot
    const stdioOut = await new Promise<string>((resolve, reject) => {
      const child = spawn(process.execPath, ['tools/mcp-server.ts'], {
        env: { ...process.env, TRIVIAL_HOME: tmpHome },
        stdio: ['pipe', 'pipe', 'pipe']
      });
      let buf = '';
      child.stdout.on('data', (d) => (buf += String(d)));
      child.on('error', reject);
      child.on('close', () => resolve(buf));
      child.stdin.write(
        JSON.stringify({ jsonrpc: '2.0', id: 42, method: 'tools/call', params: { name: 'get_progress_summary', arguments: {} } }) +
          '\n'
      );
      child.stdin.end();
    });
    const stdioParsed = JSON.parse(stdioOut.trim()) as { id: number; result: { content: Array<{ text: string }> } };
    assert.equal(stdioParsed.id, 42);
    const prog = JSON.parse(stdioParsed.result.content[0].text);
    assert.equal(prog.xp, 90);

    console.log('[PASS] Local Companion HTTP + Streamable HTTP MCP + stdio MCP verified!');
  } finally {
    server.close();
    try {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    } catch {
      // Ignore Windows temp handle cleanup race
    }
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
