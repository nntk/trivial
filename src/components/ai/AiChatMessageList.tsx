import React from 'react';
import {
  Check,
  Compass,
  Copy,
  ImagePlus,
  Lightbulb,
  Link2,
  RotateCcw,
  Sparkles,
  Unlock,
  X
} from 'lucide-react';
import type { AiChatMessage } from '../../types';
import { MathText } from '../../utils/math';
import type { FailedAttempt } from './useAiChatThread';
import type { UiTextMap } from '../../i18n';

export interface AiChatMessageListProps {
  scrollRef: React.RefObject<HTMLDivElement>;
  messages: AiChatMessage[];
  quickChips: string[];
  isOldSession: boolean;
  streamingMsgId: string | null;
  copiedMsgId: string | null;
  showNudgeLadder: boolean;
  errorMsg: string | null;
  lastFailedAttempt: FailedAttempt | null;
  t: UiTextMap;
  onSendPrompt: (text: string, overrideImage?: string | null, replaceUserMsgId?: string) => void;
  onCopyMessage: (id: string, content: string) => void;
}

export function AiChatMessageList({
  scrollRef,
  messages,
  quickChips,
  isOldSession,
  streamingMsgId,
  copiedMsgId,
  showNudgeLadder,
  errorMsg,
  lastFailedAttempt,
  t,
  onSendPrompt,
  onCopyMessage
}: AiChatMessageListProps) {
  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-canvas/40">
      {messages.length === 0 && (
        <div className="space-y-3 py-3">
          <div className="rounded-xl bg-subtle/80 border border-line-subtle p-3.5 text-xs text-ink-secondary leading-relaxed">
            {t.aiWelcomeMsg}
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-ink-muted">
              {t.aiQuickPromptsLabel}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSendPrompt(chip)}
                  className="text-left text-xs px-2.5 py-1.5 rounded-xl bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3 h-3 text-axiom shrink-0" />
                  <span>{chip}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {isOldSession && messages.length > 0 && (
        <div className="flex items-center gap-2 text-[10px] text-ink-muted">
          <div className="flex-1 h-px bg-line-subtle" />
          <span>{t.aiPrevSessionLabel}</span>
          <div className="flex-1 h-px bg-line-subtle" />
        </div>
      )}

      {messages.map((m) => {
        const isStreamingThis = m.id === streamingMsgId;
        return (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`group relative max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-elevated border border-line text-ink'
                  : 'bg-surface border border-line-subtle text-ink'
              }`}
            >
              {m.imageDataUrl ? (
                <img
                  src={m.imageDataUrl}
                  alt={t.aiImageAttachedBadge || 'Attached work'}
                  className="mb-2 max-h-40 rounded-lg border border-line-subtle object-contain bg-canvas"
                />
              ) : m.hadImage ? (
                <div className="mb-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-subtle border border-line-subtle text-[10px] text-ink-muted">
                  <ImagePlus className="w-3 h-3" />
                  <span>{t.aiImageAttachedBadge}</span>
                </div>
              ) : null}

              {m.content ? (
                <div className="break-words">
                  <MathText content={m.content} rich cache={!isStreamingThis} />
                  {isStreamingThis && (
                    <span className="inline-block w-1.5 h-3.5 ml-1 bg-brand align-middle animate-pulse" />
                  )}
                </div>
              ) : isStreamingThis ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted animate-pulse">
                  <Sparkles className="w-3 h-3 text-axiom" />
                  <span>{t.aiThinking}</span>
                </span>
              ) : null}

              {m.role === 'assistant' && !isStreamingThis && m.content && (
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onCopyMessage(m.id, m.content)}
                    className="inline-flex items-center gap-1 text-[10px] text-ink-muted hover:text-ink transition"
                    title={t.aiCopyBtn}
                  >
                    {copiedMsgId === m.id ? (
                      <>
                        <Check className="w-3 h-3 text-success" />
                        <span className="text-success">{t.aiCopiedBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>{t.aiCopyBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {showNudgeLadder && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onSendPrompt(t.aiNudgeHintPrompt)}
            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition"
          >
            <Lightbulb className="w-3 h-3 text-brand" />
            <span>{t.aiNudgeHintLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => onSendPrompt(t.aiNudgeTheoremPrompt)}
            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition"
          >
            <Compass className="w-3 h-3 text-axiom" />
            <span>{t.aiNudgeTheoremLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => onSendPrompt(t.aiNudgePrereqPrompt)}
            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition"
          >
            <Link2 className="w-3 h-3 text-auxiliary" />
            <span>{t.aiNudgePrereqLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => onSendPrompt(t.aiNudgeStepPrompt)}
            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition"
          >
            <Unlock className="w-3 h-3 text-ink-muted" />
            <span>{t.aiNudgeStepLabel}</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-danger/10 border border-danger/35 p-3 text-xs text-danger space-y-2">
          <div className="flex items-start gap-1.5">
            <X className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {lastFailedAttempt && (
            <button
              type="button"
              onClick={() =>
                onSendPrompt(
                  lastFailedAttempt.text,
                  lastFailedAttempt.imageDataUrl || null,
                  lastFailedAttempt.failedUserMsgId
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-elevated border border-danger/35 text-danger text-[11px] font-medium transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.aiRetryBtn}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
