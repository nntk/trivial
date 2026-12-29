import { useEffect } from 'react';
import type { AppView } from '../types';
import type { PendingImportState } from '../components/shared/AppOverlayHost';

export function useAppKeyboardShortcuts(options: {
  view: AppView;
  showGuideModal: boolean;
  setShowGuideModal: React.Dispatch<React.SetStateAction<boolean>>;
  showResetModal: boolean;
  setShowResetModal: React.Dispatch<React.SetStateAction<boolean>>;
  showSettingsMenu: boolean;
  setShowSettingsMenu: React.Dispatch<React.SetStateAction<boolean>>;
  atelierSearchOpen: boolean;
  setAtelierSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  practiceSearchOpen: boolean;
  setPracticeSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  aiDrawerOpen: boolean;
  aiDocked: boolean;
  setAiDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hasDrawerState: boolean;
  hasPendingJustification: boolean;
  tourActive: boolean;
  showTodaySession: boolean;
  showSyncModal: boolean;
  pendingImport: PendingImportState | null;
  slotA: string | null;
  slotB: string | null;
  onClearSlots: () => void;
  onHint: () => void;
}) {
  const {
    view,
    showGuideModal,
    setShowGuideModal,
    showResetModal,
    setShowResetModal,
    showSettingsMenu,
    setShowSettingsMenu,
    atelierSearchOpen,
    setAtelierSearchOpen,
    practiceSearchOpen,
    setPracticeSearchOpen,
    aiDrawerOpen,
    aiDocked,
    setAiDrawerOpen,
    hasDrawerState,
    hasPendingJustification,
    tourActive,
    showTodaySession,
    showSyncModal,
    pendingImport,
    slotA,
    slotB,
    onClearSlots,
    onHint
  } = options;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '?' && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (document.querySelector('[role="dialog"]') && !showGuideModal) return;
        e.preventDefault();
        setShowGuideModal((open) => !open);
      } else if (
        (e.key === 'h' || e.key === 'H') &&
        !isTyping &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        view === 'atelier'
      ) {
        if (document.querySelector('[role="dialog"]')) return;
        e.preventDefault();
        onHint();
      } else if ((e.key === 't' || e.key === 'T') && e.altKey && !isTyping) {
        if (!aiDrawerOpen && document.querySelector('[role="dialog"]')) return;
        e.preventDefault();
        setAiDrawerOpen((open) => !open);
      } else if (e.key === 'Escape') {
        if (showResetModal) setShowResetModal(false);
        else if (showSettingsMenu) setShowSettingsMenu(false);
        else if (aiDrawerOpen && !aiDocked) setAiDrawerOpen(false);
        else if (view === 'atelier' && atelierSearchOpen) setAtelierSearchOpen(false);
        else if (view === 'exercises' && practiceSearchOpen) setPracticeSearchOpen(false);
        else if (
          !hasDrawerState &&
          !showGuideModal &&
          !tourActive &&
          !showTodaySession &&
          !showSyncModal &&
          !hasPendingJustification &&
          !pendingImport &&
          (slotA || slotB)
        ) {
          onClearSlots();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    view,
    showGuideModal,
    setShowGuideModal,
    showResetModal,
    setShowResetModal,
    showSettingsMenu,
    setShowSettingsMenu,
    atelierSearchOpen,
    setAtelierSearchOpen,
    practiceSearchOpen,
    setPracticeSearchOpen,
    aiDrawerOpen,
    aiDocked,
    setAiDrawerOpen,
    hasDrawerState,
    hasPendingJustification,
    tourActive,
    showTodaySession,
    showSyncModal,
    pendingImport,
    slotA,
    slotB,
    onClearSlots,
    onHint
  ]);
}
