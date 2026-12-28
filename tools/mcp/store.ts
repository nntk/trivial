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

function atomicWriteBuffer(targetPath: string, data: Buffer | string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    if (typeof data === 'string') {
      fs.writeFileSync(tmpPath, data, 'utf8');
    } else {
      fs.writeFileSync(tmpPath, data);
    }
    renameWithRetry(tmpPath, targetPath);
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
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  let acquired = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      fs.closeSync(fd);
      acquired = true;
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'EEXIST') break;
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > 5_000) {
          fs.unlinkSync(lockPath);
          continue;
        }
      } catch {
        continue;
      }
      sleepSyncMs(15);
    }
  }
  try {
    return fn();
  } finally {
    if (acquired) {
      try {
        fs.unlinkSync(lockPath);
      } catch {
        // Ignore lock cleanup errors
      }
    }
  }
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

export class TrivialCompanionStore {
  readonly homeDir: string;
  readonly statePath: string;
  readonly critiquesPath: string;
  private readonly critiquesLockPath: string;

  constructor(homeDir: string = getTrivialHomeDir()) {
    this.homeDir = homeDir;
    this.statePath = path.join(homeDir, 'live-state.json');
    this.critiquesPath = path.join(homeDir, 'pending-critiques.json');
    this.critiquesLockPath = path.join(homeDir, 'pending-critiques.lock');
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
    if (typeof raw.proofImageDataUrl === 'string' && raw.proofImageDataUrl.trim()) {
      const decoded = decodeSafeImageDataUrl(raw.proofImageDataUrl);
      if (decoded) {
        const outPath = path.join(this.homeDir, `live-proof.${decoded.ext}`);
        atomicWriteBuffer(outPath, decoded.buf);
        proofImagePath = outPath;
      }
    }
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

    const loc: Locale =
      raw.locale === 'en' || raw.locale === 'fr' || raw.locale === 'it' || raw.locale === 'de'
        ? raw.locale
        : 'de';

    const rawUpdatedAt = raw.updatedAt;
    const updatedAt =
      typeof rawUpdatedAt === 'number' &&
      Number.isFinite(rawUpdatedAt) &&
      rawUpdatedAt >= 0 &&
      rawUpdatedAt <= 8.64e15
        ? rawUpdatedAt
        : Date.now();

    const snapshot: LiveStateSnapshot = {
      updatedAt,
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
