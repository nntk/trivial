import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CourseProgressState, Locale, StagedProofCritique } from '../../src/types.ts';

export const DEFAULT_TRIVIAL_HOME = path.join(os.homedir(), '.trivial');
export const MAX_STAGED_CRITIQUES = 20;
export const MAX_IMAGE_BYTES = 1_500_000;
const PROOF_IMAGE_EXTS = ['png', 'jpg', 'webp'] as const;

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

export function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

const sleepBuf = new Int32Array(new SharedArrayBuffer(4));
function sleepSyncMs(ms: number): void {
  Atomics.wait(sleepBuf, 0, 0, ms);
}

function renameWithRetry(src: string, dest: string): void {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') {
        sleepSyncMs(15 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function ensurePrivateDir(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(dirPath, 0o700);
    } catch {
      // Ignore chmod errors on restricted filesystems
    }
  }
}

function atomicWriteBuffer(targetPath: string, data: Buffer | string): void {
  ensurePrivateDir(path.dirname(targetPath));
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    if (typeof data === 'string') {
      fs.writeFileSync(tmpPath, data, { encoding: 'utf8', mode: 0o600 });
    } else {
      fs.writeFileSync(tmpPath, data, { mode: 0o600 });
    }
    renameWithRetry(tmpPath, targetPath);
    if (process.platform !== 'win32') {
      try {
        fs.chmodSync(targetPath, 0o600);
      } catch {
        // Ignore chmod errors
      }
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore temp cleanup errors
    }
    throw err;
  }
}

function atomicWriteJson(targetPath: string, data: unknown): void {
  atomicWriteBuffer(targetPath, JSON.stringify(data, null, 2) + '\n');
}

function withFileLock<T>(lockPath: string, fn: () => T): T {
  ensurePrivateDir(path.dirname(lockPath));
  const lockToken = `${process.pid}:${crypto.randomBytes(6).toString('hex')}`;
  let acquired = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx', 0o600);
      try {
        fs.writeSync(fd, lockToken);
      } finally {
        fs.closeSync(fd);
      }
      acquired = true;
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'EEXIST') break;
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > 5_000) {
          const stalePath = `${lockPath}.stale.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
          try {
            fs.renameSync(lockPath, stalePath);
            fs.unlinkSync(stalePath);
          } catch {
            // Another process already claimed/removed the stale lock
          }
          continue;
        }
      } catch {
        continue;
      }
      sleepSyncMs(15);
    }
  }
  if (!acquired) {
    throw new Error('Could not acquire companion store lock (timeout).');
  }
  try {
    return fn();
  } finally {
    try {
      if (fs.existsSync(lockPath) && fs.readFileSync(lockPath, 'utf8') === lockToken) {
        fs.unlinkSync(lockPath);
      }
    } catch {
      // Ignore lock cleanup errors
    }
  }
}

export function getTrivialHomeDir(): string {
  return process.env.TRIVIAL_HOME?.trim() || DEFAULT_TRIVIAL_HOME;
}

export function getOrCreateCompanionToken(homeDir: string = getTrivialHomeDir()): string {
  ensurePrivateDir(homeDir);
  const tokenPath = path.join(homeDir, 'companion-token');
  const readExisting = (): string | null => {
    try {
      const existing = fs.readFileSync(tokenPath, 'utf8').trim();
      if (existing.length >= 16) {
        if (process.platform !== 'win32') {
          try {
            fs.chmodSync(tokenPath, 0o600);
          } catch {
            // Ignore chmod errors
          }
        }
        return existing;
      }
    } catch {
      // Not present or unreadable
    }
    return null;
  };

  const first = readExisting();
  if (first) return first;

  const token = crypto.randomBytes(24).toString('hex');
  try {
    fs.writeFileSync(tokenPath, token + '\n', { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    return token;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'EEXIST') {
      const raced = readExisting();
      if (raced) return raced;
    }
    atomicWriteBuffer(tokenPath, token + '\n');
    return token;
  }
}

function decodeSafeImageDataUrl(dataUrl: string): { ext: string; buf: Buffer } | null {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const mime = m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return null;
  if (
    mime === 'image/png' &&
    (buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47)
  ) {
    return null;
  }
  if (
    mime === 'image/jpeg' &&
    (buf.length < 3 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff)
  ) {
    return null;
  }
  if (
    mime === 'image/webp' &&
    (buf.length < 12 ||
      buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      buf.subarray(8, 12).toString('ascii') !== 'WEBP')
  ) {
    return null;
  }
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  return { ext, buf };
}

const MAX_ACTIVE_DRAFT_CHARS = 64_000;
const MAX_WORKSPACE_SNAPSHOT_CHARS = 16_000;

function stripDangerousKeys(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item, depth + 1));
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = stripDangerousKeys(v, depth + 1);
  }
  return clean;
}

function sanitizeProgressMap(raw: unknown): Record<string, CourseProgressState> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, CourseProgressState> = {};
  for (const [cid, val] of Object.entries(raw as Record<string, unknown>)) {
    if (cid === '__proto__' || cid === 'constructor' || cid === 'prototype') continue;
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const p = val as Record<string, unknown>;
    const toStringArray = (x: unknown): string[] =>
      Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : [];
    const toPlainObj = <T>(x: unknown): Record<string, T> =>
      x && typeof x === 'object' && !Array.isArray(x)
        ? (stripDangerousKeys(x) as Record<string, T>)
        : {};
    out[cid] = {
      unlockedIds: toStringArray(p.unlockedIds),
      defeatedBossIds: toStringArray(p.defeatedBossIds),
      solvedExerciseIds: toStringArray(p.solvedExerciseIds),
      solvedCounterexampleKeys: toStringArray(p.solvedCounterexampleKeys),
      missedCounterexampleKeys: toStringArray(p.missedCounterexampleKeys),
      sandboxMode: Boolean(p.sandboxMode),
      exerciseMastery: toPlainObj(p.exerciseMastery),
      cardRecall: toPlainObj(p.cardRecall),
      misconceptionLog: toPlainObj(p.misconceptionLog),
      flashcardStageByCard: toPlainObj(p.flashcardStageByCard),
      guidedTierByExercise: toPlainObj(p.guidedTierByExercise),
      completedVisualChallenges: toStringArray(p.completedVisualChallenges),
      semesterWeek:
        typeof p.semesterWeek === 'number' &&
        Number.isInteger(p.semesterWeek) &&
        p.semesterWeek >= 1 &&
        p.semesterWeek <= 14
          ? p.semesterWeek
          : null,
      xp: typeof p.xp === 'number' && Number.isFinite(p.xp) ? Math.max(0, Math.floor(p.xp)) : 0,
      comboStreak:
        typeof p.comboStreak === 'number' && Number.isFinite(p.comboStreak)
          ? Math.max(0, Math.floor(p.comboStreak))
          : 0,
      bestCombo:
        typeof p.bestCombo === 'number' && Number.isFinite(p.bestCombo)
          ? Math.max(0, Math.floor(p.bestCombo))
          : 0,
      dailyActivity: toPlainObj(p.dailyActivity),
      examHistory: Array.isArray(p.examHistory)
        ? (stripDangerousKeys(p.examHistory.slice(-30)) as CourseProgressState['examHistory'])
        : []
    };
  }
  return out;
}

export class TrivialCompanionStore {
  readonly homeDir: string;
  readonly statePath: string;
  readonly critiquesPath: string;
  private readonly stateLockPath: string;
  private readonly critiquesLockPath: string;

  constructor(homeDir: string = getTrivialHomeDir()) {
    this.homeDir = homeDir;
    this.statePath = path.join(homeDir, 'live-state.json');
    this.critiquesPath = path.join(homeDir, 'pending-critiques.json');
    this.stateLockPath = path.join(homeDir, 'live-state.lock');
    this.critiquesLockPath = path.join(homeDir, 'pending-critiques.lock');
  }

  readLiveState(): LiveStateSnapshot | null {
    try {
      if (!fs.existsSync(this.statePath)) return null;
      const raw = readJsonFile<Record<string, unknown>>(this.statePath);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
      const updatedAt =
        typeof raw.updatedAt === 'number' &&
        Number.isFinite(raw.updatedAt) &&
        raw.updatedAt >= 0 &&
        raw.updatedAt <= 8.64e15
          ? raw.updatedAt
          : Date.now();
      const loc: Locale =
        raw.locale === 'en' || raw.locale === 'fr' || raw.locale === 'it' || raw.locale === 'de'
          ? raw.locale
          : 'de';
      return {
        updatedAt,
        activeCourseId:
          typeof raw.activeCourseId === 'string' ? raw.activeCourseId : 'trivial_analysis1_v1',
        locale: loc,
        view: typeof raw.view === 'string' ? raw.view : 'atelier',
        sandboxMode: Boolean(raw.sandboxMode),
        workspaceSnapshot: typeof raw.workspaceSnapshot === 'string' ? raw.workspaceSnapshot : null,
        activeTargetCardId: typeof raw.activeTargetCardId === 'string' ? raw.activeTargetCardId : null,
        atelierHintTier:
          typeof raw.atelierHintTier === 'number' && Number.isFinite(raw.atelierHintTier)
            ? Math.min(3, Math.max(0, Math.floor(raw.atelierHintTier)))
            : 0,
        activeExerciseId: typeof raw.activeExerciseId === 'string' ? raw.activeExerciseId : null,
        activeCardId: typeof raw.activeCardId === 'string' ? raw.activeCardId : null,
        activeBossId: typeof raw.activeBossId === 'string' ? raw.activeBossId : null,
        activeGuidedTier: typeof raw.activeGuidedTier === 'string' ? raw.activeGuidedTier : null,
        activeDraftText: typeof raw.activeDraftText === 'string' ? raw.activeDraftText : '',
        proofImagePath: typeof raw.proofImagePath === 'string' ? raw.proofImagePath : null,
        progressByCourse: sanitizeProgressMap(raw.progressByCourse)
      };
    } catch {
      return null;
    }
  }

  saveLiveState(raw: Record<string, unknown>): LiveStateSnapshot {
    return withFileLock(this.stateLockPath, () => {
      ensurePrivateDir(this.homeDir);

      const serverNow = Date.now();
      const maxFutureTs = serverNow + 60_000;
      const rawUpdatedAt = raw.updatedAt;
      const updatedAt =
        typeof rawUpdatedAt === 'number' &&
        Number.isFinite(rawUpdatedAt) &&
        rawUpdatedAt >= 0 &&
        rawUpdatedAt <= maxFutureTs
          ? rawUpdatedAt
          : serverNow;

      // Monotonicity guard: ignore stale out-of-order PUTs (e.g. slow image upload or background tab),
      // but recover automatically if a previous snapshot carried a clock-skewed future timestamp.
      const existing = this.readLiveState();
      if (existing && existing.updatedAt <= maxFutureTs && updatedAt < existing.updatedAt) {
        return existing;
      }

      let proofImagePath: string | null = null;
      if (typeof raw.proofImageDataUrl === 'string' && raw.proofImageDataUrl.trim()) {
        const decoded = decodeSafeImageDataUrl(raw.proofImageDataUrl);
        if (decoded) {
          const outPath = path.join(this.homeDir, `live-proof.${decoded.ext}`);
          atomicWriteBuffer(outPath, decoded.buf);
          proofImagePath = outPath;
        }
      }

      const loc: Locale =
        raw.locale === 'en' || raw.locale === 'fr' || raw.locale === 'it' || raw.locale === 'de'
          ? raw.locale
          : 'de';

      const snapshot: LiveStateSnapshot = {
        updatedAt,
        activeCourseId:
          typeof raw.activeCourseId === 'string' ? raw.activeCourseId : 'trivial_analysis1_v1',
        locale: loc,
        view: typeof raw.view === 'string' ? raw.view : 'atelier',
        sandboxMode: Boolean(raw.sandboxMode),
        workspaceSnapshot:
          typeof raw.workspaceSnapshot === 'string'
            ? raw.workspaceSnapshot.slice(0, MAX_WORKSPACE_SNAPSHOT_CHARS)
            : null,
        activeTargetCardId: typeof raw.activeTargetCardId === 'string' ? raw.activeTargetCardId : null,
        atelierHintTier:
          typeof raw.atelierHintTier === 'number' && Number.isFinite(raw.atelierHintTier)
            ? Math.min(3, Math.max(0, Math.floor(raw.atelierHintTier)))
            : 0,
        activeExerciseId: typeof raw.activeExerciseId === 'string' ? raw.activeExerciseId : null,
        activeCardId: typeof raw.activeCardId === 'string' ? raw.activeCardId : null,
        activeBossId: typeof raw.activeBossId === 'string' ? raw.activeBossId : null,
        activeGuidedTier: typeof raw.activeGuidedTier === 'string' ? raw.activeGuidedTier : null,
        activeDraftText:
          typeof raw.activeDraftText === 'string'
            ? raw.activeDraftText.slice(0, MAX_ACTIVE_DRAFT_CHARS)
            : '',
        proofImagePath,
        progressByCourse: sanitizeProgressMap(raw.progressByCourse)
      };
      atomicWriteJson(this.statePath, snapshot);
      for (const ext of PROOF_IMAGE_EXTS) {
        const candidate = path.join(this.homeDir, `live-proof.${ext}`);
        if (candidate !== proofImagePath && fs.existsSync(candidate)) {
          try {
            fs.unlinkSync(candidate);
          } catch {
            // Ignore cleanup errors
          }
        }
      }
      return snapshot;
    });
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
    return withFileLock(this.critiquesLockPath, () => {
      const existing = this.readCritiques().filter(
        (c) => !(c.courseId === item.courseId && c.exerciseId === item.exerciseId)
      );
      const next = [...existing, item].slice(-MAX_STAGED_CRITIQUES);
      atomicWriteJson(this.critiquesPath, next);
      return item;
    });
  }

  deleteCritique(id: string): boolean {
    return withFileLock(this.critiquesLockPath, () => {
      const existing = this.readCritiques();
      const next = existing.filter((c) => c.id !== id);
      if (next.length === existing.length) return false;
      atomicWriteJson(this.critiquesPath, next);
      return true;
    });
  }
}
