import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  Link2,
  Sparkles,
  Wifi,
  WifiOff
} from 'lucide-react';
import type {
  AiTutorContext,
  CourseProgressState,
  SubscriptionHandoffPrefs,
  SubscriptionTarget
} from '../../types';
import {
  SUBSCRIPTION_TARGET_LABELS,
  SUBSCRIPTION_TARGET_URLS,
  buildTutorSkillMarkdown,
  buildSubscriptionPrompt,
  copyTextToClipboard,
  downloadMarkdownFile,
  loadSubscriptionPrefs,
  saveSubscriptionPrefs
} from '../../utils/aiTutor';
import { getCardText, getLocalizedText } from '../../utils/helpers';
import type { CompanionConnectionStatus } from '../../hooks/useCompanionSync';
import type { UiTextMap } from '../../i18n';

export interface SubscriptionHandoffPanelProps {
  context: AiTutorContext;
  progress: CourseProgressState;
  socraticMode: boolean;
  companionStatus: CompanionConnectionStatus;
  prefillPrompt?: { text: string; nonce: number } | null;
  onConsumePrefill?: () => void;
  t: UiTextMap;
  onOpenSyncSettings: () => void;
}

export function SubscriptionHandoffPanel({
  context,
  progress,
  socraticMode,
  companionStatus,
  prefillPrompt = null,
  onConsumePrefill,
  t,
  onOpenSyncSettings
}: SubscriptionHandoffPanelProps) {
  const [prefs, setPrefs] = useState<SubscriptionHandoffPrefs>(() => loadSubscriptionPrefs());
  const [customPrompt, setCustomPrompt] = useState<string>('');
  const [copiedNotice, setCopiedNotice] = useState<{
    text: string;
    fallbackUrl?: string;
    fallbackLabel?: string;
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(false);

  const SKILL_EXPORT_STORAGE_KEY = 'trivial_skill_export_counts_v1';
  const [exportedSkillCounts, setExportedSkillCounts] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(SKILL_EXPORT_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, number>)
        : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = (notice: {
    text: string;
    fallbackUrl?: string;
    fallbackLabel?: string;
  }) => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    setCopiedNotice(notice);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setCopiedNotice(null);
    }, notice.fallbackUrl ? 6500 : 4000);
  };

  const currentUnlockedCount = progress.unlockedIds.length;
  const lastExportedCount = exportedSkillCounts[context.course.courseId];
  const staleSkillDelta =
    typeof lastExportedCount === 'number' && currentUnlockedCount > lastExportedCount
      ? currentUnlockedCount - lastExportedCount
      : 0;

  const entityKey = `${context.course.courseId}:${context.activeExercise?.id || ''}:${
    context.activeCard?.id || ''
  }:${context.activeBoss?.id || ''}:${
    context.view === 'atelier' ? context.activeAtelierTarget?.cardId || '' : ''
  }`;
  const prevEntityKeyRef = useRef<string>(entityKey);

  useEffect(() => {
    if (prevEntityKeyRef.current !== entityKey) {
      prevEntityKeyRef.current = entityKey;
      if (!prefillPrompt) setCustomPrompt('');
    }
  }, [entityKey, prefillPrompt]);

  useEffect(() => {
    if (!prefillPrompt) return;
    setCustomPrompt(prefillPrompt.text);
    onConsumePrefill?.();
  }, [prefillPrompt, onConsumePrefill]);

  const previewPromptText = useMemo(() => {
    if (!showPreview) return '';
    return buildSubscriptionPrompt({
      ctx: context,
      socraticMode,
      userTask: customPrompt || t.aiQuickHint,
      compactGemMode: prefs.gemCompactMode,
      includeRubricContract: Boolean(context.activeExercise?.rubric)
    });
  }, [showPreview, context, socraticMode, customPrompt, t.aiQuickHint, prefs.gemCompactMode]);

  const updatePrefs = (patch: Partial<SubscriptionHandoffPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveSubscriptionPrefs(next);
      return next;
    });
  };

  const quickChips = context.activeExercise
    ? [t.aiQuickHint, t.aiQuickCheckStrategy, t.aiQuickMissingPrereq, t.aiQuickPitfall]
    : context.activeCard
    ? [t.aiQuickIntuition, t.aiQuickPitfall, t.aiQuickCardExample, t.aiQuickMissingPrereq]
    : context.activeBoss
    ? [t.aiQuickBossPhase, t.aiQuickHint, t.aiQuickMissingPrereq]
    : [t.aiQuizWeakSpotsPrompt, t.aiQuickIntuition, t.aiQuickPitfall];

  const handleLaunch = async (taskText: string, includeRubricContract = false) => {
    const prompt = buildSubscriptionPrompt({
      ctx: context,
      socraticMode,
      userTask: taskText,
      compactGemMode: prefs.gemCompactMode,
      includeRubricContract
    });
    const label = SUBSCRIPTION_TARGET_LABELS[prefs.target];
    let fallbackUrl: string | undefined;
    let preOpenedWin: Window | null = null;
    if (prefs.target !== 'copy_only') {
      fallbackUrl = SUBSCRIPTION_TARGET_URLS[prefs.target];
      // Open synchronously under user gesture without `noopener` feature string so Safari allows it
      // and `!preOpenedWin` accurately detects real popup blockers; clear opener immediately.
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
    showNotice({
      text: ok
        ? prefs.target === 'copy_only'
          ? t.subCopiedPromptToast || 'Prompt copied to clipboard!'
          : (t.subCopiedAndOpenedToast || 'Copied! Paste into {target}.').replace('{target}', label)
        : t.subCopyFailedToast || 'Could not access clipboard — copy manually.',
      fallbackUrl: popupBlocked ? fallbackUrl : undefined,
      fallbackLabel: popupBlocked ? label : undefined
    });
  };

  const handleDownloadSkillPack = () => {
    const md = buildTutorSkillMarkdown({
      course: context.course,
      progress,
      locale: context.locale,
      masteryPct: context.masteryPct,
      weakChapterLabels: context.weakChapterLabels
    });
    downloadMarkdownFile(md, 'SKILL.md');
    setExportedSkillCounts((prev) => {
      const next = { ...prev, [context.course.courseId]: currentUnlockedCount };
      try {
        localStorage.setItem(SKILL_EXPORT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    showNotice({ text: t.subGemPackDownloaded || 'Tutor Skill (SKILL.md) downloaded!' });
  };

  const activeTitle = context.activeExercise
    ? getLocalizedText(context.activeExercise.title, context.locale)
    : context.activeCard
    ? getCardText(context.activeCard, context.locale).title
    : context.activeBoss
    ? getLocalizedText(context.activeBoss.title, context.locale)
    : context.view === 'atelier' && context.activeAtelierTarget
    ? `◎ ${context.activeAtelierTarget.title}`
    : null;

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {/* Intro & Companion Status Strip */}
      <div className="rounded-xl bg-subtle border border-line-subtle p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Sparkles className="w-3.5 h-3.5 text-axiom" />
              <span>{t.subModeTitle || 'Use Your AI Subscription (No API Key)'}</span>
            </div>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              {t.subModeDesc ||
                'Copies your live progress, notation, prerequisite DAG, and active problem straight into Gemini, Claude, or ChatGPT.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSyncSettings}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface hover:bg-elevated border border-line-subtle text-[11px] transition"
        >
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            {companionStatus === 'connected' ? (
              <Wifi className="w-3 h-3 text-success" />
            ) : (
              <WifiOff className="w-3 h-3 text-ink-muted" />
            )}
            <span>
              {companionStatus === 'connected'
                ? t.syncCompanionConnected || 'Local MCP Companion connected (127.0.0.1)'
                : companionStatus === 'offline'
                ? t.syncCompanionOffline || 'Local MCP Companion offline'
                : t.syncCompanionOff || 'Local MCP Companion: Off (optional)'}
            </span>
          </span>
          <span className="text-axiom font-semibold">{t.syncConfigureBtn || 'Configure'}</span>
        </button>
      </div>

      {/* Active Context Summary */}
      <div className="rounded-xl bg-surface border border-line-subtle px-3 py-2.5 space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-2 text-ink-muted">
          <span className="inline-flex items-center gap-1 font-medium">
            <Link2 className="w-3 h-3 text-axiom" />
            <span>{t.aiContextLabel}</span>
          </span>
          <span className="font-mono text-ink-secondary">
            {context.masteryPct}%{context.semesterWeek ? ` · W${context.semesterWeek}` : ''}
          </span>
        </div>
        {activeTitle && (
          <div className="text-xs font-semibold text-ink truncate">{activeTitle}</div>
        )}
        <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px]">
          {context.prerequisites && context.prerequisites.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-subtle border border-line-subtle text-ink-secondary">
              {(t.subBadgePrereqs || '{count} DAG prereqs').replace(
                '{count}',
                String(context.prerequisites.length)
              )}
            </span>
          )}
          {context.misconceptionSummary && context.misconceptionSummary.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-brand/10 border border-brand/30 text-brand-text">
              {(t.subBadgeMisconceptions || '{count} misconceptions').replace(
                '{count}',
                String(context.misconceptionSummary.length)
              )}
            </span>
          )}
          {context.activeExercise?.rubric && (
            <span className="px-1.5 py-0.5 rounded bg-theorem/10 border border-theorem/30 text-theorem">
              {(t.subBadgeRubric || 'Rubric ({pts} pts)').replace(
                '{pts}',
                String(context.activeExercise.rubric.maxPoints)
              )}
            </span>
          )}
          {context.view === 'atelier' && context.activeAtelierTarget && (
            <span className="px-1.5 py-0.5 rounded bg-brand/10 border border-brand/30 text-brand-text">
              {(t.subBadgeTarget || 'Target ({ref})').replace(
                '{ref}',
                context.activeAtelierTarget.chapterRef
              )}
            </span>
          )}
          {context.activeDraftText && (
            <span className="px-1.5 py-0.5 rounded bg-axiom/10 border border-axiom/30 text-axiom">
              {t.subBadgeDraftAttached || 'Draft attached'}
            </span>
          )}
        </div>
      </div>

      {/* Target AI Selector */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-ink-secondary">
          {t.subTargetLabel || 'Target Subscription'}
        </label>
        <div className="grid grid-cols-4 gap-1 bg-subtle p-1 rounded-xl border border-line-subtle">
          {(['gemini', 'claude', 'chatgpt', 'copy_only'] as SubscriptionTarget[]).map((tgt) => (
            <button
              key={tgt}
              type="button"
              onClick={() => updatePrefs({ target: tgt })}
              className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition truncate ${
                prefs.target === tgt
                  ? 'bg-elevated text-ink border border-line shadow-sm'
                  : 'text-ink-muted hover:text-ink border border-transparent'
              }`}
            >
              {tgt === 'copy_only'
                ? t.subTargetCopyOnly || SUBSCRIPTION_TARGET_LABELS[tgt]
                : SUBSCRIPTION_TARGET_LABELS[tgt]}
            </button>
          ))}
        </div>

        <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={prefs.gemCompactMode}
            onChange={(e) => updatePrefs({ gemCompactMode: e.target.checked })}
            className="mt-0.5 rounded border-line bg-subtle text-brand focus:ring-0"
          />
          <span className="text-[11px] text-ink-secondary leading-snug">
            <span className="font-medium text-ink inline-flex items-center gap-1">
              <Layers className="w-3 h-3 text-axiom" />
              <span>{t.subGemCompactToggle || 'Compact Skill Mode'}</span>
            </span>
            <span className="block text-ink-muted">
              {t.subGemCompactHint ||
                'Shorter prompt when your Gemini Skill / Project already has SKILL.md uploaded.'}
            </span>
            {prefs.gemCompactMode && staleSkillDelta > 0 && (
              <span className="block text-brand-text font-medium mt-0.5">
                {(
                  t.subSkillStaleHint ||
                  '+{count} new concepts since last SKILL.md export.'
                ).replace('{count}', String(staleSkillDelta))}
              </span>
            )}
          </span>
        </label>
      </div>

      {/* One-Click Quick Prompts */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-ink-secondary">{t.aiQuickPromptsLabel}</div>
        <div className="grid grid-cols-1 gap-1.5">
          {quickChips.map((chip, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => void handleLaunch(chip, false)}
              className="text-left px-3 py-2 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle hover:border-axiom/50 text-xs text-ink transition flex items-center justify-between gap-2"
            >
              <span className="leading-snug">{chip}</span>
              {prefs.target === 'copy_only' ? (
                <Copy className="w-3.5 h-3.5 text-ink-muted shrink-0" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5 text-ink-muted shrink-0" />
              )}
            </button>
          ))}
          {context.activeExercise && (
            <button
              type="button"
              onClick={() =>
                void handleLaunch(
                  'Evaluate my proof attempt for this exercise, point out any gaps or missing hypotheses, and conclude with the trivial-rubric JSON block.',
                  true
                )
              }
              className="text-left px-3 py-2 rounded-xl bg-axiom/10 hover:bg-axiom/20 border border-axiom/35 text-xs font-semibold text-axiom transition flex items-center justify-between gap-2"
            >
              <span>
                {prefs.target === 'copy_only'
                  ? t.subCopyProofOnlyBtn || 'Copy Proof Prompt'
                  : (t.subCopyProofForTargetBtn || t.subCopyProofBtn || 'Copy Proof for {target}').replace(
                      '{target}',
                      SUBSCRIPTION_TARGET_LABELS[prefs.target]
                    )}
              </span>
              {prefs.target === 'copy_only' ? (
                <Copy className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Custom Prompt Composer */}
      <div className="space-y-2">
        <textarea
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          rows={3}
          placeholder={
            t.subCustomPlaceholder ||
            'Ask a custom question or sketch your proof idea (bundled automatically with course context)...'
          }
          className="w-full px-3 py-2 rounded-xl bg-subtle border border-line-subtle focus:border-line-strong focus:outline-none text-xs text-ink placeholder:text-ink-muted resize-y"
        />
        <button
          type="button"
          onClick={() => void handleLaunch(customPrompt || t.aiQuickHint, Boolean(context.activeExercise?.rubric))}
          className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition inline-flex items-center justify-center gap-1.5"
        >
          {prefs.target === 'copy_only' ? (
            <Copy className="w-3.5 h-3.5" />
          ) : (
            <ExternalLink className="w-3.5 h-3.5" />
          )}
          <span>
            {prefs.target === 'copy_only'
              ? t.subCopyOnlyBtn || 'Copy Enriched Prompt'
              : (t.subCopyOpenBtn || 'Copy & Open {target}').replace(
                  '{target}',
                  SUBSCRIPTION_TARGET_LABELS[prefs.target]
                )}
          </span>
        </button>

        {/* Collapsible Prompt Preview (0 extra clutter when closed) */}
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={showPreview}
            onClick={() => setShowPreview((v) => !v)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-[11px] font-medium text-ink-secondary hover:text-ink transition inline-flex items-center justify-center gap-1.5"
          >
            {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>
              {showPreview
                ? t.subPreviewPromptHideBtn || 'Hide preview'
                : t.subPreviewPromptBtn || 'Preview prompt'}
            </span>
          </button>

          {showPreview && (
            <div className="rounded-xl bg-canvas border border-line-subtle p-2.5 space-y-2 animate-pop">
              <div className="flex items-center justify-between gap-2 text-[10px] text-ink-muted">
                <span className="font-mono tabular-nums">
                  {(t.subPreviewChars || '{count} chars').replace(
                    '{count}',
                    previewPromptText.length.toLocaleString()
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      const ok = await copyTextToClipboard(previewPromptText);
                      showNotice({
                        text: ok
                          ? t.subCopiedPromptToast || 'Prompt copied to clipboard!'
                          : t.subCopyFailedToast || 'Could not access clipboard — copy manually.'
                      });
                    })();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink font-medium transition"
                >
                  <Copy className="w-3 h-3" />
                  <span>{t.subCopyOnlyBtn || 'Copy'}</span>
                </button>
              </div>
              <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[10px] leading-relaxed text-ink-secondary">
                {previewPromptText}
              </pre>
            </div>
          )}
        </div>
      </div>

      {copiedNotice && (
        <div
          role="status"
          className="rounded-xl bg-success/10 border border-success/35 px-3 py-2 text-xs text-success flex flex-wrap items-center justify-between gap-2 animate-pop"
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{copiedNotice.text}</span>
          </span>
          {copiedNotice.fallbackUrl && copiedNotice.fallbackLabel && (
            <a
              href={copiedNotice.fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80 shrink-0"
            >
              <span>
                {(t.subOpenTargetFallback || 'Open {target}').replace(
                  '{target}',
                  copiedNotice.fallbackLabel
                )}
              </span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Tutor Skill (SKILL.md) Export */}
      <div className="pt-3 border-t border-line-subtle space-y-2">
        <button
          type="button"
          onClick={handleDownloadSkillPack}
          className="w-full py-2 px-3 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle hover:border-line text-xs font-medium text-ink transition inline-flex items-center justify-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5 text-brand" />
          <span>{t.subGemPackBtn || 'Download Tutor Skill (SKILL.md)'}</span>
        </button>
        <p className="text-[11px] text-ink-muted leading-relaxed">
          {t.subGemPackHint ||
            'Upload to Gemini (Customize → Skills → Upload skill), Claude Projects/Skills, or Gemini CLI.'}
        </p>
      </div>
    </div>
  );
}
