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
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createCompanionServer, isAllowedOrigin } from '../tools/companion.ts';

async function main() {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'trivial_mcp_test_'));
  const token = 'test_token_0123456789abcdef0123456789';
  const { server } = createCompanionServer({ homeDir: tmpHome, token });

  try {
    // 1. Origin allowlist
    assert.equal(isAllowedOrigin('https://alice.github.io'), true);
    assert.equal(isAllowedOrigin('http://localhost:5173'), true);
    assert.equal(isAllowedOrigin('http://127.0.0.1:4177'), true);
    assert.equal(isAllowedOrigin('https://evil.example.com'), false);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    // 2. Health check + PNA preflight
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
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

    // 3. Unauthorized rejected
    const unauth = await fetch(`${base}/api/critiques`);
    assert.equal(unauth.status, 401);

    // 4. Push live state + minimal 1x1 PNG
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

    // 5. Streamable HTTP /mcp tool calls
    const callMcp = async (method: string, params: Record<string, unknown> = {}) => {
      const r = await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
      });
      assert.equal(r.status, 200);
      return (await r.json()) as { result: { content?: Array<{ text: string }>; tools?: Array<{ name: string }> } };
    };

    const list = await callMcp('tools/list');
    assert.equal(list.result.tools?.length, 5);

    const live = await callMcp('tools/call', { name: 'get_live_context', arguments: {} });
    const liveData = JSON.parse(live.result.content![0].text);
    assert.equal(liveData.synced, true);
    assert.equal(liveData.activeExercise.id, 'la_ex_2a_6');
    assert.equal(liveData.activeDraftText, 'Let v, w in ker(f).');

    const submit = await callMcp('tools/call', {
      name: 'submit_proof_feedback',
      arguments: {
        exerciseId: 'la_ex_2a_6',
        feedbackMarkdown: 'Great start on $\\ker(f)$!',
        criteriaIds: ['nonexistent_fake_id'],
        suggestedRating: 'good'
      }
    });
    const submitData = JSON.parse(submit.result.content![0].text);
    assert.equal(submitData.staged, true);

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
