import { Check, ClipboardPaste, Copy, ExternalLink, Sparkles, X } from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  PracticeExercise,
  SelfCheckConfidence,
  StagedProofCritique,
  SubscriptionTarget
} from '../../../types';
import { MathText } from '../../../utils/math';
import {
  SUBSCRIPTION_TARGET_LABELS,
  SUBSCRIPTION_TARGET_URLS,
  buildSubscriptionPrompt,
  copyOrDownloadPng,
  copyTextToClipboard,
  enrichContextForExercise,
  isAiConfigured,
  loadSubscriptionPrefs
} from '../../../utils/aiTutor';
import type { UiTextMap } from '../../../i18n';

export interface ProofResultState {
  feedback: string;
  suggestedRating: SelfCheckConfidence;
  imageDataUrl?: string;
  submittedDraft?: string;
}

export interface ProofAiBarProps {
  exercise: PracticeExercise;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  t: UiTextMap;
  hideReferenceCopy: boolean;
  hasContent: boolean;
  hasVisual: boolean;
  proofDraft: string;
  proofChecking: boolean;
  proofResult: ProofResultState | null;
  proofError: string | null;
  stagedCritique: StagedProofCritique | null;
  subTarget: SubscriptionTarget;
  subNotice: { text: string; fallbackUrl?: string; fallbackLabel?: string } | null;
  showPasteBox: boolean;
  pasteInput: string;
  exportCanvasPng: () => string | undefined;
  uploadedImage: string | null;
  onShowSubNotice: (notice: { text: string; fallbackUrl?: string; fallbackLabel?: string }) => void;
  onCheckProof: () => void;
  onCancelCheckProof: () => void;
  onApplyStagedCritique: () => void;
  onTogglePasteBox: () => void;
  onChangePasteInput: (val: string) => void;
  onCancelPasteBox: () => void;
  onApplyPastedCritique: () => void;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
}

export function ProofAiBar({
  exercise,
  aiConfig,
  aiContext,
  t,
  hideReferenceCopy,
  hasContent,
  hasVisual,
  proofDraft,
  proofChecking,
  proofResult,
  proofError,
  stagedCritique,
  subTarget,
  subNotice,
  showPasteBox,
  pasteInput,
  exportCanvasPng,
  uploadedImage,
  onShowSubNotice,
  onCheckProof,
  onCancelCheckProof,
  onApplyStagedCritique,
  onTogglePasteBox,
  onChangePasteInput,
  onCancelPasteBox,
  onApplyPastedCritique,
  onAskAiExercise
}: ProofAiBarProps) {
  const handleCopyPrompt = () => {
    void (async () => {
      const prefs = loadSubscriptionPrefs();
      const prompt = buildSubscriptionPrompt({
        ctx: enrichContextForExercise(aiContext, exercise),
        socraticMode: false,
        userTask:
          'Evaluate my proof attempt for this exercise, pinpoint any logical gaps or missing hypotheses, and conclude with the trivial-rubric JSON block.',
        compactGemMode: prefs.gemCompactMode,
        includeRubricContract: true,
        studentDraft: proofDraft,
        hasProofImage: hasVisual
      });
      const label = SUBSCRIPTION_TARGET_LABELS[prefs.target];
      let fallbackUrl: string | undefined;
      let preOpenedWin: Window | null = null;
      if (prefs.target !== 'copy_only') {
        fallbackUrl = SUBSCRIPTION_TARGET_URLS[prefs.target];
        preOpenedWin = window.open('about:blank', '_blank');
        if (preOpenedWin) preOpenedWin.opener = null;
      }
      const ok = await copyTextToClipboard(prompt);
      let popupBlocked = false;
      if (fallbackUrl) {
        if (preOpenedWin) {
          try {
            preOpenedWin.location.href = fallbackUrl;
          } catch {
            popupBlocked = true;
          }
        } else {
          popupBlocked = true;
        }
      }
      const text = !ok
        ? t.subCopyFailedToast || 'Clipboard unavailable.'
        : prefs.target === 'copy_only'
        ? hasVisual
          ? t.subCopiedWithImgToast || 'Prompt copied! Also attach your proof via Copy / Save PNG.'
          : t.subCopiedPromptToast || 'Prompt copied to clipboard!'
        : hasVisual
        ? (
            t.subCopiedAndOpenedWithImgToast ||
            'Copied! Paste into {target} and also attach your proof PNG.'
          ).replace('{target}', label)
        : (t.subCopiedAndOpenedToast || 'Copied! Paste into {target}.').replace(
            '{target}',
            label
          );
      onShowSubNotice({
        text,
        fallbackUrl: popupBlocked ? fallbackUrl : undefined,
        fallbackLabel: popupBlocked ? label : undefined
      });
    })();
  };

  const handleExportPng = () => {
    void (async () => {
      const dataUrl = uploadedImage || exportCanvasPng();
      if (!dataUrl) return;
      const mode = await copyOrDownloadPng(dataUrl, `trivial-proof-${exercise.id}.png`);
      onShowSubNotice({
        text:
          mode === 'copied'
            ? t.subPngCopiedToast || 'Proof PNG copied to clipboard!'
            : mode === 'downloaded'
            ? t.subPngDownloadedToast || 'Proof PNG downloaded!'
            : t.subPngExportFailed || 'Could not export proof PNG.'
      });
    })();
  };

  return (
    <>
      {stagedCritique && (
        <div className="rounded-xl bg-axiom/12 border border-axiom/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 animate-pop">
          <span className="text-xs font-medium text-axiom inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>
              {t.mcpCritiqueReadyBanner || 'AI critique ready from Gemini CLI — review and apply.'}
            </span>
          </span>
          <button
            type="button"
            onClick={onApplyStagedCritique}
            className="px-2.5 py-1 rounded-lg bg-axiom text-ink-inverse text-[11px] font-bold transition hover:opacity-90"
          >
            {t.subApplyCritiqueBtn || 'Apply Critique'}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {!hideReferenceCopy && isAiConfigured(aiConfig) && (
            <button
              type="button"
              disabled={proofChecking || !hasContent}
              onClick={onCheckProof}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold transition active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{proofChecking ? t.aiThinking : t.aiCheckProofToggle}</span>
            </button>
          )}
          {!hideReferenceCopy && (
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition active:scale-95"
            >
              {subTarget === 'copy_only' ? (
                <Copy className="w-3.5 h-3.5" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              <span>
                {subTarget === 'copy_only'
                  ? t.subCopyProofOnlyBtn || 'Copy Proof Prompt'
                  : (t.subCopyProofForTargetBtn || t.subCopyProofBtn || 'Copy Proof for {target}').replace(
                      '{target}',
                      SUBSCRIPTION_TARGET_LABELS[subTarget]
                    )}
              </span>
            </button>
          )}
          {hasVisual && (
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-xs font-medium transition"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{t.subCopyPngBtn || 'Copy / Save PNG'}</span>
            </button>
          )}
          {!hideReferenceCopy && (
            <button
              type="button"
              onClick={onTogglePasteBox}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                showPasteBox
                  ? 'bg-elevated border-line-strong text-ink'
                  : 'bg-subtle hover:bg-elevated border-line-subtle text-ink-secondary hover:text-ink'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-axiom" />
              <span>{t.subPasteCritiqueTitle || 'Paste AI Critique'}</span>
            </button>
          )}
          {proofChecking && (
            <button
              type="button"
              onClick={onCancelCheckProof}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-danger/10 hover:bg-danger/20 border border-danger/35 text-danger text-xs font-semibold transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t.cancel}</span>
            </button>
          )}
        </div>
        {proofResult && (
          <span className="text-[11px] text-sky-300">
            {t.aiSuggestedRating}: <b className="uppercase">{proofResult.suggestedRating}</b>
          </span>
        )}
      </div>

      {subNotice && (
        <div
          role="status"
          className="text-xs text-success bg-success/10 border border-success/35 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 animate-pop"
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{subNotice.text}</span>
          </span>
          {subNotice.fallbackUrl && subNotice.fallbackLabel && (
            <a
              href={subNotice.fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80 shrink-0"
            >
              <span>
                {(t.subOpenTargetFallback || 'Open {target}').replace(
                  '{target}',
                  subNotice.fallbackLabel
                )}
              </span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {!hideReferenceCopy && showPasteBox && (
        <div className="rounded-xl bg-subtle/80 border border-line-subtle p-3 space-y-2 animate-pop">
          <textarea
            value={pasteInput}
            onChange={(e) => onChangePasteInput(e.target.value)}
            rows={4}
            placeholder={
              t.subPasteCritiquePlaceholder ||
              "Paste Gemini's entire reply (prose + ```trivial-rubric JSON block) or just the JSON..."
            }
            className="w-full px-3 py-2 rounded-lg bg-surface border border-line-subtle focus:border-line-strong focus:outline-none text-xs text-ink placeholder:text-ink-muted resize-y font-mono"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancelPasteBox}
              className="px-2.5 py-1 rounded-lg text-[11px] text-ink-muted hover:text-ink transition"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={!pasteInput.trim()}
              onClick={onApplyPastedCritique}
              className="px-3 py-1.5 rounded-lg bg-axiom hover:opacity-90 disabled:opacity-40 text-ink-inverse text-xs font-bold transition"
            >
              {t.subApplyCritiqueBtn || 'Apply Critique'}
            </button>
          </div>
        </div>
      )}

      {proofError && (
        <div className="text-xs text-danger bg-danger/10 border border-danger/35 rounded-lg px-3 py-2 flex items-center gap-1.5">
          <X className="w-3.5 h-3.5 shrink-0" />
          <span>{proofError}</span>
        </div>
      )}

      {proofResult && (
        <div className="rounded-xl bg-surface border border-line p-3 text-xs sm:text-sm text-ink leading-relaxed space-y-2.5 animate-pop">
          <MathText content={proofResult.feedback} rich />
          <div className="pt-1.5 border-t border-line-subtle flex justify-end">
            <button
              type="button"
              onClick={() =>
                onAskAiExercise(exercise, undefined, {
                  seedMessages: [
                    {
                      role: 'user',
                      content:
                        proofResult.submittedDraft ||
                        t.aiImageOnlyPrompt ||
                        'Please review my proof attempt.',
                      imageDataUrl: proofResult.imageDataUrl
                    },
                    {
                      role: 'assistant',
                      content: proofResult.feedback
                    }
                  ]
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-[11px] font-medium transition"
            >
              <Sparkles className="w-3 h-3 text-axiom" />
              <span>{t.aiDiscussFeedbackBtn}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
