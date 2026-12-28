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
  deleteCompanionCritique,
  fetchCompanionCritiques,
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
  getLiveProofSnapshot: () => { draftText: string; imageDataUrl: string | null };
  snapshotNonce: number;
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
  snapshotNonce
}: UseCompanionSyncParams) {
  const [status, setStatus] = useState<CompanionConnectionStatus>(
    config.enabled && config.token ? 'offline' : 'off'
  );
  const [pendingCritiques, setPendingCritiques] = useState<StagedProofCritique[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Debounced live state push (strictly disabled when config.enabled === false)
  useEffect(() => {
    if (!config.enabled || !config.token.trim()) {
      setStatus('off');
      setPendingCritiques([]);
      return;
    }

    const timer = setTimeout(() => {
      const snap = getLiveProofSnapshot();
      void pushCompanionLiveState(config, {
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
      }).then((ok) => {
        if (mountedRef.current) {
          setStatus(ok ? 'connected' : 'offline');
        }
      });
    }, 1500);

    return () => clearTimeout(timer);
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

  // Gentle poll for staged MCP proof critiques while tab is visible
  useEffect(() => {
    if (!config.enabled || !config.token.trim()) return;

    const poll = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void fetchCompanionCritiques(config).then((items) => {
        if (!mountedRef.current || items === null) return;
        setStatus('connected');
        setPendingCritiques(items);
      });
    };

    poll();
    const interval = setInterval(poll, 5000);
    return () => clearInterval(interval);
  }, [config]);

  const acknowledgeCritique = useCallback(
    async (critiqueId: string) => {
      setPendingCritiques((prev) => prev.filter((c) => c.id !== critiqueId));
      await deleteCompanionCritique(config, critiqueId);
    },
    [config]
  );

  return {
    companionStatus: status,
    pendingCritiques,
    acknowledgeCritique
  };
}
