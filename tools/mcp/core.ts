/**
 * Shared hosting-agnostic core for Trivial's Local Companion (`tools/companion.ts`)
 * and standalone stdio MCP server (`tools/mcp-server.ts`).
 *
 * Pure Node.js 22 native TypeScript (zero extra dependencies).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assembleCourseFromRaw,
  mergeLocaleOverlay,
  type RawBossesFile,
  type RawCounterexamplesFile,
  type RawCourseMeta,
  type RawExercisesFile,
  type RawStageFile,
  type TranslationLocale
} from '../../src/data/courseAssembly.ts';
import type {
  CourseData,
  CourseProgressState,
  Locale,
  MathCard,
  PracticeExercise,
  ProofBoss,
  StagedProofCritique
} from '../../src/types.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONTENT_DIR = path.join(ROOT, 'content');

export const DEFAULT_TRIVIAL_HOME = path.join(os.homedir(), '.trivial');
export const MAX_STAGED_CRITIQUES = 20;
export const MAX_IMAGE_BYTES = 1_500_000;

export interface LiveStateSnapshot {
  updatedAt: number;
  activeCourseId: string;
  locale: Locale;
  view: string;
  sandboxMode?: boolean;
  workspaceSnapshot?: string | null;
  activeTargetCardId?: string | null;
  atelierHintTier?: number;
  activeExerciseId?: string | null;
  activeCardId?: string | null;
  activeBossId?: string | null;
  activeGuidedTier?: string | null;
  activeDraftText?: string;
  proofImagePath?: string | null;
  progressByCourse: Record<string, CourseProgressState>;
}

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

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function atomicWriteJson(targetPath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

export function getTrivialHomeDir(): string {
  return process.env.TRIVIAL_HOME?.trim() || DEFAULT_TRIVIAL_HOME;
}

export function getOrCreateCompanionToken(homeDir: string = getTrivialHomeDir()): string {
  fs.mkdirSync(homeDir, { recursive: true });
  const tokenPath = path.join(homeDir, 'companion-token');
  if (fs.existsSync(tokenPath)) {
    const existing = fs.readFileSync(tokenPath, 'utf8').trim();
    if (existing.length >= 16) return existing;
  }
  const token = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(tokenPath, token + '\n', { encoding: 'utf8', mode: 0o600 });
  return token;
}

function loadCourseWithOverlay(courseSlug: string, locale: Locale): CourseData {
  const courseDir = path.join(CONTENT_DIR, courseSlug);
  const meta = readJsonFile<RawCourseMeta>(path.join(courseDir, 'course.json'));
  const stages = meta.stageFiles.map((fn) =>
    readJsonFile<RawStageFile>(path.join(courseDir, 'stages', fn))
  );
  const exercises = meta.stageFiles.map((fn) => {
    const p = path.join(courseDir, 'exercises', fn);
    return fs.existsSync(p) ? readJsonFile<RawExercisesFile>(p) : { exercises: [] };
  });
  const bossesPath = path.join(courseDir, 'bosses.json');
  const bosses = fs.existsSync(bossesPath) ? readJsonFile<RawBossesFile>(bossesPath) : {};
  const cePath = path.join(courseDir, 'counterexamples.json');
  const counterexamples = fs.existsSync(cePath)
    ? readJsonFile<RawCounterexamplesFile>(cePath)
    : {};

  if (locale !== 'de') {
    const loc = locale as TranslationLocale;
    const locDir = path.join(courseDir, 'locales', loc);
    if (fs.existsSync(locDir)) {
      const ovMeta = path.join(locDir, 'course.json');
      if (fs.existsSync(ovMeta)) mergeLocaleOverlay(meta, readJsonFile<unknown>(ovMeta), loc);
      meta.stageFiles.forEach((fn, idx) => {
        const sp = path.join(locDir, 'stages', fn);
        if (fs.existsSync(sp)) mergeLocaleOverlay(stages[idx], readJsonFile<unknown>(sp), loc);
        const ep = path.join(locDir, 'exercises', fn);
        if (fs.existsSync(ep)) mergeLocaleOverlay(exercises[idx], readJsonFile<unknown>(ep), loc);
      });
      const ovBosses = path.join(locDir, 'bosses.json');
      if (fs.existsSync(ovBosses)) mergeLocaleOverlay(bosses, readJsonFile<unknown>(ovBosses), loc);
      const ovCe = path.join(locDir, 'counterexamples.json');
      if (fs.existsSync(ovCe)) mergeLocaleOverlay(counterexamples, readJsonFile<unknown>(ovCe), loc);
    }
  }
  return assembleCourseFromRaw({ meta, stages, bosses, exercises, counterexamples });
}

const cachedCoursesByLocale = new Map<Locale, CourseData[]>();

export function loadAllCourses(locale: Locale = 'de'): CourseData[] {
  const safeLocale: Locale =
    locale === 'en' || locale === 'fr' || locale === 'it' ? locale : 'de';
  const hit = cachedCoursesByLocale.get(safeLocale);
  if (hit) return hit;
  const slugs = fs
    .readdirSync(CONTENT_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(CONTENT_DIR, d.name, 'course.json')))
    .map((d) => d.name)
    .sort();
  const loaded = slugs.map((slug) => loadCourseWithOverlay(slug, safeLocale));
  cachedCoursesByLocale.set(safeLocale, loaded);
  return loaded;
}

function getLocalized(
  map: Partial<Record<Locale, string>> | undefined,
  locale: Locale
): string {
  if (!map) return '';
  return map[locale] || map.de || map.en || '';
}

function getCardTitle(card: MathCard, locale: Locale): string {
  const txt = card.text[locale] || card.text.de || card.text.en;
  return txt?.title || card.id;
}

function getCardShortDesc(card: MathCard, locale: Locale): string {
  const txt = card.text[locale] || card.text.de || card.text.en;
  return txt?.shortDesc || '';
}

function decodeSafeImageDataUrl(dataUrl: string): { ext: string; buf: Buffer } | null {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const mime = m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return null;
  // Basic magic byte verification
  if (mime === 'image/png' && (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47)) {
    return null;
  }
  if (mime === 'image/jpeg' && (buf[0] !== 0xff || buf[1] !== 0xd8)) {
    return null;
  }
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  return { ext, buf };
}

export class TrivialCompanionStore {
  readonly homeDir: string;
  readonly statePath: string;
  readonly critiquesPath: string;

  constructor(homeDir: string = getTrivialHomeDir()) {
    this.homeDir = homeDir;
    this.statePath = path.join(homeDir, 'live-state.json');
    this.critiquesPath = path.join(homeDir, 'pending-critiques.json');
  }

  readLiveState(): LiveStateSnapshot | null {
    try {
      if (!fs.existsSync(this.statePath)) return null;
      return readJsonFile<LiveStateSnapshot>(this.statePath);
    } catch {
      return null;
    }
  }

  saveLiveState(raw: Record<string, unknown>): LiveStateSnapshot {
    fs.mkdirSync(this.homeDir, { recursive: true });
    let proofImagePath: string | null = null;
    const pngPath = path.join(this.homeDir, 'live-proof.png');
    if (typeof raw.proofImageDataUrl === 'string' && raw.proofImageDataUrl.trim()) {
      const decoded = decodeSafeImageDataUrl(raw.proofImageDataUrl);
      if (decoded) {
        const outPath = path.join(this.homeDir, `live-proof.${decoded.ext}`);
        fs.writeFileSync(outPath, decoded.buf);
        proofImagePath = outPath;
      }
    } else if (fs.existsSync(pngPath)) {
      try {
        fs.unlinkSync(pngPath);
      } catch {
        // Ignore cleanup errors
      }
    }

    const loc: Locale =
      raw.locale === 'en' || raw.locale === 'fr' || raw.locale === 'it' || raw.locale === 'de'
        ? raw.locale
        : 'de';

    const snapshot: LiveStateSnapshot = {
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
      activeCourseId:
        typeof raw.activeCourseId === 'string' ? raw.activeCourseId : 'trivial_analysis1_v1',
      locale: loc,
      view: typeof raw.view === 'string' ? raw.view : 'atelier',
      sandboxMode: Boolean(raw.sandboxMode),
      workspaceSnapshot: typeof raw.workspaceSnapshot === 'string' ? raw.workspaceSnapshot : null,
      activeTargetCardId: typeof raw.activeTargetCardId === 'string' ? raw.activeTargetCardId : null,
      atelierHintTier: typeof raw.atelierHintTier === 'number' ? raw.atelierHintTier : 0,
      activeExerciseId: typeof raw.activeExerciseId === 'string' ? raw.activeExerciseId : null,
      activeCardId: typeof raw.activeCardId === 'string' ? raw.activeCardId : null,
      activeBossId: typeof raw.activeBossId === 'string' ? raw.activeBossId : null,
      activeGuidedTier: typeof raw.activeGuidedTier === 'string' ? raw.activeGuidedTier : null,
      activeDraftText: typeof raw.activeDraftText === 'string' ? raw.activeDraftText : '',
      proofImagePath,
      progressByCourse:
        raw.progressByCourse && typeof raw.progressByCourse === 'object' && !Array.isArray(raw.progressByCourse)
          ? (raw.progressByCourse as Record<string, CourseProgressState>)
          : {}
    };
    atomicWriteJson(this.statePath, snapshot);
    return snapshot;
  }

  readCritiques(): StagedProofCritique[] {
    try {
      if (!fs.existsSync(this.critiquesPath)) return [];
      const arr = readJsonFile<StagedProofCritique[]>(this.critiquesPath);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  addCritique(item: StagedProofCritique): StagedProofCritique {
    const existing = this.readCritiques().filter(
      (c) => !(c.courseId === item.courseId && c.exerciseId === item.exerciseId)
    );
    const next = [...existing, item].slice(-MAX_STAGED_CRITIQUES);
    atomicWriteJson(this.critiquesPath, next);
    return item;
  }

  deleteCritique(id: string): boolean {
    const existing = this.readCritiques();
    const next = existing.filter((c) => c.id !== id);
    if (next.length === existing.length) return false;
    atomicWriteJson(this.critiquesPath, next);
    return true;
  }
}

function resolveCourse(courseId: string | undefined, locale: Locale): CourseData {
  const courses = loadAllCourses(locale);
  if (courseId) {
    const found = courses.find((c) => c.courseId === courseId);
    if (found) return found;
  }
  return courses[0];
}

function summarizeProgress(course: CourseData, progress: CourseProgressState | undefined, locale: Locale) {
  const unlocked = new Set(progress?.unlockedIds || []);
  const solved = new Set(progress?.solvedExerciseIds || []);
  const defeated = new Set(progress?.defeatedBossIds || []);
  const mastery = progress?.exerciseMastery || {};
  const misconceptions = Object.entries(progress?.misconceptionLog || {})
    .filter(([, r]) => r && r.count > 0)
    .map(([tag, r]) => ({ tag, count: r?.count ?? 0, lastSeenAt: r?.lastSeenAt ?? 0 }))
    .sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt);

  const now = Date.now();
  const dueExercises = course.exercises.filter((ex) => {
    const rec = mastery[ex.id];
    return Boolean(rec && rec.nextReviewAt > 0 && rec.nextReviewAt <= now);
  });

  const chapters = course.chapterStages.map((st) => {
    const stEx = course.exercises.filter((e) => e.stageId === st.id);
    const stSolved = stEx.filter((e) => solved.has(e.id)).length;
    const stThmUnlocked = st.theoremIds.filter((id) => unlocked.has(id)).length;
    return {
      stageId: st.id,
      title: getLocalized(st.shortTitle, locale),
      semesterWeeks: st.semesterWeeks || [],
      theoremsUnlocked: `${stThmUnlocked}/${st.theoremIds.length}`,
      exercisesSolved: `${stSolved}/${stEx.length}`
    };
  });

  return {
    courseId: course.courseId,
    title: getLocalized(course.title, locale),
    notationHint: course.notationHint,
    xp: progress?.xp ?? 0,
    semesterWeek: progress?.semesterWeek ?? null,
    unlockedCards: unlocked.size,
    solvedExercises: `${solved.size}/${course.exercises.length}`,
    defeatedBosses: `${defeated.size}/${course.bosses.length}`,
    dueExercisesCount: dueExercises.length,
    dueExerciseIds: dueExercises.slice(0, 12).map((e) => e.id),
    misconceptions,
    chapters
  };
}

function formatExerciseDetail(ex: PracticeExercise, locale: Locale) {
  return {
    id: ex.id,
    stageId: ex.stageId,
    difficulty: ex.difficulty,
    kind: ex.kind,
    title: getLocalized(ex.title, locale),
    prompt: getLocalized(ex.prompt, locale),
    relatedCardIds: ex.relatedCardIds,
    hints: ex.hints.map((h) => getLocalized(h, locale)),
    solution: getLocalized(ex.solution, locale),
    rubric: ex.rubric
      ? {
          maxPoints: ex.rubric.maxPoints,
          criteria: ex.rubric.criteria.map((c) => ({
            id: c.id,
            points: c.points,
            label: getLocalized(c.label, locale),
            misconceptionTag: c.misconceptionTag
          })),
          commonMistakes: (ex.rubric.commonMistakes || []).map((m) => ({
            id: m.id,
            fatal: m.fatal,
            label: getLocalized(m.label, locale),
            misconceptionTag: m.misconceptionTag
          }))
        }
      : null,
    leanVerification: ex.verification
      ? { theoremName: ex.verification.theoremName, engine: ex.verification.engine }
      : null
  };
}

export const MCP_TOOL_DEFINITIONS = [
  {
    name: 'get_live_context',
    description:
      'Returns the student\'s live Trivial browser state: active course, view, active exercise/card/boss (with rubric IDs & Lean 4 receipt), proof draft text, handwritten proof image path (if synced), and prerequisite status.',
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
      'Stages a structured proof critique + validated rubric criteria/mistake IDs back into Trivial\'s ProofWorkspace for the student to review and confirm (never silently mutates mastery).',
    inputSchema: {
      type: 'object',
      properties: {
        exerciseId: { type: 'string', description: 'Target exercise ID.' },
        courseId: { type: 'string', description: 'Optional courseId (defaults to active course).' },
        feedbackMarkdown: { type: 'string', description: 'KaTeX-compatible critique prose.' },
        criteriaIds: { type: 'array', items: { type: 'string' }, description: 'Satisfied rubric criterion IDs.' },
        mistakeIds: { type: 'array', items: { type: 'string' }, description: 'Flagged rubric common mistake IDs.' },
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

export function handleMcpJsonRpc(
  req: JsonRpcRequest,
  store: TrivialCompanionStore
): JsonRpcResponse | null {
  const id = req.id ?? null;
  const method = req.method || '';

  // Notifications have no response
  if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
    return null;
  }

  if (method === 'initialize') {
    const requestedProto =
      typeof req.params?.protocolVersion === 'string' ? req.params.protocolVersion : '2025-03-26';
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: requestedProto,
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
    const toolName = String(req.params?.name || '');
    const args =
      req.params?.arguments && typeof req.params.arguments === 'object'
        ? (req.params.arguments as Record<string, unknown>)
        : {};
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

      // Compute locked future chapters & upstream prerequisite statuses
      const unlockedSet = new Set(progress?.unlockedIds || []);
      let highestUnlockedStageIdx = 0;
      course.chapterStages.forEach((st, idx) => {
        if (st.theoremIds.some((tid) => unlockedSet.has(tid)) && idx > highestUnlockedStageIdx) {
          highestUnlockedStageIdx = idx;
        }
      });
      const lockedChapters = live.sandboxMode
        ? []
        : course.chapterStages
            .filter(
              (st, idx) =>
                idx > highestUnlockedStageIdx &&
                !st.theoremIds.some((tid) => unlockedSet.has(tid))
            )
            .map((st) => getLocalized(st.shortTitle, locale));

      const incoming = new Map<string, string[]>();
      for (const r of course.recipes) {
        if (!incoming.has(r.outputCardId)) incoming.set(r.outputCardId, []);
        incoming.get(r.outputCardId)!.push(r.inputs[0], r.inputs[1]);
      }
      const seeds: string[] = [];
      const excludeSelf = new Set<string>();
      if (activeExercise) {
        seeds.push(...activeExercise.relatedCardIds);
      } else if (activeCard) {
        excludeSelf.add(activeCard.id);
        seeds.push(...(incoming.get(activeCard.id) || []));
      } else if (activeBoss) {
        seeds.push(...activeBoss.requiredTheoremIds);
      }
      const visited = new Set<string>();
      const queue: Array<{ id: string; depth: number }> = [];
      for (const sid of seeds) {
        if (!visited.has(sid) && !excludeSelf.has(sid)) {
          visited.add(sid);
          queue.push({ id: sid, depth: 0 });
        }
      }
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (cur.depth >= 3) continue;
        for (const prev of incoming.get(cur.id) || []) {
          if (!visited.has(prev) && !excludeSelf.has(prev)) {
            visited.add(prev);
            queue.push({ id: prev, depth: cur.depth + 1 });
          }
        }
      }
      const prerequisites = Array.from(visited)
        .map((cid) => course.cards.find((c) => c.id === cid))
        .filter((c): c is MathCard => Boolean(c && c.category !== 'auxiliary'))
        .map((c) => ({
          cardId: c.id,
          title: getCardTitle(c, locale),
          chapterRef: c.chapterRef,
          status: !unlockedSet.has(c.id)
            ? 'locked'
            : progress?.cardRecall?.[c.id]?.lastRating === 'again'
            ? 'weak'
            : 'known'
        }))
        .slice(0, 10);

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
      const courseId = typeof args.courseId === 'string' ? args.courseId : live?.activeCourseId;
      const course = resolveCourse(courseId, locale);
      const progress = live?.progressByCourse[course.courseId];
      return {
        jsonrpc: '2.0',
        id,
        result: okTool(summarizeProgress(course, progress, locale))
      };
    }

    if (toolName === 'get_curriculum_item') {
      const q = String(args.query || '').trim();
      if (!q) return { jsonrpc: '2.0', id, result: errTool('Missing required parameter: query') };
      const courseId = typeof args.courseId === 'string' ? args.courseId : live?.activeCourseId;
      const course = resolveCourse(courseId, locale);

      const exExact = course.exercises.find((e) => e.id === q);
      if (exExact) {
        return { jsonrpc: '2.0', id, result: okTool({ kind: 'exercise', item: formatExerciseDetail(exExact, locale) }) };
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
          .filter((e) => getLocalized(e.title, locale).toLowerCase().includes(low) || e.id.toLowerCase().includes(low))
          .slice(0, 6)
          .map((e) => ({ kind: 'exercise', id: e.id, title: getLocalized(e.title, locale) })),
        ...course.cards
          .filter((c) => getCardTitle(c, locale).toLowerCase().includes(low) || c.id.toLowerCase().includes(low))
          .slice(0, 6)
          .map((c) => ({ kind: 'card', id: c.id, title: getCardTitle(c, locale) }))
      ];
      return { jsonrpc: '2.0', id, result: okTool({ query: q, matches }) };
    }

    if (toolName === 'get_today_session') {
      const courseId = typeof args.courseId === 'string' ? args.courseId : live?.activeCourseId;
      const limit = typeof args.limit === 'number' && args.limit > 0 ? Math.min(12, Math.floor(args.limit)) : 6;
      const course = resolveCourse(courseId, locale);
      const progress = live?.progressByCourse[course.courseId];
      const solved = new Set(progress?.solvedExerciseIds || []);
      const summary = summarizeProgress(course, progress, locale);
      const topMisc = summary.misconceptions[0]?.tag;

      const items: Array<{ reason: string; id: string; title: string; kind: string }> = [];
      for (const idDue of summary.dueExerciseIds.slice(0, 2)) {
        const ex = course.exercises.find((e) => e.id === idDue);
        if (ex) items.push({ reason: 'due_review', id: ex.id, title: getLocalized(ex.title, locale), kind: ex.kind });
      }
      if (topMisc) {
        const miscEx = course.exercises.find(
          (e) => e.misconceptionTag === topMisc && !solved.has(e.id) && !items.some((i) => i.id === e.id)
        );
        if (miscEx) {
          items.push({
            reason: `misconception:${topMisc}`,
            id: miscEx.id,
            title: getLocalized(miscEx.title, locale),
            kind: miscEx.kind
          });
        }
      }
      for (const ex of course.exercises) {
        if (items.length >= limit) break;
        if (!solved.has(ex.id) && !items.some((i) => i.id === ex.id)) {
          items.push({ reason: 'next_unsolved', id: ex.id, title: getLocalized(ex.title, locale), kind: ex.kind });
        }
      }
      return {
        jsonrpc: '2.0',
        id,
        result: okTool({
          courseId: course.courseId,
          semesterWeek: progress?.semesterWeek ?? null,
          items: items.slice(0, limit)
        })
      };
    }

    if (toolName === 'submit_proof_feedback') {
      const exerciseId = String(args.exerciseId || '').trim();
      const feedbackMarkdown = String(args.feedbackMarkdown || '').trim();
      if (!exerciseId || !feedbackMarkdown) {
        return {
          jsonrpc: '2.0',
          id,
          result: errTool('Both exerciseId and feedbackMarkdown are required.')
        };
      }
      const courseId = typeof args.courseId === 'string' ? args.courseId : live?.activeCourseId;
      const course = resolveCourse(courseId, locale);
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
      const rawCr = Array.isArray(args.criteriaIds) ? args.criteriaIds : [];
      const rawMk = Array.isArray(args.mistakeIds) ? args.mistakeIds : [];
      const criteriaIds: string[] = [];
      const mistakeIds: string[] = [];
      let invalidCount = 0;
      for (const x of rawCr) {
        if (typeof x !== 'string') continue;
        if (!ex.rubric || validCr.has(x)) {
          if (!criteriaIds.includes(x)) criteriaIds.push(x);
        } else {
          invalidCount += 1;
        }
      }
      for (const x of rawMk) {
        if (typeof x !== 'string') continue;
        if (!ex.rubric || validMk.has(x)) {
          if (!mistakeIds.includes(x)) mistakeIds.push(x);
        } else {
          invalidCount += 1;
        }
      }
      const ratingRaw = typeof args.suggestedRating === 'string' ? args.suggestedRating.toLowerCase() : undefined;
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
            'Critique staged! The student will see "AI critique ready from Gemini CLI" in Trivial ProofWorkspace to review & confirm.'
        })
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unknown tool: ${toolName}` }
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}
