import type { AiChatMessage, AiTutorContext, AiTutorThread } from '../../types';
import {
  AI_THREADS_STORAGE_KEY,
  MAX_MESSAGES_PER_THREAD,
  MAX_STORED_MESSAGE_CHARS,
  MAX_STORED_THREADS,
  THREAD_TTL_MS
} from './aiConfig';

export function createChatMessage(
  role: 'user' | 'assistant',
  content: string,
  imageDataUrl?: string
): AiChatMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    content,
    timestamp: Date.now(),
    ...(imageDataUrl ? { imageDataUrl, hadImage: true } : {})
  };
}

export function getTutorThreadKey(
  ctx: Pick<AiTutorContext, 'course' | 'activeExercise' | 'activeCard' | 'activeBoss'>
): string {
  const cid = ctx.course.courseId;
  if (ctx.activeExercise) return `exercise:${cid}:${ctx.activeExercise.id}`;
  if (ctx.activeCard) return `card:${cid}:${ctx.activeCard.id}`;
  if (ctx.activeBoss) return `boss:${cid}:${ctx.activeBoss.id}`;
  return `general:${cid}`;
}

const FORBIDDEN_THREAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeMessagesForStorage(messages: unknown[]): AiChatMessage[] {
  const valid: AiChatMessage[] = [];
  for (const raw of messages) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const m = raw as Partial<AiChatMessage>;
    if (
      typeof m.id !== 'string' ||
      (m.role !== 'user' && m.role !== 'assistant') ||
      typeof m.content !== 'string'
    ) {
      continue;
    }
    valid.push({
      id: m.id,
      role: m.role,
      content: m.content.length > MAX_STORED_MESSAGE_CHARS ? m.content.slice(0, MAX_STORED_MESSAGE_CHARS) : m.content,
      timestamp: typeof m.timestamp === 'number' && Number.isFinite(m.timestamp) ? m.timestamp : Date.now(),
      ...(m.hadImage || m.imageDataUrl ? { hadImage: true } : {})
    });
  }
  return valid.slice(-MAX_MESSAGES_PER_THREAD);
}

function writeThreadsMap(map: Record<string, AiTutorThread>): void {
  const entries = Object.values(map).sort((a, b) => b.updatedAt - a.updatedAt);
  const trimmed = entries.slice(0, MAX_STORED_THREADS);
  const nextObj: Record<string, AiTutorThread> = Object.create(null);
  for (const t of trimmed) {
    if (!FORBIDDEN_THREAD_KEYS.has(t.key)) nextObj[t.key] = t;
  }

  try {
    localStorage.setItem(AI_THREADS_STORAGE_KEY, JSON.stringify(nextObj));
  } catch (_err) {
    // QuotaExceededError fallback: evict oldest half and retry once
    try {
      const half = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length / 2)));
      const reduced: Record<string, AiTutorThread> = Object.create(null);
      for (const t of half) {
        if (!FORBIDDEN_THREAD_KEYS.has(t.key)) reduced[t.key] = t;
      }
      localStorage.setItem(AI_THREADS_STORAGE_KEY, JSON.stringify(reduced));
    } catch (_e2) {}
  }
}

export function loadTutorThreads(now = Date.now()): Record<string, AiTutorThread> {
  try {
    const raw = localStorage.getItem(AI_THREADS_STORAGE_KEY);
    if (!raw) return Object.create(null);
    const parsed = JSON.parse(raw) as Record<string, AiTutorThread>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return Object.create(null);

    const valid: Record<string, AiTutorThread> = Object.create(null);
    let pruned = false;
    for (const [key, thread] of Object.entries(parsed)) {
      if (
        FORBIDDEN_THREAD_KEYS.has(key) ||
        !thread ||
        typeof thread !== 'object' ||
        Array.isArray(thread) ||
        !Array.isArray(thread.messages) ||
        typeof thread.updatedAt !== 'number' ||
        !Number.isFinite(thread.updatedAt)
      ) {
        pruned = true;
        continue;
      }
      const cleanMsgs = sanitizeMessagesForStorage(thread.messages);
      if (now - thread.updatedAt > THREAD_TTL_MS || cleanMsgs.length === 0) {
        pruned = true;
        continue;
      }
      valid[key] = {
        key,
        courseId: typeof thread.courseId === 'string' ? thread.courseId : '',
        messages: cleanMsgs,
        updatedAt: thread.updatedAt
      };
    }
    if (pruned) {
      writeThreadsMap(valid);
    }
    return valid;
  } catch (_e) {
    return Object.create(null);
  }
}

export function loadTutorThread(key: string, now = Date.now()): AiTutorThread | null {
  if (FORBIDDEN_THREAD_KEYS.has(key)) return null;
  const all = loadTutorThreads(now);
  return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : null;
}

export function saveTutorThread(
  key: string,
  courseId: string,
  messages: AiChatMessage[],
  now = Date.now()
): void {
  if (FORBIDDEN_THREAD_KEYS.has(key)) return;
  const all = loadTutorThreads(now);
  const clean = sanitizeMessagesForStorage(messages);
  if (clean.length === 0) {
    delete all[key];
  } else {
    all[key] = {
      key,
      courseId,
      messages: clean,
      updatedAt: now
    };
  }
  writeThreadsMap(all);
}

export function clearTutorThread(key: string): void {
  if (FORBIDDEN_THREAD_KEYS.has(key)) return;
  const all = loadTutorThreads();
  if (Object.prototype.hasOwnProperty.call(all, key)) {
    delete all[key];
    writeThreadsMap(all);
  }
}

export function clearCourseTutorThreads(courseId: string): void {
  const all = loadTutorThreads();
  let changed = false;
  for (const [key, thread] of Object.entries(all)) {
    if (thread.courseId === courseId || key.includes(`:${courseId}:`) || key.endsWith(`:${courseId}`)) {
      delete all[key];
      changed = true;
    }
  }
  if (changed) writeThreadsMap(all);
}

export function clearAllTutorThreads(): void {
  try {
    localStorage.removeItem(AI_THREADS_STORAGE_KEY);
  } catch (_e) {}
}

export function getSavedTutorThreadCount(): number {
  return Object.keys(loadTutorThreads()).length;
}
