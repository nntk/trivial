import { beforeEach, describe, expect, it } from 'vitest';
import type { CourseData, PracticeExercise } from '../../types';
import {
  MAX_MESSAGES_PER_THREAD,
  MAX_STORED_THREADS,
  PROVIDER_DEFAULTS,
  THREAD_TTL_MS,
  buildRubricContractInstructions,
  buildTutorSystemPrompt,
  clearAllAiKeys,
  clearAllTutorThreads,
  clearCourseTutorThreads,
  computePrerequisiteDiagnostics,
  createChatMessage,
  enrichContextForExercise,
  extractSseDelta,
  getTutorThreadKey,
  hasAnySavedAiKey,
  isAiConfigured,
  loadAiTutorConfig,
  loadTutorThread,
  loadTutorThreads,
  normalizeStrictTurnOrder,
  parseDataUrl,
  saveAiTutorConfig,
  saveTutorThread,
  selectProgressiveUnlockedToolkit,
  sendAiChat,
  streamAiChat,
  switchAiProvider,
  validateCustomBaseUrl
} from '../aiTutor';
import { normalizeLatexDelimiters, renderRichMathHtml } from '../math';

function createMockLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
}

function makeMinimalCourse(): CourseData {
  const ex1: PracticeExercise = {
    id: 'ex_limit',
    stageId: 'ch1',
    difficulty: 'standard',
    kind: 'self_check',
    relatedCardIds: ['c_limit'],
    title: { de: 'Grenzwertbeweis', en: 'Limit Proof' },
    prompt: { de: 'Zeige lim a_n = 0.', en: 'Show lim a_n = 0.' },
    hints: [],
    solution: { de: 'Wähle N > 1/eps.', en: 'Pick N > 1/eps.' }
  };
  return {
    courseId: 'test_course',
    defaultLocale: 'en',
    shortLabel: { de: 'Test', en: 'Test' },
    title: { de: 'Test Analysis', en: 'Test Analysis' },
    subtitle: { de: 'Sub', en: 'Sub' },
    chapters: [{ key: 'ch1', label: { de: 'Kap 1', en: 'Ch 1' } }],
    chapterStages: [
      {
        id: 'ch1',
        key: 'ch1',
        chapterPrefixes: ['1'],
        shortTitle: { de: 'Kap 1', en: 'Ch 1' },
        label: { de: 'Kapitel 1', en: 'Chapter 1' },
        starterCardIds: ['c_axiom', 'c_arch'],
        theoremIds: ['c_limit']
      }
    ],
    cards: [
      {
        id: 'c_axiom',
        chapterRef: '1.1',
        category: 'axiom',
        isStarter: true,
        text: { de: { title: 'Supremum', shortDesc: 'S', intuition: 'I' }, en: { title: 'Supremum', shortDesc: 'S', intuition: 'I' } }
      },
      {
        id: 'c_arch',
        chapterRef: '1.2',
        category: 'theorem',
        isStarter: true,
        text: { de: { title: 'Archimedes', shortDesc: 'S', intuition: 'I' }, en: { title: 'Archimedean Property', shortDesc: 'S', intuition: 'I' } }
      },
      {
        id: 'c_limit',
        chapterRef: '1.3',
        category: 'theorem',
        isStarter: false,
        text: { de: { title: 'Grenzwert', shortDesc: 'S', intuition: 'I' }, en: { title: 'Sequence Limit', shortDesc: 'S', intuition: 'I' } }
      }
    ],
    recipes: [
      {
        id: 'r1',
        inputs: ['c_axiom', 'c_arch'],
        outputCardId: 'c_limit',
        reactionExplanation: { de: 'E', en: 'E' }
      }
    ],
    nearMisses: [],
    bosses: [],
    exercises: [ex1]
  };
}

describe('aiTutor multimodal & SSE helpers', () => {
  it('parses valid base64 PNG and JPEG data URLs', () => {
    expect(parseDataUrl('data:image/png;base64,iVBORw0KGgo=')).toEqual({
      mimeType: 'image/png',
      base64: 'iVBORw0KGgo='
    });
    expect(parseDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toEqual({
      mimeType: 'image/jpeg',
      base64: '/9j/4AAQ'
    });
  });

  it('rejects non-image or malformed data URLs', () => {
    expect(parseDataUrl('https://example.com/test.png')).toBeNull();
    expect(parseDataUrl('data:text/plain;base64,SGVsbG8=')).toBeNull();
  });

  it('extracts SSE text deltas across Gemini, OpenAI, and Anthropic', () => {
    expect(
      extractSseDelta('gemini', {
        candidates: [{ content: { parts: [{ text: 'Hello ' }, { text: '$x$' }] } }]
      })
    ).toBe('Hello $x$');

    expect(
      extractSseDelta('openai', {
        choices: [{ delta: { content: 'Step 1' } }]
      })
    ).toBe('Step 1');

    expect(
      extractSseDelta('anthropic', {
        type: 'content_block_delta',
        delta: { type: 'text_delta', text: 'By Bolzano-Weierstrass' }
      })
    ).toBe('By Bolzano-Weierstrass');

    expect(extractSseDelta('anthropic', { type: 'ping' })).toBe('');
  });
});

describe('aiTutor DAG prerequisite diagnostics & Socratic prompt', () => {
  it('classifies locked, weak, and known prerequisites upstream in the recipe DAG', () => {
    const course = makeMinimalCourse();
    const diags = computePrerequisiteDiagnostics({
      course,
      locale: 'en',
      unlockedSet: new Set(['c_limit', 'c_arch']), // c_axiom is locked!
      cardRecall: {
        c_arch: {
          streak: 0,
          intervalDays: 1,
          lastReviewedAt: Date.now(),
          nextReviewAt: Date.now(),
          lastRating: 'again'
        }
      },
      activeExercise: course.exercises[0]
    });

    const byId = Object.fromEntries(diags.map((d) => [d.cardId, d.status]));
    expect(byId.c_axiom).toBe('locked');
    expect(byId.c_arch).toBe('weak');
    expect(byId.c_limit).toBe('known');
    // Priority ordering: locked first, then weak, then known
    expect(diags[0].status).toBe('locked');
    expect(diags[1].status).toBe('weak');
  });

  it('injects Socratic protocol, unlocked toolkit, prerequisites, and workspace snapshot into prompt', () => {
    const course = makeMinimalCourse();
    const prompt = buildTutorSystemPrompt(
      {
        course,
        locale: 'en',
        view: 'exercises',
        activeExercise: course.exercises[0],
        masteryPct: 45,
        weakChapterLabels: ['Ch 1'],
        unlockedCardIds: ['c_arch', 'c_limit'],
        prerequisites: [
          { cardId: 'c_axiom', title: 'Supremum', chapterRef: '1.1', status: 'locked' },
          { cardId: 'c_arch', title: 'Archimedean Property', chapterRef: '1.2', status: 'weak' }
        ],
        recentMistakeTitles: ['Limit Proof'],
        workspaceSnapshot: 'Synthesis Atelier slots: Slot A = Supremum, Slot B = empty'
      },
      true
    );

    expect(prompt).toContain('SOCRATIC TUTORING PROTOCOL');
    expect(prompt).toContain('[LOCKED] Supremum (1.1)');
    expect(prompt).toContain('[WEAK] Archimedean Property (1.2)');
    expect(prompt).toContain("Student's unlocked toolkit");
    expect(prompt).toContain('Recent exercises where student struggled: Limit Proof');
    expect(prompt).toContain('Live workspace state: Synthesis Atelier slots');
  });

  it('prioritizes prerequisites, active chapter, and Ch. 1 foundations in progressive toolkit & renders active Atelier target', () => {
    const course = makeMinimalCourse();
    const enriched = enrichContextForExercise(
      {
        course,
        locale: 'en',
        view: 'exercises',
        sandboxMode: false,
        masteryPct: 40,
        weakChapterLabels: ['Ch 1'],
        unlockedCardIds: ['c_arch', 'c_limit'],
        cardRecallMap: {
          c_arch: {
            streak: 0,
            intervalDays: 1,
            lastReviewedAt: Date.now(),
            nextReviewAt: Date.now(),
            lastRating: 'again'
          }
        }
      },
      course.exercises[0]
    );
    expect(enriched.prerequisites?.some((p) => p.cardId === 'c_axiom' && p.status === 'locked')).toBe(true);
    expect(enriched.prerequisites?.some((p) => p.cardId === 'c_arch' && p.status === 'weak')).toBe(true);

    const toolkit = selectProgressiveUnlockedToolkit(enriched, 1);
    expect(toolkit.totalUnlocked).toBe(2);
    expect(toolkit.selectedCards.length).toBe(1);
    expect(toolkit.omittedCount).toBe(1);

    const atelierPrompt = buildTutorSystemPrompt(
      {
        course,
        locale: 'en',
        view: 'atelier',
        sandboxMode: false,
        masteryPct: 40,
        weakChapterLabels: ['Ch 1'],
        unlockedCardIds: ['c_arch', 'c_limit'],
        activeChapterSummary: 'Ch 1 (1/1 theorems unlocked)',
        activeAtelierTarget: {
          cardId: 'c_axiom',
          chapterRef: '1.1',
          title: 'Supremum',
          shortDesc: 'Least upper bound',
          formulaLatex: '\\sup A',
          hintTier: 2
        }
      },
      true
    );
    expect(atelierPrompt).toContain('Current app view: atelier | Learning mode: Chapter Mode');
    expect(atelierPrompt).toContain('Active chapter progress: Ch 1 (1/1 theorems unlocked).');
    expect(atelierPrompt).toContain('CURRENT ATELIER SYNTHESIS TARGET (1.1, hint tier 2/3):');
    expect(atelierPrompt).toContain('Title: Supremum');
  });

  it('unlocks Stage 1 at the exact stage boundary when Stage 0 theorems are 100% cleared', () => {
    const base = makeMinimalCourse();
    const multiStageCourse: CourseData = {
      ...base,
      chapters: [
        { key: 'ch1', label: { de: 'Kap 1', en: 'Ch 1' } },
        { key: 'ch2', label: { de: 'Kap 2', en: 'Ch 2' } },
        { key: 'ch3', label: { de: 'Kap 3', en: 'Ch 3' } }
      ],
      chapterStages: [
        base.chapterStages[0],
        {
          id: 'ch2',
          key: 'ch2',
          chapterPrefixes: ['2'],
          shortTitle: { de: 'Kap 2', en: 'Ch 2' },
          label: { de: 'Kapitel 2', en: 'Chapter 2' },
          starterCardIds: ['c_ch2_start'],
          theoremIds: ['c_ch2_thm']
        },
        {
          id: 'ch3',
          key: 'ch3',
          chapterPrefixes: ['3'],
          shortTitle: { de: 'Kap 3', en: 'Ch 3' },
          label: { de: 'Kapitel 3', en: 'Chapter 3' },
          starterCardIds: ['c_ch3_start'],
          theoremIds: ['c_ch3_thm']
        }
      ],
      cards: [
        ...base.cards,
        {
          id: 'c_ch2_start',
          chapterRef: '2.1',
          category: 'axiom',
          isStarter: true,
          text: { de: { title: 'Def 2', shortDesc: 'S', intuition: 'I' }, en: { title: 'Def 2', shortDesc: 'S', intuition: 'I' } }
        },
        {
          id: 'c_ch2_thm',
          chapterRef: '2.2',
          category: 'theorem',
          isStarter: false,
          text: { de: { title: 'Thm 2', shortDesc: 'S', intuition: 'I' }, en: { title: 'Thm 2', shortDesc: 'S', intuition: 'I' } }
        },
        {
          id: 'c_ch3_start',
          chapterRef: '3.1',
          category: 'axiom',
          isStarter: true,
          text: { de: { title: 'Def 3', shortDesc: 'S', intuition: 'I' }, en: { title: 'Def 3', shortDesc: 'S', intuition: 'I' } }
        },
        {
          id: 'c_ch3_thm',
          chapterRef: '3.2',
          category: 'theorem',
          isStarter: false,
          text: { de: { title: 'Thm 3', shortDesc: 'S', intuition: 'I' }, en: { title: 'Thm 3', shortDesc: 'S', intuition: 'I' } }
        }
      ]
    };

    // Stage 0's sole theorem `c_limit` is unlocked; Stage 1 has 0 theorems unlocked yet
    const ctx = {
      course: multiStageCourse,
      locale: 'en' as const,
      view: 'atelier' as const,
      sandboxMode: false,
      masteryPct: 33,
      weakChapterLabels: [],
      unlockedCardIds: ['c_axiom', 'c_arch', 'c_limit']
    };

    const toolkit = selectProgressiveUnlockedToolkit(ctx);
    expect(toolkit.lockedChapterLabels).not.toContain('Ch 2');
    expect(toolkit.lockedChapterLabels).toContain('Ch 3');

    const prompt = buildTutorSystemPrompt(ctx, true);
    expect(prompt).toContain('LOCKED FUTURE CHAPTERS');
    expect(prompt).toContain('Ch 3');
    expect(prompt).not.toMatch(/LOCKED FUTURE CHAPTERS[^\n]*Ch 2/);
  });
});

describe('aiTutor scoped thread persistence & eviction', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: Storage }).localStorage =
      createMockLocalStorage() as unknown as Storage;
    clearAllTutorThreads();
  });

  it('strips base64 imageDataUrl on save while preserving hadImage flag', () => {
    const course = makeMinimalCourse();
    const key = getTutorThreadKey({ course, activeExercise: course.exercises[0] });
    expect(key).toBe('exercise:test_course:ex_limit');

    const msg = createChatMessage('user', 'Check this', 'data:image/png;base64,AAAA');
    saveTutorThread(key, course.courseId, [msg], 1000);

    const loaded = loadTutorThread(key, 2000);
    expect(loaded).not.toBeNull();
    expect(loaded!.messages[0].imageDataUrl).toBeUndefined();
    expect(loaded!.messages[0].hadImage).toBe(true);
  });

  it('prunes threads older than 14 days (TTL) and caps messages & LRU thread count', () => {
    const now = 1_000_000_000;
    const oldTime = now - THREAD_TTL_MS - 1000;
    saveTutorThread('general:old', 'old', [createChatMessage('user', 'stale')], oldTime);
    expect(loadTutorThread('general:old', now)).toBeNull();

    // Cap messages per thread
    const manyMsgs = Array.from({ length: MAX_MESSAGES_PER_THREAD + 10 }, (_, i) =>
      createChatMessage('user', `msg ${i}`)
    );
    saveTutorThread('general:cap', 'cap', manyMsgs, now);
    expect(loadTutorThread('general:cap', now)!.messages.length).toBe(MAX_MESSAGES_PER_THREAD);

    // Cap total threads via LRU
    for (let i = 0; i < MAX_STORED_THREADS + 5; i++) {
      saveTutorThread(`general:c${i}`, `c${i}`, [createChatMessage('user', `hi ${i}`)], now + i * 10);
    }
    const all = loadTutorThreads(now + 1000);
    expect(Object.keys(all).length).toBeLessThanOrEqual(MAX_STORED_THREADS);
    expect(all['general:c0']).toBeUndefined(); // oldest evicted
    expect(all[`general:c${MAX_STORED_THREADS + 4}`]).toBeDefined();

    // Course-specific clearing
    clearCourseTutorThreads(`c${MAX_STORED_THREADS + 4}`);
    expect(loadTutorThread(`general:c${MAX_STORED_THREADS + 4}`, now + 1000)).toBeNull();
  });
});

describe('rich math & markdown rendering for AI tutor', () => {
  it('normalizes \\(...\\) and \\[...\\] delimiters into $ and $$', () => {
    expect(normalizeLatexDelimiters('Let \\(x > 0\\) and \\[a_n \\to 0\\]')).toBe(
      'Let $x > 0$ and $$a_n \\to 0$$'
    );
  });

  it('renders lists, inline code, italics, and escapes HTML safely', () => {
    const html = renderRichMathHtml(
      '### Hint\n- Use `Cauchy` with *strict* $\\varepsilon > 0$\n- <script>alert(1)</script>'
    );
    expect(html).toContain('<ul');
    expect(html).toContain('<code');
    expect(html).toContain('<em');
    expect(html).toContain('katex');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('validates custom endpoint URLs, isolates per-provider API keys, and rejects SVG data URLs', () => {
    expect(validateCustomBaseUrl('https://api.example.com/v1/chat/completions')).toBeNull();
    expect(validateCustomBaseUrl('http://localhost:11434/v1/chat/completions')).toBeNull();
    expect(validateCustomBaseUrl('http://127.0.0.1:8000/v1/chat/completions')).toBeNull();
    // Plaintext http:// on remote hosts and embedded credentials are blocked
    expect(validateCustomBaseUrl('http://evil.example.com/v1/chat/completions')).not.toBeNull();
    expect(validateCustomBaseUrl('https://user:pass@api.example.com/v1')).not.toBeNull();
    expect(validateCustomBaseUrl('javascript:alert(1)')).not.toBeNull();
    expect(validateCustomBaseUrl('not-a-url')).not.toBeNull();
    expect(validateCustomBaseUrl('   ')).not.toBeNull();

    expect(
      isAiConfigured({
        provider: 'custom',
        apiKey: '',
        model: 'qwen2.5-math',
        customBaseUrl: 'javascript:alert(1)',
        socraticMode: true
      })
    ).toBe(false);

    // Switching from OpenAI to Custom must never carry the OpenAI key over
    const openaiCfg = {
      provider: 'openai' as const,
      apiKey: 'sk-secret-openai',
      model: 'gpt-6.1-terra',
      socraticMode: true
    };
    const customCfg = switchAiProvider(openaiCfg, 'custom');
    expect(customCfg.provider).toBe('custom');
    expect(customCfg.apiKey).toBe('');
    const backToOpenAi = switchAiProvider(customCfg, 'openai');
    expect(backToOpenAi.apiKey).toBe('sk-secret-openai');

    // Raster allowlist rejects SVG data URLs
    expect(parseDataUrl('data:image/png;base64,AAAA')).toEqual({
      mimeType: 'image/png',
      base64: 'AAAA'
    });
    expect(parseDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBeNull();
  });

  it('surfaces mid-stream SSE error events instead of silently truncating', async () => {
    const origFetch = globalThis.fetch;
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode('data: {"type":"error","error":{"message":"rate limit hit"}}\n\n')
        );
        controller.close();
      }
    });
    globalThis.fetch = (async () =>
      new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' }
      })) as typeof fetch;

    try {
      await expect(
        streamAiChat(
          {
            provider: 'anthropic',
            apiKey: 'sk-ant-test',
            model: 'claude-haiku-5-5',
            socraticMode: true
          },
          'sys',
          [{ role: 'user', content: 'hi' }],
          { onDelta: () => {} }
        )
      ).rejects.toThrow('rate limit hit');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('merges consecutive user image turns, supports session-only key storage, and enforces timeouts', async () => {
    const merged = normalizeStrictTurnOrder([
      { role: 'assistant', content: 'ignored leading' },
      { role: 'user', content: 'Attempt 1', imageDataUrl: 'data:image/png;base64,AAA=' },
      { role: 'user', content: 'Attempt 2', imageDataUrl: 'data:image/png;base64,BBB=' }
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].content).toBe('Attempt 1\n\nAttempt 2');
    expect(merged[0].imageDataUrls).toEqual([
      'data:image/png;base64,AAA=',
      'data:image/png;base64,BBB='
    ]);

    const mockLocal = createMockLocalStorage();
    const mockSession = createMockLocalStorage();
    (globalThis as unknown as { localStorage: Storage }).localStorage =
      mockLocal as unknown as Storage;
    (globalThis as unknown as { sessionStorage: Storage }).sessionStorage =
      mockSession as unknown as Storage;

    const cfg = {
      provider: 'openai' as const,
      apiKey: 'sk-session-secret',
      apiKeys: { openai: 'sk-session-secret', gemini: 'AIza-other' },
      model: 'gpt-6.1-terra',
      socraticMode: true,
      sessionOnly: true
    };
    expect(saveAiTutorConfig(cfg)).toBe(true);
    // localStorage must NOT contain secret keys in sessionOnly mode
    expect(mockLocal.getItem('trivial_ai_tutor_config_v1')).not.toContain('sk-session-secret');
    expect(mockLocal.getItem('trivial_ai_tutor_config_v1')).not.toContain('AIza-other');
    expect(loadAiTutorConfig().apiKey).toBe('sk-session-secret');
    expect(hasAnySavedAiKey(cfg)).toBe(true);

    const wiped = clearAllAiKeys(cfg);
    expect(hasAnySavedAiKey(wiped)).toBe(false);
    expect(mockSession.getItem('trivial_ai_tutor_session_keys_v1')).toBeNull();

    // Request timeout surfaces a clear timeout error
    const origFetch = globalThis.fetch;
    globalThis.fetch = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })) as typeof fetch;
    try {
      await expect(
        sendAiChat(
          { provider: 'openai', apiKey: 'sk-test', model: 'gpt-6.1-terra', socraticMode: true },
          'sys',
          [{ role: 'user', content: 'hi' }],
          undefined,
          25
        )
      ).rejects.toThrow(/timed out/i);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('uses active 2026 model presets, omits temperature for GPT-6 reasoning models, and handles multi-line & array SSE payloads', async () => {
    const geminiIds = PROVIDER_DEFAULTS.gemini.presets.map((p) => p.id);
    expect(geminiIds).toContain('gemini-4-hydrogen');
    expect(geminiIds).not.toContain('gemini-3.6-flash');

    const rubricTemplate = buildRubricContractInstructions({
      maxPoints: 4,
      criteria: [{ id: 'c1', points: 4, label: { de: 'Step 1' } }]
    });
    expect(rubricTemplate).not.toContain('/*');
    const jsonBlock = /```trivial-rubric\n([\s\S]*?)\n```/.exec(rubricTemplate);
    expect(jsonBlock).not.toBeNull();
    expect(() => JSON.parse(jsonBlock![1])).not.toThrow();

    const origFetch = globalThis.fetch;
    let capturedBody: Record<string, unknown> | null = null;
    const encoder = new TextEncoder();
    // 1. Verify GPT-6 omits temperature and handles multi-line SSE data frames
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body || '{}'));
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode('data: {"choices":[\ndata: {"delta":{"content":"OK"}}\ndata: ]}\n\n')
          );
          controller.close();
        }
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' }
      });
    }) as typeof fetch;

    try {
      const out = await streamAiChat(
        { provider: 'openai', apiKey: 'sk-test', model: 'gpt-6.2-sol', socraticMode: true },
        'sys',
        [{ role: 'user', content: 'hi' }],
        { onDelta: () => {} }
      );
      expect(out).toBe('OK');
      expect(capturedBody).not.toBeNull();
      expect('temperature' in capturedBody!).toBe(false);

      // 2. Verify Gemini array-wrapped SSE error payload throws cleanly
      globalThis.fetch = (async () => {
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode('data: [{"error":{"message":"quota exceeded"}}]\n\n')
            );
            controller.close();
          }
        });
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' }
        });
      }) as typeof fetch;

      await expect(
        streamAiChat(
          { provider: 'gemini', apiKey: 'AIza-test', model: 'gemini-4-hydrogen', socraticMode: true },
          'sys',
          [{ role: 'user', content: 'hi' }],
          { onDelta: () => {} }
        )
      ).rejects.toThrow('quota exceeded');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
