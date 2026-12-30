import {
  AlertTriangle,
  GraduationCap,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import type { AiPrerequisiteDiagnostic, AiTutorConfig, SubscriptionTarget } from '../../types';
import { PROVIDER_DEFAULTS, SUBSCRIPTION_TARGET_LABELS } from '../../utils/aiTutor';
import type { UiTextMap } from '../../i18n';

export interface AiDrawerHeaderProps {
  drawerMode: 'subscription' | 'chat' | 'settings';
  showSettings: boolean;
  configured: boolean;
  config: AiTutorConfig;
  subTarget: SubscriptionTarget;
  isDocked: boolean;
  hasMessages: boolean;
  activeContextLabel: string;
  flaggedPrereqs: AiPrerequisiteDiagnostic[];
  t: UiTextMap;
  onToggleSocratic: () => void;
  onToggleDocked: () => void;
  onToggleSettings: () => void;
  onSetMode: (mode: 'subscription' | 'chat' | 'settings') => void;
  onClearChat: () => void;
  onClose: () => void;
  onInspectCard?: (cardId: string) => void;
  onReviewPrereq: (prereq: AiPrerequisiteDiagnostic) => void;
}

export function AiDrawerHeader({
  drawerMode,
  showSettings,
  config,
  subTarget,
  isDocked,
  hasMessages,
  activeContextLabel,
  flaggedPrereqs,
  t,
  onToggleSocratic,
  onToggleDocked,
  onToggleSettings,
  onSetMode,
  onClearChat,
  onClose,
  onInspectCard,
  onReviewPrereq
}: AiDrawerHeaderProps) {
  return (
    <div className="shrink-0 px-4 py-3 border-b border-line-subtle bg-surface space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-subtle border border-line text-axiom flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink truncate">{t.aiTutorTitle}</h2>
            <div className="text-[11px] text-ink-muted truncate">
              {drawerMode === 'subscription'
                ? `${t.aiModeSubscription || 'Subscription'} · ${
                    subTarget === 'copy_only'
                      ? t.subTargetCopyOnly || SUBSCRIPTION_TARGET_LABELS[subTarget]
                      : SUBSCRIPTION_TARGET_LABELS[subTarget]
                  }`
                : `${PROVIDER_DEFAULTS[config.provider].label} · ${config.model}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSocratic}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition inline-flex items-center gap-1 ${
              config.socraticMode
                ? 'bg-brand/12 text-brand-text border-brand/35 font-semibold'
                : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
            }`}
            title={t.aiSocraticTooltip}
          >
            {config.socraticMode && <GraduationCap className="w-3 h-3" />}
            <span>{config.socraticMode ? t.aiSocraticOn : t.aiSocraticOff}</span>
          </button>
          <button
            type="button"
            onClick={onToggleDocked}
            className={`hidden lg:flex w-7 h-7 rounded-lg border items-center justify-center transition ${
              isDocked
                ? 'bg-elevated border-line-strong text-ink'
                : 'bg-subtle border-line-subtle text-ink-muted hover:text-ink'
            }`}
            title={isDocked ? t.aiUndockBtn : t.aiDockBtn}
            aria-label={isDocked ? t.aiUndockBtn : t.aiDockBtn}
          >
            {isDocked ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleSettings}
            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition ${
              showSettings
                ? 'bg-elevated border-line-strong text-ink'
                : 'bg-subtle border-line-subtle text-ink-muted hover:text-ink'
            }`}
            title={t.aiSettingsBtn}
            aria-label={t.aiSettingsBtn}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          {hasMessages && drawerMode === 'chat' && (
            <button
              type="button"
              onClick={onClearChat}
              className="w-7 h-7 rounded-lg bg-subtle border border-line-subtle text-ink-muted hover:text-danger flex items-center justify-center transition"
              title={t.aiClearChat}
              aria-label={t.aiClearChat}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-subtle border border-line-subtle text-ink-muted hover:text-ink flex items-center justify-center transition"
            aria-label={t.close}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 bg-subtle p-0.5 rounded-lg border border-line-subtle text-[11px]">
        {(
          [
            { id: 'subscription', label: t.aiModeSubscription || 'Subscription' },
            { id: 'chat', label: t.aiModeChat || 'BYOK Chat' },
            { id: 'settings', label: t.aiSettingsBtn || 'API Settings' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSetMode(tab.id)}
            className={`py-1 px-1.5 rounded-md font-semibold transition truncate ${
              drawerMode === tab.id
                ? 'bg-elevated text-ink shadow-sm border border-line'
                : 'text-ink-muted hover:text-ink border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="text-[11px] px-2.5 py-1 rounded-lg bg-subtle border border-line-subtle text-ink-secondary truncate">
        <span className="text-ink-muted mr-1">{t.aiContextLabel}:</span>
        <span className="text-ink font-medium">{activeContextLabel}</span>
      </div>

      {!showSettings && flaggedPrereqs.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <span className="text-[10px] font-medium text-ink-muted shrink-0">
            {t.aiPrereqWatchLabel}:
          </span>
          {flaggedPrereqs.slice(0, 4).map((p) => (
            <button
              key={p.cardId}
              type="button"
              onClick={() => {
                if (p.status === 'weak' && onInspectCard) {
                  onInspectCard(p.cardId);
                  return;
                }
                onReviewPrereq(p);
              }}
              className={`shrink-0 inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border transition ${
                p.status === 'locked'
                  ? 'bg-danger/10 border-danger/30 text-danger hover:bg-danger/15'
                  : 'bg-brand/10 border-brand/30 text-brand-text hover:bg-brand/15'
              }`}
              title={`${p.status === 'locked' ? t.aiPrereqLocked : t.aiPrereqWeak} · ${p.chapterRef}`}
            >
              {p.status === 'locked' ? (
                <Lock className="w-2.5 h-2.5" />
              ) : (
                <AlertTriangle className="w-2.5 h-2.5" />
              )}
              <span>{p.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
