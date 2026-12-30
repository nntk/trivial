import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppView,
  CompanionSyncConfig,
  CourseProgressState,
  GuidedProofTier,
  Locale,
  StagedProofCritique
} from '../types';
import {
  COMPANION_SYNC_STORAGE_KEY,
  deleteCompanionCritique,
  fetchCompanionCritiquesWithStatus,
  loadCompanionSyncConfig,
  pushCompanionLiveState
} from '../utils/sync/companionClient';

export type CompanionConnectionStatus = 'off' | 'connected' | 'offline';

export interface UseCompanionSyncParams {
  config: CompanionSyncConfig;
  activeCourseId: string;
  locale: Locale;
  view: AppView;
  sandboxMode?: boolean;
  workspaceSnapshot?: string | null;
  activeTargetCardId?: string | null;
  atelierHintTier?: number;
  activeExerciseId?: string | null;
  activeCardId?: string | null;
  activeBossId?: string | null;
  activeGuidedTier?: GuidedProofTier | null;
  progressByCourse: Record<string, CourseProgressState>;
  getLiveProofSnapshot: (expectedExerciseId?: string | null) => {
    draftText: string;
    imageDataUrl: string | null;
  };
  snapshotNonce: number;
  onConfigExternalChange?: (next: CompanionSyncConfig) => void;
}

export function useCompanionSync({
  config,
  activeCourseId,
  locale,
  view,
  sandboxMode,
  workspaceSnapshot,
  activeTargetCardId,
  atelierHintTier,
  activeExerciseId,
  activeCardId,
  activeBossId,
  activeGuidedTier,
  progressByCourse,
  getLiveProofSnapshot,
  snapshotNonce,
  onConfigExternalChange
}: UseCompanionSyncParams) {
  const [status, setStatus] = useState<CompanionConnectionStatus>(
    config.enabled && config.token ? 'offline' : 'off'
  );
  const [pendingCritiques, setPendingCritiques] = useState<StagedProofCritique[]>([]);
  const mountedRef = useRef(true);
  const ackedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Multi-tab sync for companion settings
  useEffect(() => {
    if (typeof window === 'undefined' || !onConfigExternalChange) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === COMPANION_SYNC_STORAGE_KEY || e.key === null) {
        onConfigExternalChange(loadCompanionSyncConfig());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [onConfigExternalChange]);

  // Debounced live state push with AbortController cancellation so older pushes never overwrite newer ones
  useEffect(() => {
    if (!config.enabled || !config.token.trim()) {
      setStatus('off');
      setPendingCritiques([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      const snap = getLiveProofSnapshot(activeExerciseId ?? null);
      void pushCompanionLiveState(
        config,
        {
          updatedAt: Date.now(),
          activeCourseId,
          locale,
          view,
          sandboxMode: Boolean(sandboxMode),
          workspaceSnapshot: workspaceSnapshot ?? null,
          activeTargetCardId: activeTargetCardId ?? null,
          atelierHintTier: atelierHintTier ?? 0,
          activeExerciseId: activeExerciseId ?? null,
          activeCardId: activeCardId ?? null,
          activeBossId: activeBossId ?? null,
          activeGuidedTier: activeGuidedTier ?? null,
          activeDraftText: snap.draftText,
          proofImageDataUrl: config.includeProofImage ? snap.imageDataUrl : null,
          progressByCourse
        },
        controller.signal
      ).then((ok) => {
        if (mountedRef.current && !controller.signal.aborted) {
          setStatus(ok ? 'connected' : 'offline');
        }
      });
    }, 1500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    config,
    activeCourseId,
    locale,
    view,
    sandboxMode,
    workspaceSnapshot,
    activeTargetCardId,
    atelierHintTier,
    activeExerciseId,
    activeCardId,
    activeBossId,
    activeGuidedTier,
    progressByCourse,
    getLiveProofSnapshot,
    snapshotNonce
  ]);

  // Poll for staged MCP proof critiques while tab is visible + immediate refresh on tab return
  useEffect(() => {
    if (!config.enabled || !config.token.trim()) return;

    const pollCfg: CompanionSyncConfig = {
      enabled: config.enabled,
      baseUrl: config.baseUrl,
      token: config.token,
      includeProofImage: config.includeProofImage,
      sessionOnly: config.sessionOnly
    };
    let activeController: AbortController | null = null;
    let backoffUntil = 0;

    const poll = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (Date.now() < backoffUntil) return;
      activeController?.abort();
      const ctrl = new AbortController();
      activeController = ctrl;
      void fetchCompanionCritiquesWithStatus(pollCfg, ctrl.signal).then(({ critiques, status: httpStatus }) => {
        if (!mountedRef.current || ctrl.signal.aborted) return;
        if (critiques === null) {
          setStatus('offline');
          if (httpStatus === 401 || httpStatus === 429) {
            backoffUntil = Date.now() + 60_000;
          }
          return;
        }
        backoffUntil = 0;
        setStatus('connected');
        setPendingCritiques(critiques.filter((c) => !ackedIdsRef.current.has(c.id)));
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') poll();
    };

    poll();
    const interval = setInterval(poll, 5000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      activeController?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.enabled, config.baseUrl, config.token]);

  const acknowledgeCritique = useCallback(
    async (critiqueId: string) => {
      ackedIdsRef.current.add(critiqueId);
      setPendingCritiques((prev) => prev.filter((c) => c.id !== critiqueId));
      const deleted = await deleteCompanionCritique(config, critiqueId);
      if (deleted) {
        // Keep ID suppressed briefly to outlive any in-flight poll that started prior to DELETE
        window.setTimeout(() => ackedIdsRef.current.delete(critiqueId), 10_000);
      } else {
        ackedIdsRef.current.delete(critiqueId);
      }
    },
    [config]
  );

  return {
    companionStatus: status,
    pendingCritiques,
    acknowledgeCritique
  };
}
