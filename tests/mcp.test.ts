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
import { loadCourse } from '../tools/content-fs.ts';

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

    // Optional GitHub Pages owner pinning via TRIVIAL_ALLOWED_GITHUB_OWNERS
    const prevPinnedOwners = process.env.TRIVIAL_ALLOWED_GITHUB_OWNERS;
    try {
      process.env.TRIVIAL_ALLOWED_GITHUB_OWNERS = 'alice,bob';
      assert.equal(isAllowedOrigin('https://alice.github.io'), true);
      assert.equal(isAllowedOrigin('https://bob.github.io'), true);
      assert.equal(isAllowedOrigin('https://rogue.github.io'), false);
    } finally {
      if (prevPinnedOwners === undefined) delete process.env.TRIVIAL_ALLOWED_GITHUB_OWNERS;
      else process.env.TRIVIAL_ALLOWED_GITHUB_OWNERS = prevPinnedOwners;
    }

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
    assert.equal(submitData.ignoredUnknownIds, 1);
    assert.deepEqual(submitData.criteriaIds, []);
    assert.equal(String(submitData.message).includes('via MCP'), true);

    // 5b. Security & protocol regressions: malformed URL must return 400 (not crash server),
    //     and unknown explicit courseId must return an MCP tool error instead of falling back.
    const badUrlRes = await fetch(`${base}//[`);
    assert.equal(badUrlRes.status, 400);
    const badCourseRpc = await callMcpRaw('tools/call', {
      name: 'get_progress_summary',
      arguments: { courseId: 'nonexistent_course_xyz' }
    });
    assert.equal((badCourseRpc.result as { isError?: boolean })?.isError, true);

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

    // 8. Unified progression rules in MCP: Campaign Mode gating, stage-boundary unlocking & semesterWeek
    const ana = loadCourse('analysis1');
    const st0 = ana.chapterStages[0];
    const st1 = ana.chapterStages[1];
    const st2 = ana.chapterStages[2];
    const st2Ex = ana.exercises.find((e) => e.stageId === st2.id)!;

    // 8a. 0 unlocked theorems in Campaign Mode -> no locked-chapter exercises leaked; flashcard fallback + note
    await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify({
        updatedAt: Date.now(),
        activeCourseId: ana.courseId,
        locale: 'en',
        view: 'atelier',
        sandboxMode: false,
        progressByCourse: {
          [ana.courseId]: {
            unlockedIds: [...st0.starterCardIds],
            defeatedBossIds: [],
            solvedExerciseIds: [],
            sandboxMode: false,
            semesterWeek: 2,
            exerciseMastery: {
              [st2Ex.id]: {
                level: 'attempted',
                attempts: 1,
                correctCount: 0,
                streak: 0,
                hintsUsed: 0,
                lastPracticedAt: 1000,
                nextReviewAt: 1000
              }
            },
            xp: 0,
            comboStreak: 0,
            bestCombo: 0,
            dailyActivity: {},
            examHistory: []
          }
        }
      })
    });

    const lockedSessRes = await callMcpRaw('tools/call', { name: 'get_today_session', arguments: {} });
    const lockedSess = JSON.parse(lockedSessRes.result!.content![0].text) as {
      unlockedStageIds: string[];
      items: Array<{ reason: string; id: string; kind: string }>;
      note?: string;
    };
    assert.deepEqual(lockedSess.unlockedStageIds, []);
    assert.equal(lockedSess.items.length > 0, true);
    assert.equal(
      lockedSess.items.every((it) => it.kind === 'flashcard'),
      true
    );
    assert.equal(typeof lockedSess.note, 'string');

    const lockedProgRes = await callMcpRaw('tools/call', {
      name: 'get_progress_summary',
      arguments: {}
    });
    const lockedProg = JSON.parse(lockedProgRes.result!.content![0].text) as {
      dueExercisesCount: number;
    };
    assert.equal(lockedProg.dueExercisesCount, 0);

    // 8b. Stage 0 100% cleared (0 theorems in Stage 1 yet) -> Stage 1 unlocked at boundary, Stage 2 still locked
    await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify({
        updatedAt: Date.now(),
        activeCourseId: ana.courseId,
        locale: 'en',
        view: 'atelier',
        sandboxMode: false,
        progressByCourse: {
          [ana.courseId]: {
            unlockedIds: [...st0.starterCardIds, ...st0.theoremIds],
            defeatedBossIds: [],
            solvedExerciseIds: [],
            sandboxMode: false,
            semesterWeek: 4,
            exerciseMastery: {
              [st2Ex.id]: {
                level: 'attempted',
                attempts: 1,
                correctCount: 0,
                streak: 0,
                hintsUsed: 0,
                lastPracticedAt: 1000,
                nextReviewAt: 1000
              }
            },
            xp: 120,
            comboStreak: 1,
            bestCombo: 1,
            dailyActivity: {},
            examHistory: []
          }
        }
      })
    });

    const boundaryLiveRes = await callMcpRaw('tools/call', {
      name: 'get_live_context',
      arguments: {}
    });
    const boundaryLive = JSON.parse(boundaryLiveRes.result!.content![0].text) as {
      lockedChapters: string[];
    };
    const st1LabelEn = st1.shortTitle.en || st1.shortTitle.de;
    const st2LabelEn = st2.shortTitle.en || st2.shortTitle.de;
    assert.equal(boundaryLive.lockedChapters.includes(st1LabelEn), false);
    assert.equal(boundaryLive.lockedChapters.includes(st2LabelEn), true);

    const boundarySessRes = await callMcpRaw('tools/call', {
      name: 'get_today_session',
      arguments: {}
    });
    const boundarySess = JSON.parse(boundarySessRes.result!.content![0].text) as {
      unlockedStageIds: string[];
      estimatedMinutes: number;
      counts: {
        flashcards: number;
        prereqRepairs: number;
        misconceptionChecks: number;
        proofPractice: number;
      };
      items: Array<{ reason: string; id: string; kind: string; category: string }>;
    };
    assert.equal(boundarySess.unlockedStageIds.includes(st0.id), true);
    assert.equal(boundarySess.unlockedStageIds.includes(st2.id), false);
    assert.equal(boundarySess.estimatedMinutes > 0, true);
    assert.equal(boundarySess.counts.flashcards > 0, true);
    assert.equal(boundarySess.counts.proofPractice > 0, true);
    assert.equal(
      boundarySess.items.some((e) => e.id === st2Ex.id),
      false
    );

    // 9. Origin-scoped auth rate limiting: rogue *.github.io failures cannot lock out legitimate origin
    for (let i = 0; i < 30; i++) {
      const bad = await fetch(`${base}/api/ping`, {
        headers: { Origin: 'https://rogue.github.io', 'X-Trivial-Token': 'wrong_token' }
      });
      assert.equal(bad.status, 401);
    }
    const rogueBlocked = await fetch(`${base}/api/ping`, {
      headers: { Origin: 'https://rogue.github.io', 'X-Trivial-Token': token }
    });
    assert.equal(rogueBlocked.status, 429);

    const aliceAllowed = await fetch(`${base}/api/ping`, {
      headers: { Origin: 'https://alice.github.io', 'X-Trivial-Token': token }
    });
    assert.equal(aliceAllowed.status, 200);

    // 9b. Aggregate unverified-origin DoS cap: a second rogue origin hitting 30 more failures (60 total)
    //     blocks a third unverified origin, while verified alice.github.io keeps working.
    for (let i = 0; i < 30; i++) {
      await fetch(`${base}/api/ping`, {
        headers: { Origin: 'https://rogue2.github.io', 'X-Trivial-Token': 'wrong_token' }
      });
    }
    const rogue3Blocked = await fetch(`${base}/api/ping`, {
      headers: { Origin: 'https://rogue3.github.io', 'X-Trivial-Token': token }
    });
    assert.equal(rogue3Blocked.status, 429);
    const aliceStillAllowed = await fetch(`${base}/api/ping`, {
      headers: { Origin: 'https://alice.github.io', 'X-Trivial-Token': token }
    });
    assert.equal(aliceStillAllowed.status, 200);
    // Isolated CLI rate-limit channel: browser-origin failures must not lock out local no-origin CLI callers
    const cliStillAllowed = await fetch(`${base}/api/ping`, {
      headers: { 'X-Trivial-Token': token }
    });
    assert.equal(cliStillAllowed.status, 200);

    // 9b2. JSON-RPC batch size cap (> 32 rejected with -32600)
    const oversizedBatch = Array.from({ length: 33 }, (_, i) => ({
      jsonrpc: '2.0',
      id: i + 1,
      method: 'tools/list'
    }));
    const batchRes = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Trivial-Token': token },
      body: JSON.stringify(oversizedBatch)
    });
    const batchJson = (await batchRes.json()) as { error?: { code: number; message: string } };
    assert.equal(batchJson.error?.code, -32600);

    // 9b3. Nested prototype-pollution keys are stripped from progressByCourse (incl. examHistory) & examHistory capped at 30
    const pollutedHistory = Array.from({ length: 35 }, (_, i) =>
      JSON.parse(
        `{"timestamp":${1000 + i},"mode":"exam","correct":${i % 5},"total":5,"__proto__":{"polluted":true},"constructor":{"bad":1}}`
      )
    );
    const protoPut = await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: {
        Origin: 'https://alice.github.io',
        'Content-Type': 'application/json',
        'X-Trivial-Token': token
      },
      body: JSON.stringify({
        updatedAt: Date.now() + 100,
        activeCourseId: 'trivial_analysis1_v1',
        locale: 'de',
        view: 'exercises',
        progressByCourse: {
          trivial_analysis1_v1: {
            exerciseMastery: JSON.parse('{"__proto__":{"polluted":true},"ex1":{"level":"familiar"}}'),
            examHistory: pollutedHistory
          }
        }
      })
    });
    assert.equal(protoPut.status, 200);
    const protoRawDisk = fs.readFileSync(path.join(tmpHome, 'live-state.json'), 'utf8');
    assert.equal(protoRawDisk.includes('"__proto__"'), false);
    assert.equal(protoRawDisk.includes('"constructor"'), false);
    const protoParsedDisk = JSON.parse(protoRawDisk) as {
      progressByCourse: { trivial_analysis1_v1: { examHistory: Array<{ timestamp: number }> } };
    };
    assert.equal(protoParsedDisk.progressByCourse.trivial_analysis1_v1.examHistory.length, 30);
    assert.equal(protoParsedDisk.progressByCourse.trivial_analysis1_v1.examHistory[0].timestamp, 1005);

    // 9b4. Concurrent PUT /api/state calls serialize via live-state.lock and preserve the latest image cleanly
    const tinyWebp =
      'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const baseTs = Date.now() + 500;
    const [conc1, conc2] = await Promise.all([
      fetch(`${base}/api/state`, {
        method: 'PUT',
        headers: {
          Origin: 'https://alice.github.io',
          'Content-Type': 'application/json',
          'X-Trivial-Token': token
        },
        body: JSON.stringify({
          updatedAt: baseTs,
          activeCourseId: 'trivial_analysis1_v1',
          locale: 'de',
          view: 'exercises',
          activeDraftText: 'older concurrent draft',
          proofImageDataUrl: tinyPng,
          progressByCourse: {}
        })
      }),
      fetch(`${base}/api/state`, {
        method: 'PUT',
        headers: {
          Origin: 'https://alice.github.io',
          'Content-Type': 'application/json',
          'X-Trivial-Token': token
        },
        body: JSON.stringify({
          updatedAt: baseTs + 10,
          activeCourseId: 'trivial_analysis1_v1',
          locale: 'de',
          view: 'exercises',
          activeDraftText: 'newer concurrent draft',
          proofImageDataUrl: tinyWebp,
          progressByCourse: {}
        })
      })
    ]);
    assert.equal(conc1.status, 200);
    assert.equal(conc2.status, 200);
    const concDisk = JSON.parse(fs.readFileSync(path.join(tmpHome, 'live-state.json'), 'utf8')) as {
      activeDraftText?: string;
      proofImagePath?: string | null;
    };
    assert.equal(concDisk.activeDraftText, 'newer concurrent draft');
    assert.equal(concDisk.proofImagePath, path.join(tmpHome, 'live-proof.webp'));
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.webp')), true);
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-proof.png')), false);
    assert.equal(fs.existsSync(path.join(tmpHome, 'live-state.lock')), false);

    // 9c. Backward clock-jump recovery: a skewed future timestamp on disk must not permanently wedge PUT /api/state
    const statePath = path.join(tmpHome, 'live-state.json');
    const skewed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>;
    skewed.updatedAt = Date.now() + 10 * 60_000;
    fs.writeFileSync(statePath, JSON.stringify(skewed, null, 2), 'utf8');
    const recoveredPut = await fetch(`${base}/api/state`, {
      method: 'PUT',
      headers: {
        Origin: 'https://alice.github.io',
        'Content-Type': 'application/json',
        'X-Trivial-Token': token
      },
      body: JSON.stringify({
        updatedAt: Date.now(),
        activeCourseId: 'trivial_analysis1_v1',
        locale: 'de',
        view: 'exercises',
        activeDraftText: 'Recovered after clock jump',
        progressByCourse: {}
      })
    });
    assert.equal(recoveredPut.status, 200);
    const recoveredDisk = JSON.parse(fs.readFileSync(statePath, 'utf8')) as { activeDraftText?: string };
    assert.equal(recoveredDisk.activeDraftText, 'Recovered after clock jump');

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
