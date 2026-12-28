import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Eraser,
  ExternalLink,
  ImagePlus,
  PenTool,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X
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
import { MathText } from '../../utils/math';
import {
  SUBSCRIPTION_PREFS_EVENT,
  SUBSCRIPTION_TARGET_LABELS,
  SUBSCRIPTION_TARGET_URLS,
  buildSubscriptionPrompt,
  copyOrDownloadPng,
  copyTextToClipboard,
  enrichContextForExercise,
  evaluateProofWithAi,
  isAiConfigured,
  loadSubscriptionPrefs,
  parseAiRubricCritique
} from '../../utils/aiTutor';
import { downscaleImageFile } from '../../utils/imageUtils';
import { useWakeLock } from '../../utils/pwa';
import { getThemeRuntimePalette } from '../../utils/theme';

import {
  drawSegmentOnContext,
  drawStrokesOnContext,
  PEN_COLORS,
  type CanvasStroke,
  type StrokePoint
} from './proof/canvasHelpers';
import { ProofPhotoTab } from './proof/ProofPhotoTab';
import { ProofTextTab } from './proof/ProofTextTab';

export interface ProofWorkspaceProps {
  exercise: PracticeExercise;
  aiConfig: AiTutorConfig;
  aiContext: AiTutorContext;
  t: Record<string, string>;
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
  const [strokes, setStrokes] = useState<CanvasStroke[]>([]);
  // Only acquire screen wake lock once the user actually draws on this canvas
  useWakeLock(isOpen && activeTab === 'draw' && strokes.length > 0);
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].hex);
  const [penSize, setPenSize] = useState<number>(2.6);
  const [eraserOn, setEraserOn] = useState<boolean>(false);
  const [stylusOnly, setStylusOnly] = useState<boolean>(false);
  const [canvasVisible, setCanvasVisible] = useState<boolean>(compact || defaultOpen);

  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [proofDraft, setProofDraft] = useState<string>('');
  const [proofChecking, setProofChecking] = useState<boolean>(false);
  const [proofResult, setProofResult] = useState<{
    feedback: string;
    suggestedRating: SelfCheckConfidence;
    imageDataUrl?: string;
    submittedDraft?: string;
  } | null>(null);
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

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<CanvasStroke[]>([]);
  const activeStrokeRef = useRef<CanvasStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasInteractedRef = useRef<boolean>(false);

  strokesRef.current = strokes;

  // Adopt draft text submitted from SoftEffortGate without discarding user work
  useEffect(() => {
    if (!injectedDraft?.text) return;
    hasInteractedRef.current = true;
    setProofDraft((prev) => (prev.trim() ? prev : injectedDraft.text));
  }, [injectedDraft]);

  // Notify parent when student creates/clears proof work (satisfies Effort Gate offline)
  const hasWorkNow = strokes.length > 0 || Boolean(uploadedImage) || Boolean(proofDraft.trim());
  useEffect(() => {
    if (hasWorkNow) {
      hasInteractedRef.current = true;
    }
    onHasWorkChange?.(hasWorkNow);
  }, [hasWorkNow, onHasWorkChange]);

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

  // Clear stuck pointer capture if canvas unmounts or user switches tabs mid-stroke
  useEffect(() => {
    if (!canvasVisible || activeTab !== 'draw') {
      activePointerIdRef.current = null;
      activeStrokeRef.current = null;
    }
  }, [canvasVisible, activeTab]);

  // Lazy-mount the 2x-DPR drawing canvas only when open and near the viewport so listing
  // dozens of self-check exercises does not allocate simultaneous GPU canvases.
  useEffect(() => {
    if (!isOpen || activeTab !== 'draw') {
      setCanvasVisible(false);
      return;
    }
    if (compact || typeof IntersectionObserver === 'undefined') {
      setCanvasVisible(true);
      return;
    }
    const node = containerRef.current;
    if (!node) return;
    setCanvasVisible(true);
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setCanvasVisible(entry.isIntersecting);
        }
      },
      { rootMargin: '240px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [compact, isOpen, activeTab]);

  const paletteRef = useRef(getThemeRuntimePalette());

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const allStrokes = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;
    // Draw strokes transparently over the CSS background grid so eraser never wipes grid lines
    drawStrokesOnContext(ctx, allStrokes, rect.width, rect.height, true, paletteRef.current);
  }, []);

  useEffect(() => {
    if (activeTab !== 'draw' || !canvasVisible) return;
    paletteRef.current = getThemeRuntimePalette();
    redrawCanvas();
    const onResize = () => redrawCanvas();
    window.addEventListener('resize', onResize);
    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            paletteRef.current = getThemeRuntimePalette();
            redrawCanvas();
          })
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
    return () => {
      window.removeEventListener('resize', onResize);
      mo?.disconnect();
    };
  }, [activeTab, canvasVisible, strokes, redrawCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pressure =
      e.pointerType === 'pen' && e.pressure > 0 ? Math.min(1, e.pressure) : 0.5;
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      p: pressure
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stylusOnly && e.pointerType === 'touch') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignore secondary touches while a stroke is already in progress
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    const stroke: CanvasStroke = {
      points: [pt],
      color: penColor,
      size: eraserOn ? 18 : penSize,
      isEraser: eraserOn
    };
    activeStrokeRef.current = stroke;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSegmentOnContext(ctx, stroke, 0, paletteRef.current.canvasInkDefault);
    } else {
      redrawCanvas();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const active = activeStrokeRef.current;
    if (!active) return;
    if (stylusOnly && e.pointerType === 'touch') return;
    const pt = getCanvasPoint(e);
    const last = active.points[active.points.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.2) return;
    active.points.push(pt);
    // Incremental O(1) segment draw using cached theme palette (zero per-move getComputedStyle)
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSegmentOnContext(
        ctx,
        active,
        active.points.length - 1,
        paletteRef.current.canvasInkDefault
      );
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    const finished = activeStrokeRef.current;
    if (!finished) return;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, finished]);
  };

  const exportCanvasPng = (): string | undefined => {
    if (strokes.length === 0) return undefined;
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    // Compute actual bounding box across strokes so offscreen/resized exports never clip handwriting
    let maxX = 0;
    let maxY = 0;
    for (const s of strokes) {
      for (const p of s.points) {
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    const width = Math.max(240, Math.round(rect?.width || 0), Math.ceil(maxX + 24));
    const height = Math.max(160, Math.round(rect?.height || (compact ? 200 : 260)), Math.ceil(maxY + 24));
    const off = document.createElement('canvas');
    const scale = 2;
    off.width = width * scale;
    off.height = height * scale;
    const ctx = off.getContext('2d');
    if (!ctx) return undefined;
    // Composite strokes onto an intermediate canvas so destination-out eraser doesn't punch out canvasBg
    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = off.width;
    inkCanvas.height = off.height;
    const inkCtx = inkCanvas.getContext('2d');
    if (!inkCtx) return undefined;
    inkCtx.setTransform(scale, 0, 0, scale, 0, 0);
    drawStrokesOnContext(inkCtx, strokes, width, height, true, paletteRef.current);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = paletteRef.current.canvasBg;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(inkCanvas, 0, 0, width, height);
    return off.toDataURL('image/png');
  };

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setProofError('Only PNG, JPEG, WebP, or GIF images are supported.');
      return;
    }
    try {
      const dataUrl = await downscaleImageFile(file);
      setUploadedImage(dataUrl);
      setProofError(null);
    } catch (err) {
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
      suggestedRating: c.suggestedRating || 'good',
      submittedDraft: proofDraft.trim() || undefined
    });
    onAiEvaluationComplete?.({
      feedback: c.feedbackMarkdown,
      suggestedRating: c.suggestedRating || 'good',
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
              className="px-2.5 py-1 rounded-lg bg-axiom text-slate-950 text-[11px] font-bold transition hover:opacity-90"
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
        <div ref={containerRef} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setEraserOn(false);
                    setPenColor(c.hex);
                  }}
                  title={c.label}
                  aria-label={c.label}
                  aria-pressed={!eraserOn && penColor === c.hex}
                  className={`w-7 h-7 sm:w-6 sm:h-6 rounded-full border-2 transition ${
                    !eraserOn && penColor === c.hex
                      ? 'border-brand scale-110 shadow-sm'
                      : 'border-line-strong opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    backgroundColor: c.id === 'chalk' ? 'var(--canvas-ink-default)' : c.hex
                  }}
                />
              ))}
              <button
                type="button"
                onClick={() => setPenSize((s) => (s === 2.6 ? 4.4 : 2.6))}
                aria-label={`Stroke width ${penSize === 2.6 ? '1x' : '2x'}`}
                className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-300 hover:text-white"
              >
                {penSize === 2.6 ? '1×' : '2×'}
              </button>
              <button
                type="button"
                onClick={() => setEraserOn((e) => !e)}
                aria-label="Eraser"
                aria-pressed={eraserOn}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition ${
                  eraserOn
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <Eraser className="w-3 h-3" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStylusOnly((s) => !s)}
                aria-pressed={stylusOnly}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition inline-flex items-center gap-1 ${
                  stylusOnly
                    ? 'bg-success/15 text-success border-success/40'
                    : 'bg-surface text-ink-muted border-line-subtle hover:text-ink'
                }`}
              >
                <PenTool className="w-3 h-3" />
                <span>{t.proofStylusOnly}</span>
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-300 border border-slate-800 text-[11px]"
                title={t.proofUndo}
                aria-label={t.proofUndo}
              >
                <Undo2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes([])}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-rose-950/60 disabled:opacity-40 text-slate-300 hover:text-rose-300 border border-slate-800 text-[11px]"
                title={t.proofClear}
                aria-label={t.proofClear}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {canvasVisible ? (
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              className={`w-full rounded-xl border border-slate-800 cursor-crosshair block ${
                compact ? 'h-[200px]' : 'h-[260px]'
              }`}
              style={{
                touchAction: stylusOnly ? 'pan-y' : 'none',
                backgroundColor: 'var(--canvas-bg)',
                backgroundImage:
                  'linear-gradient(to right, var(--canvas-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--canvas-grid) 1px, transparent 1px)',
                backgroundSize: '28px 28px'
              }}
            />
          ) : (
            <div
              className={`w-full rounded-xl border border-slate-800 bg-[var(--canvas-bg)] ${
                compact ? 'h-[200px]' : 'h-[260px]'
              }`}
              aria-hidden="true"
            />
          )}
        </div>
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
            onClick={handleApplyStagedCritique}
            className="px-2.5 py-1 rounded-lg bg-axiom text-slate-950 text-[11px] font-bold transition hover:opacity-90"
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
              onClick={() => void handleCheckProof()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold transition active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{proofChecking ? t.aiThinking : t.aiCheckProofToggle}</span>
            </button>
          )}
          {!hideReferenceCopy && (
          <button
            type="button"
            onClick={() => {
              void (async () => {
                const prefs = loadSubscriptionPrefs();
                const hasImg = Boolean(uploadedImage || strokes.length > 0);
                const prompt = buildSubscriptionPrompt({
                  ctx: enrichContextForExercise(aiContext, exercise),
                  socraticMode: false,
                  userTask:
                    'Evaluate my proof attempt for this exercise, pinpoint any logical gaps or missing hypotheses, and conclude with the trivial-rubric JSON block.',
                  compactGemMode: prefs.gemCompactMode,
                  includeRubricContract: true,
                  studentDraft: proofDraft,
                  hasProofImage: hasImg
                });
                const ok = await copyTextToClipboard(prompt);
                const label = SUBSCRIPTION_TARGET_LABELS[prefs.target];
                let popupBlocked = false;
                let fallbackUrl: string | undefined;
                if (prefs.target !== 'copy_only') {
                  fallbackUrl = SUBSCRIPTION_TARGET_URLS[prefs.target];
                  const win = window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
                  popupBlocked = !win;
                }
                const text = !ok
                  ? t.subCopyFailedToast || 'Clipboard unavailable.'
                  : prefs.target === 'copy_only'
                  ? hasImg
                    ? t.subCopiedWithImgToast || 'Prompt copied! Also attach your proof via Copy / Save PNG.'
                    : t.subCopiedPromptToast || 'Prompt copied to clipboard!'
                  : hasImg
                  ? (
                      t.subCopiedAndOpenedWithImgToast ||
                      'Copied! Paste into {target} and also attach your proof PNG.'
                    ).replace('{target}', label)
                  : (t.subCopiedAndOpenedToast || 'Copied! Paste into {target}.').replace(
                      '{target}',
                      label
                    );
                showSubNotice({
                  text,
                  fallbackUrl: popupBlocked ? fallbackUrl : undefined,
                  fallbackLabel: popupBlocked ? label : undefined
                });
              })();
            }}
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
          {(uploadedImage || strokes.length > 0) && (
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  const dataUrl = uploadedImage || exportCanvasPng();
                  if (!dataUrl) return;
                  const mode = await copyOrDownloadPng(dataUrl, `trivial-proof-${exercise.id}.png`);
                  showSubNotice({
                    text:
                      mode === 'copied'
                        ? t.subPngCopiedToast || 'Proof PNG copied to clipboard!'
                        : mode === 'downloaded'
                        ? t.subPngDownloadedToast || 'Proof PNG downloaded!'
                        : t.subPngExportFailed || 'Could not export proof PNG.'
                  });
                })();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-secondary hover:text-ink text-xs font-medium transition"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{t.subCopyPngBtn || 'Copy / Save PNG'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPasteBox((s) => !s)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
              showPasteBox
                ? 'bg-elevated border-line-strong text-ink'
                : 'bg-subtle hover:bg-elevated border-line-subtle text-ink-secondary hover:text-ink'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-axiom" />
            <span>{t.subPasteCritiqueTitle || 'Paste AI Critique'}</span>
          </button>
          {proofChecking && (
            <button
              type="button"
              onClick={handleCancelCheckProof}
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

      {showPasteBox && (
        <div className="rounded-xl bg-subtle/80 border border-line-subtle p-3 space-y-2 animate-pop">
          <textarea
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
            rows={4}
            placeholder={
              t.subPasteCritiquePlaceholder ||
              'Paste Gemini\'s entire reply (prose + ```trivial-rubric JSON block) or just the JSON...'
            }
            className="w-full px-3 py-2 rounded-lg bg-surface border border-line-subtle focus:border-line-strong focus:outline-none text-xs text-ink placeholder:text-ink-muted resize-y font-mono"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPasteInput('');
                setShowPasteBox(false);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] text-ink-muted hover:text-ink transition"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={!pasteInput.trim()}
              onClick={() => {
                const parsed = parseAiRubricCritique(pasteInput, exercise.rubric);
                const rating = parsed.suggestedRating || 'good';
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
              className="px-3 py-1.5 rounded-lg bg-axiom hover:opacity-90 disabled:opacity-40 text-slate-950 text-xs font-bold transition"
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
    </div>
  );
}
