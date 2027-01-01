import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ImagePlus,
  PenTool,
  Sparkles,
  Type
} from 'lucide-react';
import type {
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  ParsedRubricCritique,
  PracticeExercise,
  SelfCheckConfidence,
  StagedProofCritique,
  SubscriptionTarget
} from '../../types';
import {
  SUBSCRIPTION_PREFS_EVENT,
  enrichContextForExercise,
  evaluateProofWithAi,
  isAiConfigured,
  loadSubscriptionPrefs,
  parseAiRubricCritique
} from '../../utils/aiTutor';
import { downscaleImageFile } from '../../utils/imageUtils';
import { useProofCanvas } from './proof/useProofCanvas';
import { ProofDrawTab } from './proof/ProofDrawTab';
import { ProofAiBar, type ProofResultState } from './proof/ProofAiBar';
import { ProofPhotoTab } from './proof/ProofPhotoTab';
import { ProofTextTab } from './proof/ProofTextTab';
import type { UiTextMap } from '../../i18n';

export interface ProofWorkspaceProps {
  exercise: PracticeExercise;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  t: UiTextMap;
  onAskAiExercise: (
    exercise: PracticeExercise,
    prompt?: string,
    handoff?: Omit<AiTutorHandoffPayload, 'nonce'>
  ) => void;
  onAiEvaluationComplete?: (result: {
    feedback: string;
    suggestedRating: SelfCheckConfidence;
    parsedCritique?: ParsedRubricCritique;
    hasStudentAttempt?: boolean;
  }) => void;
  stagedCritique?: StagedProofCritique | null;
  onAcknowledgeStagedCritique?: (critiqueId: string) => void;
  onDraftSnapshotChange?: (snap: {
    exerciseId: string;
    draftText: string;
    imageDataUrl: string | null;
  }) => void;
  /** Optional draft injected from SoftEffortGate so typed ideas are preserved in the text tab. */
  injectedDraft?: { text: string; nonce: number } | null;
  /** Fires whenever the student has non-empty written, drawn, or photo work. */
  onHasWorkChange?: (hasWork: boolean) => void;
  /** Hides Subscription copy-prompt controls containing the official solution during active Mock Exams. */
  hideReferenceCopy?: boolean;
  compact?: boolean;
  defaultOpen?: boolean;
}

export function ProofWorkspace({
  exercise,
  aiConfig,
  aiContext,
  t,
  onAskAiExercise,
  onAiEvaluationComplete,
  stagedCritique = null,
  onAcknowledgeStagedCritique,
  onDraftSnapshotChange,
  injectedDraft = null,
  onHasWorkChange,
  hideReferenceCopy = false,
  compact = false,
  defaultOpen = false
}: ProofWorkspaceProps) {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [activeTab, setActiveTab] = useState<'draw' | 'photo' | 'text'>('draw');
  const {
    strokes,
    setStrokes,
    penColor,
    setPenColor,
    penSize,
    setPenSize,
    eraserOn,
    setEraserOn,
    stylusOnly,
    setStylusOnly,
    canvasVisible,
    containerRef,
    canvasRef,
    handlePointerDown,
    handlePointerMove,
    finishStroke,
    exportCanvasPng
  } = useProofCanvas({ isOpen, activeTab, compact, defaultOpen });

  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [proofDraft, setProofDraft] = useState<string>('');
  const [proofChecking, setProofChecking] = useState<boolean>(false);
  const [proofResult, setProofResult] = useState<ProofResultState | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [showPasteBox, setShowPasteBox] = useState<boolean>(false);
  const [pasteInput, setPasteInput] = useState<string>('');
  const [subNotice, setSubNotice] = useState<{
    text: string;
    fallbackUrl?: string;
    fallbackLabel?: string;
  } | null>(null);
  const subNoticeTimerRef = useRef<number | null>(null);
  const [subTarget, setSubTarget] = useState<SubscriptionTarget>(() => loadSubscriptionPrefs().target);

  useEffect(() => {
    const syncPrefs = () => setSubTarget(loadSubscriptionPrefs().target);
    window.addEventListener(SUBSCRIPTION_PREFS_EVENT, syncPrefs);
    return () => {
      window.removeEventListener(SUBSCRIPTION_PREFS_EVENT, syncPrefs);
      if (subNoticeTimerRef.current !== null) {
        window.clearTimeout(subNoticeTimerRef.current);
      }
    };
  }, []);

  const showSubNotice = (notice: {
    text: string;
    fallbackUrl?: string;
    fallbackLabel?: string;
  }) => {
    if (subNoticeTimerRef.current !== null) window.clearTimeout(subNoticeTimerRef.current);
    setSubNotice(notice);
    subNoticeTimerRef.current = window.setTimeout(() => {
      subNoticeTimerRef.current = null;
      setSubNotice(null);
    }, notice.fallbackUrl ? 6500 : 4000);
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasInteractedRef = useRef<boolean>(false);

  // Adopt draft text submitted from SoftEffortGate without discarding user work
  useEffect(() => {
    if (!injectedDraft?.text) return;
    hasInteractedRef.current = true;
    setProofDraft((prev) => (prev.trim() ? prev : injectedDraft.text));
  }, [injectedDraft]);

  // Notify parent when student creates/clears proof work (satisfies Effort Gate offline)
  const onHasWorkChangeRef = useRef(onHasWorkChange);
  onHasWorkChangeRef.current = onHasWorkChange;
  const hasWorkNow = strokes.length > 0 || Boolean(uploadedImage) || Boolean(proofDraft.trim());
  useEffect(() => {
    if (hasWorkNow) {
      hasInteractedRef.current = true;
    }
    onHasWorkChangeRef.current?.(hasWorkNow);
  }, [hasWorkNow]);

  // Only emit live draft snapshots after actual user interaction (prevents collapsed cards in list view
  // from clobbering liveProofRef or causing N root App re-renders on mount/pagination).
  useEffect(() => {
    if (!onDraftSnapshotChange || !hasInteractedRef.current) return;
    const timer = setTimeout(() => {
      onDraftSnapshotChange({
        exerciseId: exercise.id,
        draftText: proofDraft,
        imageDataUrl: uploadedImage || exportCanvasPng() || null
      });
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id, proofDraft, uploadedImage, strokes, onDraftSnapshotChange]);

  const imageSeqRef = useRef(0);

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setProofError('Only PNG, JPEG, WebP, or GIF images are supported.');
      return;
    }
    const seq = ++imageSeqRef.current;
    try {
      const dataUrl = await downscaleImageFile(file);
      if (imageSeqRef.current !== seq) return;
      setUploadedImage(dataUrl);
      setProofError(null);
    } catch (err) {
      if (imageSeqRef.current !== seq) return;
      setProofError(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) {
          e.preventDefault();
          void handleImageFile(f);
          setActiveTab('photo');
          break;
        }
      }
    }
  };

  const insertLatexChip = (snippet: string) => {
    const el = textareaRef.current;
    const baseText = proofDraft;
    const start = el?.selectionStart ?? baseText.length;
    const end = el?.selectionEnd ?? baseText.length;
    // Count unescaped '$' before cursor: odd means we're already inside inline math
    const before = baseText.slice(0, start);
    let dollarCount = 0;
    for (let i = 0; i < before.length; i++) {
      if (before[i] === '$' && (i === 0 || before[i - 1] !== '\\')) dollarCount += 1;
    }
    const insideMath = dollarCount % 2 === 1;
    const payload = insideMath ? snippet : `$${snippet.trim()}$`;
    const next = baseText.slice(0, start) + payload + baseText.slice(end);
    setProofDraft(next);
    if (el) {
      window.requestAnimationFrame(() => {
        el.focus();
        const pos = start + payload.length;
        el.setSelectionRange(pos, pos);
      });
    }
  };

  const hasContent = strokes.length > 0 || Boolean(uploadedImage) || Boolean(proofDraft.trim());

  const evalAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      evalAbortRef.current?.abort();
    };
  }, [exercise.id]);

  const handleCancelCheckProof = () => {
    if (evalAbortRef.current) {
      evalAbortRef.current.abort();
      evalAbortRef.current = null;
    }
    setProofChecking(false);
  };

  const handleCheckProof = async () => {
    if (!hasContent || proofChecking) return;
    if (!isAiConfigured(aiConfig)) {
      onAskAiExercise(exercise);
      return;
    }
    evalAbortRef.current?.abort();
    const controller = new AbortController();
    evalAbortRef.current = controller;
    setProofChecking(true);
    setProofError(null);
    try {
      const imageDataUrl = uploadedImage || exportCanvasPng();
      const res = await evaluateProofWithAi(
        aiConfig,
        enrichContextForExercise(aiContext, exercise),
        exercise,
        proofDraft,
        imageDataUrl,
        controller.signal
      );
      if (controller.signal.aborted) return;
      setProofResult({ ...res, imageDataUrl, submittedDraft: proofDraft.trim() });
      onAiEvaluationComplete?.(res);
    } catch (err) {
      if (controller.signal.aborted) return;
      setProofError(err instanceof Error ? err.message : String(err));
    } finally {
      if (!controller.signal.aborted) {
        setProofChecking(false);
      }
    }
  };

  const handleApplyStagedCritique = () => {
    if (!stagedCritique) return;
    const c = stagedCritique.critique;
    setIsOpen(true);
    setProofResult({
      feedback: c.feedbackMarkdown || t.subCritiqueAppliedFallback || 'Critique applied to rubric.',
      suggestedRating: c.suggestedRating || 'again',
      submittedDraft: proofDraft.trim() || undefined
    });
    onAiEvaluationComplete?.({
      feedback: c.feedbackMarkdown,
      suggestedRating: c.suggestedRating || 'again',
      parsedCritique: c,
      hasStudentAttempt: Boolean(proofDraft.trim() || uploadedImage || strokes.length > 0)
    });
    onAcknowledgeStagedCritique?.(stagedCritique.id);
  };

  if (!isOpen) {
    return (
      <div className="mb-3 space-y-2">
        {stagedCritique && (
          <div className="rounded-xl bg-axiom/12 border border-axiom/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 animate-pop">
            <span className="text-xs font-medium text-axiom inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {t.mcpCritiqueReadyBanner || 'AI critique ready via MCP — review and apply.'}
              </span>
            </span>
            <button
              type="button"
              onClick={handleApplyStagedCritique}
              className="px-2.5 py-1 rounded-lg bg-axiom text-ink-inverse text-[11px] font-bold transition hover:opacity-90"
            >
              {t.subApplyCritiqueBtn || 'Apply Critique'}
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-expanded={false}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-subtle/70 hover:bg-subtle border border-line-subtle hover:border-line text-xs font-medium text-ink-secondary hover:text-ink transition"
        >
          <span className="inline-flex items-center gap-2">
            <PenTool className="w-3.5 h-3.5 text-axiom" />
            <span>{t.proofScratchpadToggle || t.proofWorkspaceTitle}</span>
            {hasContent && (
              <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
            )}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
        </button>
      </div>
    );
  }

  return (
    <div
      onPaste={handlePaste}
      className="mt-2 mb-3.5 rounded-xl bg-subtle/60 border border-line-subtle p-3 space-y-2.5"
    >
      {/* Header + Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-surface p-0.5 border border-line-subtle">
          <button
            type="button"
            onClick={() => setActiveTab('draw')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
              activeTab === 'draw'
                ? 'bg-elevated text-ink font-semibold shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <PenTool className="w-3 h-3" />
            <span>{t.proofTabDraw}</span>
            {strokes.length > 0 && (
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('photo')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
              activeTab === 'photo'
                ? 'bg-elevated text-ink font-semibold shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <ImagePlus className="w-3 h-3" />
            <span>{t.proofTabPhoto}</span>
            {uploadedImage && (
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('text')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
              activeTab === 'text'
                ? 'bg-elevated text-ink font-semibold shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Type className="w-3 h-3" />
            <span>{t.proofTabText}</span>
            {proofDraft.trim() && (
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-expanded={true}
          aria-label={t.close}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-ink-muted hover:text-ink hover:bg-elevated transition"
        >
          <span className="hidden sm:inline">{t.proofWorkspaceTitle}</span>
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* TAB 1: Stylus / Drawing Canvas */}
      {activeTab === 'draw' && (
        <ProofDrawTab
          containerRef={containerRef}
          canvasRef={canvasRef}
          canvasVisible={canvasVisible}
          compact={compact}
          strokesCount={strokes.length}
          penColor={penColor}
          penSize={penSize}
          eraserOn={eraserOn}
          stylusOnly={stylusOnly}
          t={t}
          onSelectColor={(hex) => {
            setEraserOn(false);
            setPenColor(hex);
          }}
          onTogglePenSize={() => setPenSize((s) => (s === 2.6 ? 4.4 : 2.6))}
          onToggleEraser={() => setEraserOn((e) => !e)}
          onToggleStylusOnly={() => setStylusOnly((s) => !s)}
          onUndo={() => setStrokes((prev) => prev.slice(0, -1))}
          onClear={() => setStrokes([])}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerFinish={finishStroke}
        />
      )}

      {/* TAB 2: Photo / Image Upload or Paste */}
      {activeTab === 'photo' && (
        <ProofPhotoTab
          uploadedImage={uploadedImage}
          fileInputRef={fileInputRef}
          t={t}
          onImageFile={(f) => void handleImageFile(f)}
          onClearImage={() => setUploadedImage(null)}
        />
      )}

      {/* TAB 3: Visible Text / LaTeX Scratchpad with Live KaTeX Preview */}
      {activeTab === 'text' && (
        <ProofTextTab
          textareaRef={textareaRef}
          proofDraft={proofDraft}
          compact={compact}
          t={t}
          onChangeDraft={setProofDraft}
          onInsertChip={insertLatexChip}
        />
      )}

      {/* AI Proof Evaluation Bar (BYOK + Subscription Web Handoff + PNG Export) */}
      <ProofAiBar
        exercise={exercise}
        aiConfig={aiConfig}
        aiContext={aiContext}
        t={t}
        hideReferenceCopy={hideReferenceCopy}
        hasContent={hasContent}
        hasVisual={Boolean(uploadedImage || strokes.length > 0)}
        proofDraft={proofDraft}
        proofChecking={proofChecking}
        proofResult={proofResult}
        proofError={proofError}
        stagedCritique={stagedCritique}
        subTarget={subTarget}
        subNotice={subNotice}
        showPasteBox={showPasteBox}
        pasteInput={pasteInput}
        exportCanvasPng={exportCanvasPng}
        uploadedImage={uploadedImage}
        onShowSubNotice={showSubNotice}
        onCheckProof={() => void handleCheckProof()}
        onCancelCheckProof={handleCancelCheckProof}
        onApplyStagedCritique={handleApplyStagedCritique}
        onTogglePasteBox={() => setShowPasteBox((s) => !s)}
        onChangePasteInput={setPasteInput}
        onCancelPasteBox={() => {
          setPasteInput('');
          setShowPasteBox(false);
        }}
        onApplyPastedCritique={() => {
          const parsed = parseAiRubricCritique(pasteInput, exercise.rubric);
          const rating = parsed.suggestedRating || 'again';
          setProofResult({
            feedback:
              parsed.feedbackMarkdown ||
              (parsed.hasStructuredBlock
                ? t.subCritiqueAppliedFallback || 'Structured rubric feedback applied below.'
                : pasteInput.trim()),
            suggestedRating: rating,
            submittedDraft: proofDraft.trim() || undefined
          });
          onAiEvaluationComplete?.({
            feedback: parsed.feedbackMarkdown,
            suggestedRating: rating,
            parsedCritique: parsed,
            hasStudentAttempt: Boolean(proofDraft.trim() || uploadedImage || strokes.length > 0)
          });
          setShowPasteBox(false);
          setPasteInput('');
        }}
        onAskAiExercise={onAskAiExercise}
      />
    </div>
  );
}
