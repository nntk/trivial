/**
 * Shared hosting-agnostic core for Trivial's Local Companion (`tools/companion.ts`)
 * and standalone stdio MCP server (`tools/mcp-server.ts`).
 *
 * Pure Node.js 22 native TypeScript (zero extra dependencies).
 */

import crypto from 'node:crypto';
import type { CourseProgressState, Locale, MathCard, ProofBoss } from '../../src/types.ts';
import {
  getHighestUnlockedStageIndex,
  getStagesForSemesterWeek,
  getUnlockedStageIds
} from '../../src/data/progressionRules.ts';
import { buildTodaySessionQueue } from '../../src/data/todaySessionPlanner.ts';
import {
  DEFAULT_TRIVIAL_HOME,
  MAX_IMAGE_BYTES,
  MAX_STAGED_CRITIQUES,
  TrivialCompanionStore,
  getOrCreateCompanionToken,
  getTrivialHomeDir,
  type LiveStateSnapshot
} from './store.ts';
import {
  computeLivePrerequisites,
  formatExerciseDetail,
  getCardShortDesc,
  getCardTitle,
  getLocalized,
  loadAllCourses,
  resolveCourse,
  resolveCourseStrict,
  summarizeProgress
} from './curriculum.ts';

export {
  DEFAULT_TRIVIAL_HOME,
  MAX_IMAGE_BYTES,
  MAX_STAGED_CRITIQUES,
  TrivialCompanionStore,
  getOrCreateCompanionToken,
  getTrivialHomeDir,
  loadAllCourses,
  type LiveStateSnapshot
};

const MAX_FEEDBACK_CHARS = 32_768;
const MAX_RUBRIC_IDS = 50;
const SUPPORTED_MCP_PROTOCOLS = new Set(['2025-03-26', '2024-11-05']);

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export const MCP_TOOL_DEFINITIONS = [
  {
    name: 'get_live_context',
    description:
      "Returns the student's live Trivial browser state: active course, view, active exercise/card/boss (with rubric IDs & Lean 4 receipt), proof draft text, handwritten proof image path (if synced), and prerequisite status.",
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_progress_summary',
    description:
      'Returns course mastery breakdown by chapter, XP, semester week, due spaced-repetition exercises, and ranked Misconception Ledger.',
    inputSchema: {
      type: 'object',
      properties: {
        courseId: { type: 'string', description: 'Optional courseId (defaults to active course).' }
      }
    }
  },
  {
    name: 'get_curriculum_item',
    description:
      'Looks up any Trivial card, exercise (with rubric & Lean 4 theorem), or proof boss by exact ID or keyword search.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Exact ID (e.g. ana_ex_3_1) or search keyword.' },
        courseId: { type: 'string', description: 'Optional courseId.' }
      },
      required: ['query']
    }
  },
  {
    name: 'get_today_session',
    description:
      'Returns a prioritized offline study queue (~5–7 items) combining due SRS reviews, weak chapters, and top misconceptions.',
    inputSchema: {
      type: 'object',
      properties: {
        courseId: { type: 'string', description: 'Optional courseId.' },
        limit: { type: 'number', description: 'Max items (default 6).' }
      }
    }
  },
  {
    name: 'submit_proof_feedback',
    description:
      "Stages a structured proof critique + validated rubric criteria/mistake IDs back into Trivial's ProofWorkspace for the student to review and confirm (never silently mutates mastery).",
    inputSchema: {
      type: 'object',
      properties: {
        exerciseId: { type: 'string', description: 'Target exercise ID.' },
        courseId: { type: 'string', description: 'Optional courseId (defaults to active course).' },
        feedbackMarkdown: { type: 'string', description: 'KaTeX-compatible critique prose.' },
        criteriaIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Satisfied rubric criterion IDs.'
        },
        mistakeIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Flagged rubric common mistake IDs.'
        },
        suggestedRating: { type: 'string', enum: ['again', 'good', 'easy'] }
      },
      required: ['exerciseId', 'feedbackMarkdown']
    }
  }
];

function okTool(payload: unknown) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }]
  };
}

function errTool(message: string) {
  return {
    isError: true,
    content: [{ type: 'text', text: message }]
  };
}

const MAX_JSONRPC_BATCH = 32;

export function handleMcpJsonRpc(
  rawReq: unknown,
  store: TrivialCompanionStore
): JsonRpcResponse | JsonRpcResponse[] | null {
  if (Array.isArray(rawReq)) {
    if (rawReq.length === 0) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } };
    }
    if (rawReq.length > MAX_JSONRPC_BATCH) {
      return {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32600,
          message: `Batch size exceeds maximum of ${MAX_JSONRPC_BATCH}`
        }
      };
    }
    const replies: JsonRpcResponse[] = [];
    for (const entry of rawReq) {
      const r = handleSingleMcpJsonRpc(entry, store);
      if (r) replies.push(r);
    }
    return replies.length > 0 ? replies : null;
  }
  return handleSingleMcpJsonRpc(rawReq, store);
}

function handleSingleMcpJsonRpc(
  rawReq: unknown,
  store: TrivialCompanionStore
): JsonRpcResponse | null {
  if (!rawReq || typeof rawReq !== 'object' || Array.isArray(rawReq)) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request' }
    };
  }
  const req = rawReq as JsonRpcRequest;
  const hasId = req.id !== undefined;
  if (
    hasId &&
    req.id !== null &&
    typeof req.id !== 'string' &&
    (typeof req.id !== 'number' || !Number.isFinite(req.id))
  ) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request: id must be string, number, or null' }
    };
  }
  const id: string | number | null = hasId ? (req.id as string | number | null) : null;

  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string' || !req.method.trim()) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32600, message: 'Invalid Request' }
    };
  }
  if (
    req.params !== undefined &&
    (typeof req.params !== 'object' || req.params === null || Array.isArray(req.params))
  ) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32602, message: 'Invalid params: params must be an object' }
    };
  }

  const method = req.method;

  if (!hasId) {
    return null;
  }

  try {
    return dispatchMcpRequest(id, method, req.params, store);
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32603,
        message: err instanceof Error ? err.message : String(err)
      }
    };
  }
}

function dispatchMcpRequest(
  id: string | number | null,
  method: string,
  params: Record<string, unknown> | undefined,
  store: TrivialCompanionStore
): JsonRpcResponse {
  if (method === 'initialize') {
    const requestedProto =
      typeof params?.protocolVersion === 'string' ? params.protocolVersion : '2025-03-26';
    const negotiatedProto = SUPPORTED_MCP_PROTOCOLS.has(requestedProto)
      ? requestedProto
      : '2025-03-26';
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: negotiatedProto,
        capabilities: { tools: {} },
        serverInfo: {
          name: 'trivial-mcp',
          version: '1.0.0'
        }
      }
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOL_DEFINITIONS }
    };
  }

  if (method === 'tools/call') {
    const toolName = typeof params?.name === 'string' ? params.name : '';
    const rawArgs = params?.arguments;
    if (
      rawArgs !== undefined &&
      (typeof rawArgs !== 'object' || rawArgs === null || Array.isArray(rawArgs))
    ) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Invalid params: arguments must be an object' }
      };
    }
    const args = (rawArgs as Record<string, unknown> | undefined) || {};
    const live = store.readLiveState();
    const locale: Locale = live?.locale || 'de';

    if (toolName === 'get_live_context') {
      if (!live) {
        return {
          jsonrpc: '2.0',
          id,
          result: okTool({
            synced: false,
            message:
              'No live snapshot found yet at ~/.trivial/live-state.json. Enable Local Companion Sync in Trivial (Settings → Progress Backup → Cloud & MCP Sync) to stream live browser state.',
            availableCourses: loadAllCourses(locale).map((c) => ({
              courseId: c.courseId,
              title: getLocalized(c.title, locale)
            }))
          })
        };
      }
      const course = resolveCourse(live.activeCourseId, locale);
      const progress = live.progressByCourse[course.courseId];
      const activeExercise = live.activeExerciseId
        ? course.exercises.find((e) => e.id === live.activeExerciseId) || null
        : null;
      const activeCard = live.activeCardId
        ? course.cards.find((c) => c.id === live.activeCardId) || null
        : null;
      const activeBoss: ProofBoss | null = live.activeBossId
        ? course.bosses.find((b) => b.id === live.activeBossId) || null
        : null;
      const activeTargetCard: MathCard | null = live.activeTargetCardId
        ? course.cards.find((c) => c.id === live.activeTargetCardId) || null
        : null;

      const unlockedSet = new Set(progress?.unlockedIds || []);
      const highestUnlockedStageIdx = getHighestUnlockedStageIndex(
        course,
        unlockedSet,
        Boolean(live.sandboxMode)
      );
      const lockedChapters = live.sandboxMode
        ? []
        : course.chapterStages
            .filter(
              (st, idx) =>
                idx > highestUnlockedStageIdx &&
                !st.theoremIds.some((tid) => unlockedSet.has(tid))
            )
            .map((st) => getLocalized(st.shortTitle, locale));

      const prerequisites = computeLivePrerequisites({
        course,
        progress,
        activeExercise,
        activeCard,
        activeBoss,
        locale
      });

      return {
        jsonrpc: '2.0',
        id,
        result: okTool({
          synced: true,
          updatedAt: new Date(live.updatedAt).toISOString(),
          courseId: course.courseId,
          locale,
          notationHint: course.notationHint,
          view: live.view,
          sandboxMode: Boolean(live.sandboxMode),
          workspaceSnapshot: live.workspaceSnapshot || null,
          activeAtelierTarget: activeTargetCard
            ? {
                cardId: activeTargetCard.id,
                chapterRef: activeTargetCard.chapterRef,
                title: getCardTitle(activeTargetCard, locale),
                shortDesc: getCardShortDesc(activeTargetCard, locale),
                formulaLatex: activeTargetCard.formulaLatex || null,
                hintTier: live.atelierHintTier ?? 0
              }
            : null,
          lockedChapters,
          prerequisites,
          activeGuidedTier: live.activeGuidedTier,
          activeDraftText: live.activeDraftText || '',
          proofImagePath: live.proofImagePath || null,
          activeExercise: activeExercise ? formatExerciseDetail(activeExercise, locale) : null,
          activeCard: activeCard
            ? {
                id: activeCard.id,
                chapterRef: activeCard.chapterRef,
                title: getCardTitle(activeCard, locale),
                shortDesc: getCardShortDesc(activeCard, locale),
                formulaLatex: activeCard.formulaLatex || null
              }
            : null,
          activeBoss: activeBoss
            ? {
                id: activeBoss.id,
                tier: activeBoss.tier,
                title: getLocalized(activeBoss.title, locale),
                problemStatement: getLocalized(activeBoss.problemStatement, locale)
              }
            : null,
          progressSummary: summarizeProgress(course, progress, locale)
        })
      };
    }

    if (toolName === 'get_progress_summary') {
      const explicitId = typeof args.courseId === 'string' && args.courseId.trim() ? args.courseId.trim() : undefined;
      const course = resolveCourseStrict(explicitId, live?.activeCourseId, locale);
      if (!course) {
        return { jsonrpc: '2.0', id, result: errTool(`Unknown courseId '${explicitId}'.`) };
      }
      const progress = live?.progressByCourse?.[course.courseId];
      return {
        jsonrpc: '2.0',
        id,
        result: okTool(summarizeProgress(course, progress, locale))
      };
    }

    if (toolName === 'get_curriculum_item') {
      const q = typeof args.query === 'string' ? args.query.trim() : '';
      if (!q) return { jsonrpc: '2.0', id, result: errTool('Missing required string parameter: query') };
      const explicitId = typeof args.courseId === 'string' && args.courseId.trim() ? args.courseId.trim() : undefined;
      const course = resolveCourseStrict(explicitId, live?.activeCourseId, locale);
      if (!course) {
        return { jsonrpc: '2.0', id, result: errTool(`Unknown courseId '${explicitId}'.`) };
      }

      const exExact = course.exercises.find((e) => e.id === q);
      if (exExact) {
        return {
          jsonrpc: '2.0',
          id,
          result: okTool({ kind: 'exercise', item: formatExerciseDetail(exExact, locale) })
        };
      }
      const cardExact = course.cards.find((c) => c.id === q);
      if (cardExact) {
        return {
          jsonrpc: '2.0',
          id,
          result: okTool({
            kind: 'card',
            item: {
              id: cardExact.id,
              chapterRef: cardExact.chapterRef,
              category: cardExact.category,
              title: getCardTitle(cardExact, locale),
              shortDesc: getCardShortDesc(cardExact, locale),
              formulaLatex: cardExact.formulaLatex || null
            }
          })
        };
      }
      const bossExact = course.bosses.find((b) => b.id === q);
      if (bossExact) {
        return {
          jsonrpc: '2.0',
          id,
          result: okTool({
            kind: 'boss',
            item: {
              id: bossExact.id,
              tier: bossExact.tier,
              title: getLocalized(bossExact.title, locale),
              problemStatement: getLocalized(bossExact.problemStatement, locale),
              requiredTheoremIds: bossExact.requiredTheoremIds
            }
          })
        };
      }

      const low = q.toLowerCase();
      const matches = [
        ...course.exercises
          .filter(
            (e) =>
              getLocalized(e.title, locale).toLowerCase().includes(low) ||
              e.id.toLowerCase().includes(low)
          )
          .slice(0, 6)
          .map((e) => ({ kind: 'exercise', id: e.id, title: getLocalized(e.title, locale) })),
        ...course.cards
          .filter(
            (c) =>
              getCardTitle(c, locale).toLowerCase().includes(low) ||
              c.id.toLowerCase().includes(low)
          )
          .slice(0, 6)
          .map((c) => ({ kind: 'card', id: c.id, title: getCardTitle(c, locale) })),
        ...course.bosses
          .filter(
            (b) =>
              getLocalized(b.title, locale).toLowerCase().includes(low) ||
              b.id.toLowerCase().includes(low)
          )
          .slice(0, 4)
          .map((b) => ({ kind: 'boss', id: b.id, title: getLocalized(b.title, locale) }))
      ];
      return { jsonrpc: '2.0', id, result: okTool({ query: q, matches }) };
    }

    if (toolName === 'get_today_session') {
      const explicitId = typeof args.courseId === 'string' && args.courseId.trim() ? args.courseId.trim() : undefined;
      const limit =
        typeof args.limit === 'number' && Number.isFinite(args.limit) && args.limit > 0
          ? Math.min(12, Math.floor(args.limit))
          : 6;
      const course = resolveCourseStrict(explicitId, live?.activeCourseId, locale);
      if (!course) {
        return { jsonrpc: '2.0', id, result: errTool(`Unknown courseId '${explicitId}'.`) };
      }
      const rawProgress = live?.progressByCourse?.[course.courseId];
      const sandboxMode = Boolean(
        rawProgress?.sandboxMode ??
          (live && live.activeCourseId === course.courseId ? live.sandboxMode : false)
      );
      const effectiveProgress: CourseProgressState = rawProgress
        ? { ...rawProgress, sandboxMode }
        : {
            unlockedIds: [],
            defeatedBossIds: [],
            solvedExerciseIds: [],
            sandboxMode,
            exerciseMastery: {},
            xp: 0,
            comboStreak: 0,
            bestCombo: 0,
            dailyActivity: {},
            examHistory: []
          };

      const unlocked = new Set(effectiveProgress.unlockedIds || []);
      const unlockedStageIds = getUnlockedStageIds(course, unlocked, sandboxMode);
      const weekStageIds = new Set(
        getStagesForSemesterWeek(course, effectiveProgress.semesterWeek ?? null).map((s) => s.id)
      );
      const eligibleStageIds = new Set(
        Array.from(unlockedStageIds).filter((id) => weekStageIds.has(id))
      );
      const effectiveStageIds =
        eligibleStageIds.size > 0 ? eligibleStageIds : unlockedStageIds;

      const plan = buildTodaySessionQueue({
        course,
        progress: effectiveProgress,
        locale,
        semesterWeek: effectiveProgress.semesterWeek ?? null,
        limit
      });

      const items = plan.items.map((item) => {
        if (item.kind === 'flashcard') {
          const card = course.cards.find((c) => c.id === item.cardId);
          return {
            sessionItemId: item.id,
            category: item.kind,
            reason: item.reason,
            id: item.cardId,
            title: card ? getCardTitle(card, locale) : item.cardId,
            kind: 'flashcard'
          };
        }
        if (item.kind === 'prereq_card') {
          const card = course.cards.find((c) => c.id === item.cardId);
          return {
            sessionItemId: item.id,
            category: item.kind,
            reason: item.reason,
            id: item.cardId,
            title: card ? getCardTitle(card, locale) : item.cardId,
            kind: 'prereq_card',
            status: item.status
          };
        }
        if (item.kind === 'counterexample') {
          const drill = (course.counterexampleDrills || []).find((d) => d.id === item.drillId);
          return {
            sessionItemId: item.id,
            category: item.kind,
            reason: item.reason,
            id: `${item.drillId}:${item.hypId}`,
            drillId: item.drillId,
            hypId: item.hypId,
            misconceptionTag: item.misconceptionTag,
            title: drill ? getLocalized(drill.theoremTitle, locale) : item.drillId,
            kind: 'counterexample'
          };
        }
        const ex = course.exercises.find((e) => e.id === item.exerciseId);
        return {
          sessionItemId: item.id,
          category: item.kind,
          reason: item.reason,
          id: item.exerciseId,
          title: ex ? getLocalized(ex.title, locale) : item.exerciseId,
          kind: ex ? ex.kind : 'exercise',
          ...(item.misconceptionTag ? { misconceptionTag: item.misconceptionTag } : {})
        };
      });

      return {
        jsonrpc: '2.0',
        id,
        result: okTool({
          courseId: course.courseId,
          semesterWeek: plan.semesterWeek,
          estimatedMinutes: plan.estimatedMinutes,
          counts: plan.counts,
          unlockedStageIds: Array.from(effectiveStageIds),
          ...(effectiveStageIds.size === 0
            ? {
                note: 'No chapter exercises unlocked yet in Chapter Mode. Finish synthesizing the active chapter theorems in the Atelier (or enable Free Mode) to unlock exercises.'
              }
            : {}),
          items
        })
      };
    }

    if (toolName === 'submit_proof_feedback') {
      const exerciseId = typeof args.exerciseId === 'string' ? args.exerciseId.trim() : '';
      const feedbackMarkdown =
        typeof args.feedbackMarkdown === 'string'
          ? args.feedbackMarkdown.trim().slice(0, MAX_FEEDBACK_CHARS)
          : '';
      if (!exerciseId || !feedbackMarkdown) {
        return {
          jsonrpc: '2.0',
          id,
          result: errTool('Both exerciseId and feedbackMarkdown string parameters are required.')
        };
      }
      const explicitId = typeof args.courseId === 'string' && args.courseId.trim() ? args.courseId.trim() : undefined;
      const course = resolveCourseStrict(explicitId, live?.activeCourseId, locale);
      if (!course) {
        return { jsonrpc: '2.0', id, result: errTool(`Unknown courseId '${explicitId}'.`) };
      }
      const ex = course.exercises.find((e) => e.id === exerciseId);
      if (!ex) {
        return {
          jsonrpc: '2.0',
          id,
          result: errTool(`Exercise '${exerciseId}' not found in course '${course.courseId}'.`)
        };
      }
      const validCr = new Set((ex.rubric?.criteria || []).map((c) => c.id));
      const validMk = new Set((ex.rubric?.commonMistakes || []).map((m) => m.id));
      const rawCr = Array.isArray(args.criteriaIds) ? args.criteriaIds.slice(0, MAX_RUBRIC_IDS) : [];
      const rawMk = Array.isArray(args.mistakeIds) ? args.mistakeIds.slice(0, MAX_RUBRIC_IDS) : [];
      const criteriaIds: string[] = [];
      const mistakeIds: string[] = [];
      let invalidCount = 0;
      for (const x of rawCr) {
        if (typeof x !== 'string') continue;
        if (ex.rubric && validCr.has(x)) {
          if (!criteriaIds.includes(x)) criteriaIds.push(x);
        } else {
          invalidCount += 1;
        }
      }
      for (const x of rawMk) {
        if (typeof x !== 'string') continue;
        if (ex.rubric && validMk.has(x)) {
          if (!mistakeIds.includes(x)) mistakeIds.push(x);
        } else {
          invalidCount += 1;
        }
      }
      const ratingRaw =
        typeof args.suggestedRating === 'string' ? args.suggestedRating.toLowerCase() : undefined;
      const suggestedRating =
        ratingRaw === 'again' || ratingRaw === 'good' || ratingRaw === 'easy' ? ratingRaw : undefined;

      const staged = store.addCritique({
        id: crypto.randomUUID(),
        courseId: course.courseId,
        exerciseId: ex.id,
        createdAt: Date.now(),
        source: 'mcp',
        critique: {
          feedbackMarkdown,
          criteriaIds,
          mistakeIds,
          suggestedRating,
          invalidCriteriaCount: invalidCount,
          hasStructuredBlock: Boolean(ex.rubric)
        }
      });
      return {
        jsonrpc: '2.0',
        id,
        result: okTool({
          staged: true,
          id: staged.id,
          exerciseId: ex.id,
          criteriaIds,
          mistakeIds,
          ignoredUnknownIds: invalidCount,
          message:
            'Critique staged! The student will see "AI critique ready via MCP" in Trivial ProofWorkspace to review & confirm.'
        })
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32602, message: `Unknown tool: ${toolName}` }
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}
