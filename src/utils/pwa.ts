import { useCallback, useEffect, useState } from 'react';
import type { AppView, Locale } from '../types';

const REMINDER_CONFIG_KEY = 'trivial_study_reminder';
const PWA_IDB_NAME = 'trivial-pwa-meta';
const PWA_IDB_STORE = 'kv';
const PWA_IDB_KEY = 'srsSchedule';

export interface StudyReminderConfig {
  enabled: boolean;
  hour: number; // 0..23 local hour
}

export interface PersistedSrsSchedule {
  upcomingTimestamps: number[];
  reminderEnabled: boolean;
  reminderHour: number;
  locale: Locale;
  notifTitle: string;
  notifBodyTemplate: string; // supports {count}
  lastNotifiedDay?: string;
}

export interface StartupShortcutTarget {
  view?: AppView;
  exerciseNavSignal?: {
    subMode?: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam';
    stageId?: string;
    onlyDue?: boolean;
    nonce: number;
  };
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

type NavigatorWithPwa = Navigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
  canShare?: (data?: ShareData) => boolean;
};

type ServiceWorkerRegistrationWithPeriodicSync = ServiceWorkerRegistration & {
  periodicSync?: {
    register: (tag: string, options?: { minInterval: number }) => Promise<void>;
    unregister?: (tag: string) => Promise<void>;
  };
};

/** Updates the installed PWA home-screen icon badge with the live due count. */
export function updateAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as NavigatorWithPwa;
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(count).catch(() => {});
    } else if (typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Ignore unsupported badge contexts (e.g. non-secure origins or file://)
  }
}

/** Requests persistent browser storage so OS low-space cleanup won't evict progress. */
export function requestPersistentStorage(): void {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  navigator.storage
    .persisted?.()
    .then((already) => {
      if (!already) {
        navigator.storage.persist().catch(() => {});
      }
    })
    .catch(() => {});
}

/** Subtle Android haptic pulses (no-op on unsupported browsers or reduced motion). */
export function triggerHaptic(kind: 'tap' | 'success' | 'fizzle' | 'victory'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return;
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  const patterns: Record<typeof kind, number | number[]> = {
    tap: 8,
    success: [12, 32, 18],
    fizzle: [22, 28, 22],
    victory: [18, 40, 18, 40, 32]
  };
  try {
    navigator.vibrate(patterns[kind]);
  } catch {
    // Ignore blocked vibrate calls
  }
}

/** Keeps the screen awake while `active` is true (e.g. Mock Exams, Boss Battles, Drawing). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined') return;
    const nav = navigator as NavigatorWithPwa;
    if (!nav.wakeLock?.request) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let inFlight = false;
    let cancelled = false;

    const acquire = () => {
      if (cancelled || inFlight || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;
      inFlight = true;
      nav.wakeLock
        ?.request('screen')
        .then((lock) => {
          inFlight = false;
          if (cancelled) {
            lock.release().catch(() => {});
          } else {
            if (sentinel && !sentinel.released && sentinel !== lock) {
              sentinel.release().catch(() => {});
            }
            sentinel = lock;
          }
        })
        .catch(() => {
          inFlight = false;
        });
    };

    acquire();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel && !sentinel.released) {
        sentinel.release().catch(() => {});
      }
    };
  }, [active]);
}

/** Shares a JSON backup via the native OS share sheet on mobile, falling back to file download. */
export async function shareOrDownloadJson(
  filename: string,
  json: string,
  title: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = new Blob([json], { type: 'application/json' });
  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithPwa) : null;

  if (nav && typeof nav.share === 'function' && typeof File !== 'undefined') {
    try {
      const file = new File([blob], filename, { type: 'application/json' });
      if (typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to standard file download on share failure
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
  return 'downloaded';
}

// Module-level buffers so early browser install/SW-update events are never lost before React mounts.
let earlyInstallPrompt: BeforeInstallPromptEvent | null = null;
let earlySwUpdateReg: ServiceWorkerRegistration | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    earlyInstallPrompt = e as BeforeInstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    earlyInstallPrompt = null;
  });
}

export function setPendingSwUpdate(registration: ServiceWorkerRegistration | null): void {
  earlySwUpdateReg = registration;
}

export function getPendingSwUpdate(): ServiceWorkerRegistration | null {
  return earlySwUpdateReg;
}

/** Captures the browser's `beforeinstallprompt` event so Settings can offer an Install button. */
export function useInstallPrompt(): {
  canInstall: boolean;
  promptInstall: () => Promise<boolean>;
} {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => earlyInstallPrompt
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isIosStandalone = Boolean(
      (window.navigator as Navigator & { standalone?: boolean }).standalone
    );
    const isStandalone =
      isIosStandalone ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches);
    if (isStandalone) {
      earlyInstallPrompt = null;
      setDeferredPrompt(null);
      return;
    }

    if (earlyInstallPrompt) {
      setDeferredPrompt(earlyInstallPrompt);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      earlyInstallPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      earlyInstallPrompt = null;
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      earlyInstallPrompt = null;
      setDeferredPrompt(null);
      return choice.outcome === 'accepted';
    } catch {
      earlyInstallPrompt = null;
      setDeferredPrompt(null);
      return false;
    }
  }, [deferredPrompt]);

  return { canInstall: Boolean(deferredPrompt), promptInstall };
}

/** Loads persisted local study reminder preferences. */
export function loadStudyReminderConfig(): StudyReminderConfig {
  try {
    const raw = localStorage.getItem(REMINDER_CONFIG_KEY);
    if (!raw) return { enabled: false, hour: 18 };
    const parsed = JSON.parse(raw) as Partial<StudyReminderConfig>;
    const hour =
      typeof parsed.hour === 'number' && Number.isFinite(parsed.hour)
        ? Math.min(23, Math.max(0, Math.floor(parsed.hour)))
        : 18;
    return {
      enabled: Boolean(parsed.enabled),
      hour
    };
  } catch {
    return { enabled: false, hour: 18 };
  }
}

/** Saves local study reminder preferences. */
export function saveStudyReminderConfig(config: StudyReminderConfig): void {
  try {
    localStorage.setItem(REMINDER_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function openPwaMetaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PWA_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PWA_IDB_STORE)) {
        db.createObjectStore(PWA_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Mirrors upcoming review timestamps and reminder preferences to IndexedDB for `sw.js`. */
export async function syncReminderScheduleToIdb(payload: PersistedSrsSchedule): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  let db: IDBDatabase | null = null;
  try {
    db = await openPwaMetaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(PWA_IDB_STORE, 'readwrite');
      const store = tx.objectStore(PWA_IDB_STORE);
      const existingReq = store.get(PWA_IDB_KEY);
      existingReq.onsuccess = () => {
        const existing = existingReq.result as PersistedSrsSchedule | undefined;
        store.put(
          {
            ...payload,
            lastNotifiedDay: payload.lastNotifiedDay ?? existing?.lastNotifiedDay
          },
          PWA_IDB_KEY
        );
      };
      existingReq.onerror = () => reject(existingReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  } catch {
    // Ignore IndexedDB errors on private browsing / restricted environments
  } finally {
    db?.close();
  }
}

export type ReminderPermissionStatus = 'granted' | 'denied' | 'badge_only';

/** Requests notification permission and registers Periodic Background Sync where supported. */
export async function enableStudyReminders(): Promise<ReminderPermissionStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'badge_only';
  }
  try {
    const perm =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    if (perm !== 'granted') return 'denied';

    if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistration === 'function') {
      const reg = (await navigator.serviceWorker.getRegistration()) as
        | ServiceWorkerRegistrationWithPeriodicSync
        | undefined;
      if (reg?.periodicSync?.register) {
        try {
          await reg.periodicSync.register('trivial-srs-check', {
            minInterval: 12 * 60 * 60 * 1000
          });
        } catch {
          // Periodic sync requires installed PWA + engagement heuristics on Chromium
        }
      }
    }
    return 'granted';
  } catch {
    return 'badge_only';
  }
}

/** Unregisters background periodic sync when reminders are turned off. */
export async function disableStudyReminders(): Promise<void> {
  if (
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    typeof navigator.serviceWorker.getRegistration !== 'function'
  ) {
    return;
  }
  try {
    const reg = (await navigator.serviceWorker.getRegistration()) as
      | ServiceWorkerRegistrationWithPeriodicSync
      | undefined;
    await reg?.periodicSync?.unregister?.('trivial-srs-check');
  } catch {
    // Ignore if unsupported
  }
}

const VALID_VIEWS: ReadonlySet<AppView> = new Set([
  'atelier',
  'constellation',
  'exercises',
  'bosses',
  'progress'
]);

const VALID_EXERCISE_MODES = new Set([
  'practice',
  'flashcards',
  'counterexamples',
  'mastery',
  'exam'
]);

/** Parses home-screen PWA shortcut query parameters (`?view=...&mode=...&onlyDue=1`). */
export function parseStartupShortcut(search: string, nonce: number = Date.now()): StartupShortcutTarget {
  if (!search) return {};
  const params = new URLSearchParams(search);
  const rawViewParam = params.get('view');
  const rawMode = params.get('mode');
  const onlyDue = params.get('onlyDue') === '1' || params.get('onlyDue') === 'true';

  const result: StartupShortcutTarget = {};
  if (rawViewParam && VALID_VIEWS.has(rawViewParam as AppView)) {
    result.view = rawViewParam as AppView;
  }

  const validMode =
    rawMode && VALID_EXERCISE_MODES.has(rawMode)
      ? (rawMode as 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam')
      : undefined;

  if (result.view === 'exercises' || validMode || onlyDue) {
    result.view = 'exercises';
    const subMode = validMode ?? (onlyDue ? 'practice' : undefined);
    if (subMode || onlyDue) {
      result.exerciseNavSignal = {
        subMode,
        stageId: onlyDue ? 'ALL' : undefined,
        onlyDue: onlyDue || undefined,
        nonce
      };
    }
  }

  return result;
}
