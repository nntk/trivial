import { useCallback, useEffect, useRef, useState } from 'react';
import {
  disableStudyReminders,
  enableStudyReminders,
  getPendingSwUpdate,
  loadStudyReminderConfig,
  parseStartupShortcut,
  requestPersistentStorage,
  saveStudyReminderConfig,
  useInstallPrompt,
  type ReminderPermissionStatus,
  type StudyReminderConfig
} from '../utils/pwa';
import type { AppView } from '../types';

export interface ExerciseNavSignal {
  subMode?: 'practice' | 'flashcards' | 'counterexamples' | 'mastery' | 'exam';
  stageId?: string;
  onlyDue?: boolean;
  targetExerciseId?: string;
  targetCardId?: string;
  targetDrillId?: string;
  targetHypId?: string;
  nonce: number;
}

export function usePwaLifecycle(params: {
  activeBossIdRef: { current: string | null };
  swConfirmMsgRef: { current: string };
  onNavigateView: (view: AppView) => void;
  onExerciseNavSignal: (signal: ExerciseNavSignal) => void;
  startupShortcut: { view?: AppView; exerciseNavSignal?: ExerciseNavSignal };
}) {
  const { activeBossIdRef, swConfirmMsgRef, onNavigateView, onExerciseNavSignal, startupShortcut } = params;

  // Non-blocking PWA Service Worker update notification (avoids wiping active exams/proofs)
  const [swUpdateReg, setSwUpdateReg] = useState<ServiceWorkerRegistration | null>(() =>
    getPendingSwUpdate()
  );
  useEffect(() => {
    const onSwUpdate = (e: Event) => {
      const reg = (e as CustomEvent<{ registration?: ServiceWorkerRegistration }>).detail?.registration;
      if (reg) setSwUpdateReg(reg);
    };
    window.addEventListener('trivial:sw-update', onSwUpdate);
    return () => window.removeEventListener('trivial:sw-update', onSwUpdate);
  }, []);

  const handleApplySwUpdate = useCallback(() => {
    if (!swUpdateReg?.waiting) {
      window.location.reload();
      return;
    }
    (window as unknown as { __trivialSwReloadApproved?: boolean }).__trivialSwReloadApproved = true;
    swUpdateReg.waiting.postMessage({ type: 'SKIP_WAITING' });
  }, [swUpdateReg]);

  // Clean up startup shortcut query params after consuming them
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      (startupShortcut.view || startupShortcut.exerciseNavSignal) &&
      window.location.search
    ) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [startupShortcut]);

  // Handle in-app navigation messages from SW notificationclick without silently wiping an active Boss battle
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === 'TRIVIAL_NAVIGATE' && typeof e.data.search === 'string') {
        if (activeBossIdRef.current && !window.confirm(swConfirmMsgRef.current)) {
          return;
        }
        const parsed = parseStartupShortcut(e.data.search);
        if (parsed.view) {
          onNavigateView(parsed.view);
        }
        if (parsed.exerciseNavSignal) {
          onExerciseNavSignal(parsed.exerciseNavSignal);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [activeBossIdRef, swConfirmMsgRef, onNavigateView, onExerciseNavSignal]);

  // Persistent storage request once on mount
  useEffect(() => {
    requestPersistentStorage();
  }, []);

  const { canInstall: canInstallApp, promptInstall: handleInstallApp } = useInstallPrompt();
  const [reminderConfig, setReminderConfig] = useState<StudyReminderConfig>(() =>
    loadStudyReminderConfig()
  );
  const [reminderStatus, setReminderStatus] = useState<ReminderPermissionStatus | null>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'badge_only';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return null;
  });

  const reminderSeqRef = useRef(0);
  const prevReminderEnabledRef = useRef(reminderConfig.enabled);
  const handleUpdateReminderConfig = useCallback(async (next: StudyReminderConfig) => {
    const seq = ++reminderSeqRef.current;
    const wasEnabled = prevReminderEnabledRef.current;
    prevReminderEnabledRef.current = next.enabled;
    setReminderConfig(next);
    saveStudyReminderConfig(next);
    if (next.enabled) {
      if (!wasEnabled || reminderStatus !== 'granted') {
        const status = await enableStudyReminders();
        if (reminderSeqRef.current === seq) {
          setReminderStatus(status);
        } else if (!prevReminderEnabledRef.current && status === 'granted') {
          await disableStudyReminders();
        }
      }
    } else if (wasEnabled) {
      await disableStudyReminders();
    }
  }, [reminderStatus]);

  return {
    swUpdateReg,
    setSwUpdateReg,
    handleApplySwUpdate,
    canInstallApp,
    handleInstallApp,
    reminderConfig,
    reminderStatus,
    handleUpdateReminderConfig
  };
}
