import React from 'react';
import { Brain, Eye, EyeOff, Lock, Zap } from 'lucide-react';
import type { AiProvider, AiTutorConfig } from '../../types';
import {
  PROVIDER_DEFAULTS,
  clearAllAiKeys,
  hasAnySavedAiKey,
  validateCustomBaseUrl
} from '../../utils/aiTutor';
import type { UiTextMap } from '../../i18n';

export type AiTestStatus =
  | { kind: 'idle' }
  | { kind: 'testing' }
  | { kind: 'ok'; msg: string }
  | { kind: 'err'; msg: string };

export interface AiTutorSettingsPanelProps {
  draftConfig: AiTutorConfig;
  setDraftConfig: React.Dispatch<React.SetStateAction<AiTutorConfig>>;
  showKey: boolean;
  setShowKey: React.Dispatch<React.SetStateAction<boolean>>;
  testStatus: AiTestStatus;
  setTestStatus: React.Dispatch<React.SetStateAction<AiTestStatus>>;
  savedThreadCount: number;
  t: UiTextMap;
  onProviderChange: (prov: AiProvider) => void;
  onTestConnection: () => void;
  onCancelTest: () => void;
  onSave: (next: AiTutorConfig) => void;
  onUpdateConfig: (next: AiTutorConfig) => void;
  onClearAllThreads: () => void;
  extraSection?: React.ReactNode;
}

export function AiTutorSettingsPanel({
  draftConfig,
  setDraftConfig,
  showKey,
  setShowKey,
  testStatus,
  setTestStatus,
  savedThreadCount,
  t,
  onProviderChange,
  onTestConnection,
  onCancelTest,
  onSave,
  onUpdateConfig,
  onClearAllThreads,
  extraSection
}: AiTutorSettingsPanelProps) {
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="rounded-xl bg-subtle border border-line-subtle p-3 text-xs text-ink-secondary leading-relaxed flex items-start gap-2">
        <Lock className="w-3.5 h-3.5 text-ink-muted shrink-0 mt-0.5" />
        <span>{t.aiPrivacyNotice}</span>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-ink-secondary">{t.aiProviderLabel}</label>
        <div className="grid grid-cols-2 gap-1.5">
          {(['gemini', 'openai', 'anthropic', 'custom'] as AiProvider[]).map((prov) => (
            <button
              key={prov}
              type="button"
              onClick={() => onProviderChange(prov)}
              className={`px-2.5 py-2 rounded-xl text-xs font-medium border transition text-left ${
                draftConfig.provider === prov
                  ? 'bg-elevated text-ink font-semibold border-line-strong shadow-sm'
                  : 'bg-subtle text-ink-muted border-line-subtle hover:text-ink'
              }`}
            >
              {PROVIDER_DEFAULTS[prov].label}
            </button>
          ))}
        </div>
      </div>

      {draftConfig.provider === 'custom' && (
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-ink-secondary">{t.aiBaseUrlLabel}</label>
          <input
            type="text"
            value={draftConfig.customBaseUrl || ''}
            onChange={(e) =>
              setDraftConfig((prev) => ({ ...prev, customBaseUrl: e.target.value }))
            }
            placeholder="http://localhost:11434/v1/chat/completions"
            className="w-full px-3 py-2 rounded-xl bg-subtle border border-line-subtle text-base sm:text-xs text-ink focus:outline-none focus:border-line-strong"
          />
          <p className="text-[11px] text-ink-muted leading-relaxed">{t.aiOllamaCorsHint}</p>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-ink-secondary">{t.aiApiKeyLabel}</label>
        <div className="flex gap-1.5">
          <input
            type={showKey ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            value={draftConfig.apiKey}
            onChange={(e) => {
              setDraftConfig((prev) => ({ ...prev, apiKey: e.target.value }));
              if (testStatus.kind === 'err') setTestStatus({ kind: 'idle' });
            }}
            placeholder={PROVIDER_DEFAULTS[draftConfig.provider].placeholderKey}
            className="flex-1 px-3 py-2 rounded-xl bg-subtle border border-line-subtle text-base sm:text-xs text-ink focus:outline-none focus:border-line-strong font-mono"
          />
          <button
            type="button"
            onClick={() => setShowKey((s) => !s)}
            aria-label={
              showKey ? t.hideTokenLabel || 'Hide API key' : t.showTokenLabel || 'Show API key'
            }
            className="px-2.5 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink flex items-center justify-center transition"
          >
            {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
        <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(draftConfig.sessionOnly)}
            onChange={(e) =>
              setDraftConfig((prev) => ({ ...prev, sessionOnly: e.target.checked }))
            }
            className="mt-0.5 rounded border-line bg-subtle text-brand focus:ring-0"
          />
          <span className="text-[11px] text-ink-secondary leading-snug">
            <span className="font-medium text-ink">{t.aiSessionOnlyLabel}</span>
            {t.aiSessionOnlyHint && (
              <span className="block text-ink-muted">{t.aiSessionOnlyHint}</span>
            )}
          </span>
        </label>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-ink-secondary">{t.aiModelLabel}</label>
        {/* Model Presets */}
        <div className="flex flex-wrap gap-1.5">
          {PROVIDER_DEFAULTS[draftConfig.provider].presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setDraftConfig((prev) => ({ ...prev, model: preset.id }))}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition inline-flex items-center gap-1 ${
                draftConfig.model === preset.id
                  ? 'bg-elevated border-line-strong text-ink font-semibold'
                  : 'bg-subtle border-line-subtle text-ink-muted hover:text-ink'
              }`}
            >
              {preset.tier === 'reasoning' ? (
                <Brain className="w-3 h-3 text-axiom" />
              ) : (
                <Zap className="w-3 h-3 text-brand" />
              )}
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
        <input
          type="text"
          value={draftConfig.model}
          onChange={(e) => setDraftConfig((prev) => ({ ...prev, model: e.target.value }))}
          className="w-full px-3 py-2 rounded-xl bg-subtle border border-line-subtle text-base sm:text-xs text-ink focus:outline-none focus:border-line-strong font-mono"
        />
      </div>

      {testStatus.kind !== 'idle' && (
        <div
          className={`rounded-xl px-3 py-2 text-xs border ${
            testStatus.kind === 'ok'
              ? 'bg-success/10 border-success/35 text-success'
              : testStatus.kind === 'err'
              ? 'bg-danger/10 border-danger/35 text-danger'
              : 'bg-subtle border-line-subtle text-ink-secondary'
          }`}
        >
          {testStatus.kind === 'testing' ? t.aiTesting : testStatus.msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <button
          type="button"
          onClick={() => {
            if (draftConfig.provider === 'custom') {
              const urlErr = validateCustomBaseUrl(draftConfig.customBaseUrl || '');
              if (urlErr) {
                setTestStatus({ kind: 'err', msg: urlErr });
                return;
              }
            } else if (!draftConfig.apiKey.trim()) {
              setTestStatus({ kind: 'err', msg: t.aiKeyRequiredErr || 'API key is required.' });
              return;
            }
            if (!draftConfig.model.trim()) {
              setTestStatus({ kind: 'err', msg: 'Model ID is required.' });
              return;
            }
            setTestStatus({ kind: 'idle' });
            onSave(draftConfig);
          }}
          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
        >
          {t.aiSaveBtn}
        </button>
        {testStatus.kind === 'testing' ? (
          <button
            type="button"
            onClick={onCancelTest}
            className="px-3 py-2 rounded-xl bg-danger/10 hover:bg-danger/15 border border-danger/30 text-danger text-xs font-medium transition"
          >
            {t.cancel}
          </button>
        ) : (
          <button
            type="button"
            onClick={onTestConnection}
            className="px-3 py-2 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-ink text-xs font-medium transition"
          >
            {t.aiTestBtn}
          </button>
        )}
        {draftConfig.apiKey && (
          <button
            type="button"
            onClick={() => {
              const nextApiKeys = { ...(draftConfig.apiKeys || {}), [draftConfig.provider]: '' };
              const cleared: AiTutorConfig = {
                ...draftConfig,
                apiKey: '',
                apiKeys: nextApiKeys
              };
              setDraftConfig(cleared);
              onUpdateConfig(cleared);
            }}
            className="px-3 py-2 rounded-xl bg-danger/10 hover:bg-danger/15 border border-danger/30 text-danger text-xs font-medium transition"
          >
            {t.aiClearKeyBtn}
          </button>
        )}
        {hasAnySavedAiKey(draftConfig) &&
          Object.entries(draftConfig.apiKeys || {}).some(
            ([prov, val]) =>
              prov !== draftConfig.provider && typeof val === 'string' && val.trim().length > 0
          ) && (
            <button
              type="button"
              onClick={() => {
                const cleared = clearAllAiKeys(draftConfig);
                setDraftConfig(cleared);
                onUpdateConfig(cleared);
              }}
              className="px-3 py-2 rounded-xl bg-danger/10 hover:bg-danger/15 border border-danger/30 text-danger text-xs font-medium transition"
            >
              {t.aiClearAllKeysBtn}
            </button>
          )}
      </div>

      {/* Thread Storage Management */}
      <div className="pt-3 border-t border-line-subtle flex items-center justify-between gap-2">
        <div className="text-[11px] text-ink-muted">
          {t.aiSavedThreadsLabel}: <span className="font-mono text-ink">{savedThreadCount}</span>
        </div>
        <button
          type="button"
          disabled={savedThreadCount === 0}
          onClick={onClearAllThreads}
          className="px-2.5 py-1 rounded-lg bg-subtle hover:bg-danger/10 disabled:opacity-40 border border-line-subtle hover:border-danger/35 text-[11px] text-ink-secondary hover:text-danger transition"
        >
          {t.aiClearAllChatsBtn}
        </button>
      </div>

      {extraSection}
    </div>
  );
}
