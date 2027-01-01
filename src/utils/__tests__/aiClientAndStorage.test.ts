// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateGuidedStepWithAi, sendAiChat, streamAiChat } from '../ai/aiClient';
import { loadAiTutorConfig, saveAiTutorConfig } from '../ai/aiConfig';
import { loadTutorThreads, saveTutorThread } from '../ai/aiThreads';
import { parseAiRubricCritique } from '../ai/subscriptionHandoff';
import { downscaleImageFile, MAX_IMAGE_FILE_BYTES } from '../imageUtils';
import type { AiTutorConfig, ProofRubric } from '../../types';

const geminiCfg: AiTutorConfig = {
  provider: 'gemini',
  apiKey: 'test-key-123',
  model: 'gemini-2.5-flash',
  socraticMode: true,
  sessionOnly: true
};

describe('aiClient, aiConfig, aiThreads, subscriptionHandoff & imageUtils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('sendAiChat unwraps array-rooted Gemini JSON and propagates AbortError during res.json()', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ candidates: [{ content: { parts: [{ text: 'Hello from array' }] } }] }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const out = await sendAiChat(geminiCfg, 'sys', [{ role: 'user', content: 'hi' }]);
    expect(out).toBe('Hello from array');

    const controller = new AbortController();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => {
        controller.abort();
        throw new DOMException('Aborted', 'AbortError');
      }
    } as unknown as Response);

    await expect(
      sendAiChat(geminiCfg, 'sys', [{ role: 'user', content: 'hi' }], controller.signal)
    ).rejects.toThrow();
  });

  it('streamAiChat enforces SSE line buffer cap against unbounded non-newline streams', async () => {
    const hugeChunk = new TextEncoder().encode('data: ' + 'x'.repeat(300_000));
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(hugeChunk);
        c.close();
      }
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
    );

    await expect(
      streamAiChat(geminiCfg, 'sys', [{ role: 'user', content: 'hi' }], {
        onDelta: () => {}
      })
    ).rejects.toThrow(/buffer size/i);
  });

  it('saveAiTutorConfig still scrubs localStorage keys even if sessionStorage.setItem throws', () => {
    // Seed a persistent key in localStorage
    saveAiTutorConfig({ ...geminiCfg, sessionOnly: false, apiKey: 'secret-key' });
    expect(localStorage.getItem('trivial_ai_tutor_config_v1')).toContain('secret-key');

    // Now switch to sessionOnly while sessionStorage.setItem throws
    const origSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      if (this === window.sessionStorage) {
        throw new Error('QuotaExceededError');
      }
      return origSetItem.call(this, key, value);
    });

    const ok = saveAiTutorConfig({ ...geminiCfg, sessionOnly: true, apiKey: 'secret-key' });
    expect(ok).toBe(false);
    expect(localStorage.getItem('trivial_ai_tutor_config_v1')).not.toContain('secret-key');
  });

  it('loadAiTutorConfig defaults legacy keyless config to sessionOnly: true', () => {
    localStorage.setItem(
      'trivial_ai_tutor_config_v1',
      JSON.stringify({ provider: 'gemini', model: 'gemini-2.5-flash', socraticMode: true })
    );
    const loaded = loadAiTutorConfig();
    expect(loaded.sessionOnly).toBe(true);
  });

  it('enforces a 512 KB serialized character budget in aiThreads', () => {
    const bigText = 'a'.repeat(15_000);
    for (let i = 0; i < 12; i++) {
      saveTutorThread(`thread_${i}`, 'trivial_analysis1_v1', [
        { id: `u_${i}`, role: 'user', content: bigText, timestamp: 1000 + i },
        { id: `a_${i}`, role: 'assistant', content: bigText, timestamp: 1001 + i },
        { id: `u2_${i}`, role: 'user', content: bigText, timestamp: 1002 + i },
        { id: `a2_${i}`, role: 'assistant', content: bigText, timestamp: 1003 + i }
      ]);
    }
    const raw = localStorage.getItem('trivial_ai_tutor_threads_v1') || '';
    expect(raw.length).toBeLessThanOrEqual(512_000);
    expect(Object.keys(loadTutorThreads()).length).toBeLessThan(12);
  });

  it('parseAiRubricCritique falls back from malformed trivial-rubric to valid json and rejects empty {}', () => {
    const rubric: ProofRubric = {
      maxPoints: 4,
      criteria: [{ id: 'c1', points: 4, label: { de: 'Step 1' } }]
    };

    const withFallback = [
      'Good job.',
      '```trivial-rubric',
      '{ not valid json',
      '```',
      '```json',
      '{"criteriaIds":["c1"],"mistakeIds":[],"suggestedRating":"easy"}',
      '```'
    ].join('\n');
    const parsed = parseAiRubricCritique(withFallback, rubric);
    expect(parsed.hasStructuredBlock).toBe(true);
    expect(parsed.criteriaIds).toEqual(['c1']);
    expect(parsed.suggestedRating).toBe('easy');

    const emptyBlock = 'Feedback\n```trivial-rubric\n{}\n```';
    const parsedEmpty = parseAiRubricCritique(emptyBlock, rubric);
    expect(parsedEmpty.hasStructuredBlock).toBe(false);
  });

  it('downscaleImageFile rejects SVG, non-image, and oversized files', async () => {
    const svgFile = new File(['<svg></svg>'], 'evil.svg', { type: 'image/svg+xml' });
    await expect(downscaleImageFile(svgFile)).rejects.toThrow(/SVG/i);

    const txtFile = new File(['hello'], 'note.txt', { type: 'text/plain' });
    await expect(downscaleImageFile(txtFile)).rejects.toThrow(/Unsupported file type/i);

    const hugeFile = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(hugeFile, 'size', { value: MAX_IMAGE_FILE_BYTES + 1 });
    await expect(downscaleImageFile(hugeFile)).rejects.toThrow(/too large/i);
  });

  it('sendAiChat rejects oversized non-streaming responses exceeding MAX_STREAM_ACCUMULATED_CHARS', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'a'.repeat(130_000) }] } }]
      })
    }) as unknown as typeof fetch;
    try {
      await expect(
        sendAiChat(
          { provider: 'gemini', apiKey: 'AIzaTestKey123456', model: 'gemini-2.5-flash', socraticMode: true, sessionOnly: true },
          'sys',
          [{ role: 'user', content: 'hi' }]
        )
      ).rejects.toThrow(/maximum allowed stream size/i);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('evaluateGuidedStepWithAi does not false-positive on quoted [STEP: PASS] in 2-line prose', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: 'Your attempt does not merit [STEP: PASS] yet because boundedness is missing.\nPlease justify the upper bound first.'
                }
              ]
            }
          }
        ]
      })
    }) as unknown as typeof fetch;
    try {
      const res = await evaluateGuidedStepWithAi(
        geminiCfg,
        {
          course: {
            courseId: 'c1',
            defaultLocale: 'de',
            shortLabel: { de: 'C1' },
            title: { de: 'Course 1' },
            subtitle: { de: '' },
            chapters: [],
            chapterStages: [],
            cards: [],
            recipes: [],
            nearMisses: [],
            bosses: [],
            exercises: []
          },
          locale: 'en',
          view: 'exercises',
          masteryPct: 0,
          weakChapterLabels: []
        },
        {
          id: 'ex1',
          stageId: 'st1',
          difficulty: 'standard',
          kind: 'guided_proof',
          relatedCardIds: [],
          title: { de: 'Ex 1', en: 'Ex 1' },
          prompt: { de: 'Prove it.', en: 'Prove it.' },
          hints: [],
          solution: { de: 'Done.', en: 'Done.' }
        },
        'Step prompt',
        'Canonical step',
        'My step'
      );
      expect(res.passed).toBe(false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
