import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Brain,
  Check,
  Compass,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  ImagePlus,
  Lightbulb,
  Link2,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Settings,
  Sigma,
  Sparkles,
  Square,
  Trash2,
  Unlock,
  X,
  Zap
} from 'lucide-react';
import type {
  AiChatMessage,
  AiProvider,
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload
} from '../types';
import { MathText } from '../utils/math';
import { getCardText, getLocalizedText } from '../utils/helpers';
import {
  PROVIDER_DEFAULTS,
  buildTutorSystemPrompt,
  clearAllAiKeys,
  clearAllTutorThreads,
  clearTutorThread,
  createChatMessage,
  getSavedTutorThreadCount,
  getTutorThreadKey,
  hasAnySavedAiKey,
  isAiConfigured,
  loadTutorThread,
  saveTutorThread,
  sendAiChat,
  streamAiChat,
  switchAiProvider,
  validateCustomBaseUrl
} from '../utils/aiTutor';
import { downscaleImageFile } from '../utils/imageUtils';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface AiTutorDrawerProps {
  isOpen: boolean;
  config: AiTutorConfig;
  context: AiTutorContext;
  pendingPrompt?: string | null;
  pendingHandoff?: AiTutorHandoffPayload | null;
  t: Record<string, string>;
  onClose: () => void;
  onUpdateConfig: (next: AiTutorConfig) => void;
  onConsumePendingPrompt: () => void;
  onConsumePendingHandoff?: () => void;
  onInspectCard?: (cardId: string) => void;
}

const LATEX_CHIPS = [
  { label: '∀', snippet: '\\forall ' },
  { label: '∃', snippet: '\\exists ' },
  { label: 'ε', snippet: '\\varepsilon' },
  { label: 'δ', snippet: '\\delta' },
  { label: '∈', snippet: '\\in ' },
  { label: '⇒', snippet: '\\implies ' },
  { label: '∑', snippet: '\\sum_{k=1}^{n} ' },
  { label: 'lim', snippet: '\\lim_{n \\to \\infty} ' },
  { label: 'a/b', snippet: '\\frac{}{}' },
  { label: '$…$', snippet: '$$' }
];

const SESSION_DIVIDER_MS = 6 * 60 * 60 * 1000; // 6 hours

export function AiTutorDrawer({
  isOpen,
  config,
  context,
  pendingPrompt,
  pendingHandoff,
  t,
  onClose,
  onUpdateConfig,
  onConsumePendingPrompt,
  onConsumePendingHandoff,
  onInspectCard
}: AiTutorDrawerProps) {
  const configured = isAiConfigured(config);
  const threadKey = useMemo(() => getTutorThreadKey(context), [
    context.course.courseId,
    context.activeExercise?.id,
    context.activeCard?.id,
    context.activeBoss?.id
  ]);

  const [showSettings, setShowSettings] = useState<boolean>(!configured);
  const [showKey, setShowKey] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] = useState<AiTutorConfig>(config);
  const [testStatus, setTestStatus] = useState<{ kind: 'idle' | 'testing' | 'ok' | 'err'; msg?: string }>({
    kind: 'idle'
  });

  const [threadState, setThreadState] = useState<{
    key: string;
    messages: AiChatMessage[];
    dirty: boolean;
  }>(() => {
    const existing = loadTutorThread(threadKey);
    return { key: threadKey, messages: existing ? existing.messages : [], dirty: false };
  });
  const messages = threadState.messages;
  const [loadedThreadUpdatedAt, setLoadedThreadUpdatedAt] = useState<number | null>(() => {
    const existing = loadTutorThread(threadKey);
    return existing ? existing.updatedAt : null;
  });
  const [savedThreadCount, setSavedThreadCount] = useState<number>(() => getSavedTutorThreadCount());

  const [input, setInput] = useState<string>('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [showLatexBar, setShowLatexBar] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedAttempt, setLastFailedAttempt] = useState<{
    text: string;
    imageDataUrl?: string;
    failedUserMsgId: string;
  } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopViewport(e.matches);
    setIsDesktopViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dialogOverlayRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const testAbortRef = useRef<AbortController | null>(null);
  const isSendingRef = useRef<boolean>(false);
  const copyTimerRef = useRef<number | null>(null);
  const activeThreadKeyRef = useRef<string>(threadKey);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  useEffect(() => {
    if (isOpen && !configured) {
      setShowSettings(true);
    }
  }, [isOpen, configured]);

  // Load scoped thread whenever threadKey changes (never mutating localStorage on view)
  useEffect(() => {
    if (activeThreadKeyRef.current === threadKey) return;
    activeThreadKeyRef.current = threadKey;
    // Abort any in-flight stream from previous context
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      isSendingRef.current = false;
      setIsSending(false);
      setStreamingMsgId(null);
    }
    const existing = loadTutorThread(threadKey);
    setThreadState({
      key: threadKey,
      messages: existing ? existing.messages : [],
      dirty: false
    });
    setLoadedThreadUpdatedAt(existing ? existing.updatedAt : null);
    setErrorMsg(null);
    setLastFailedAttempt(null);
  }, [threadKey]);

  // Persist thread ONLY when dirty for the active threadKey and not mid-stream
  useEffect(() => {
    if (!threadState.dirty || threadState.key !== threadKey || isSending) return;
    saveTutorThread(threadKey, context.course.courseId, threadState.messages);
    setSavedThreadCount(getSavedTutorThreadCount());
    setThreadState((prev) => (prev.key === threadKey && prev.dirty ? { ...prev, dirty: false } : prev));
  }, [threadState, isSending, threadKey, context.course.courseId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  // Cleanup abort controllers and timers on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      testAbortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleStopStreaming = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    isSendingRef.current = false;
    setIsSending(false);
    setStreamingMsgId(null);
  };

  const handleSendText = async (
    rawText: string,
    overrideImage?: string | null,
    baseHistory?: AiChatMessage[],
    replaceUserMsgId?: string
  ) => {
    const trimmed = rawText.trim();
    const imgToSend = overrideImage !== undefined ? overrideImage : attachedImage;
    if ((!trimmed && !imgToSend) || isSendingRef.current) return;
    if (!isAiConfigured(config)) {
      setShowSettings(true);
      return;
    }

    const effectiveText = trimmed || t.aiImageOnlyPrompt || 'Please review my attached work.';
    setErrorMsg(null);
    setLastFailedAttempt(null);

    const requestThreadKey = threadKey;
    const userMsg = createChatMessage('user', effectiveText, imgToSend || undefined);
    const assistantPlaceholder = createChatMessage('assistant', '');
    const rawBase = baseHistory ?? messages;
    const sourceHistory = replaceUserMsgId
      ? rawBase.filter((m) => m.id !== replaceUserMsgId)
      : rawBase;
    const historyForApi = [...sourceHistory, userMsg];

    setThreadState({
      key: requestThreadKey,
      messages: [...historyForApi, assistantPlaceholder],
      dirty: true
    });
    setLoadedThreadUpdatedAt(null);
    setInput('');
    setAttachedImage(null);
    isSendingRef.current = true;
    setIsSending(true);
    setStreamingMsgId(assistantPlaceholder.id);

    const controller = new AbortController();
    abortRef.current = controller;

    // Limit base64 images sent over the wire to at most the 2 most recent image turns
    const recentSlice = historyForApi.slice(-12);
    const imageIndices: number[] = [];
    recentSlice.forEach((m, idx) => {
      if (m.imageDataUrl) imageIndices.push(idx);
    });
    const keptImageIndices = new Set(imageIndices.slice(-2));
    const apiMessages = recentSlice.map((m, idx) => ({
      role: m.role,
      content: m.content,
      imageDataUrl: keptImageIndices.has(idx) ? m.imageDataUrl : undefined
    }));

    let streamRafId: number | null = null;
    let pendingAccumulated = '';
    const flushStreamDelta = () => {
      streamRafId = null;
      if (controller.signal.aborted) return;
      const snapshot = pendingAccumulated;
      setThreadState((prev) =>
        prev.key === requestThreadKey
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantPlaceholder.id ? { ...m, content: snapshot } : m
              ),
              dirty: true
            }
          : prev
      );
    };

    try {
      const sysPrompt = buildTutorSystemPrompt(context, config.socraticMode);
      const reply = await streamAiChat(config, sysPrompt, apiMessages, {
        signal: controller.signal,
        onDelta: (_chunk, accumulated) => {
          if (controller.signal.aborted) return;
          pendingAccumulated = accumulated;
          if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            if (streamRafId === null) {
              streamRafId = window.requestAnimationFrame(flushStreamDelta);
            }
          } else {
            flushStreamDelta();
          }
        }
      });
      if (streamRafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(streamRafId);
        streamRafId = null;
      }
      if (controller.signal.aborted) return;
      setThreadState((prev) =>
        prev.key === requestThreadKey
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantPlaceholder.id ? { ...m, content: reply } : m
              ),
              dirty: true
            }
          : prev
      );
    } catch (err) {
      if (streamRafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(streamRafId);
        streamRafId = null;
      }
      if (controller.signal.aborted) {
        // Keep partial content if any was streamed; remove empty placeholder otherwise
        setThreadState((prev) =>
          prev.key === requestThreadKey
            ? {
                ...prev,
                messages: prev.messages.filter(
                  (m) => !(m.id === assistantPlaceholder.id && !m.content.trim())
                ),
                dirty: true
              }
            : prev
        );
      } else {
        setThreadState((prev) =>
          prev.key === requestThreadKey
            ? {
                ...prev,
                messages: prev.messages.filter((m) => m.id !== assistantPlaceholder.id),
                dirty: true
              }
            : prev
        );
        setErrorMsg(err instanceof Error ? err.message : String(err));
        setLastFailedAttempt({
          text: effectiveText,
          imageDataUrl: imgToSend || undefined,
          failedUserMsgId: userMsg.id
        });
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        isSendingRef.current = false;
        setIsSending(false);
        setStreamingMsgId(null);
      }
    }
  };

  // Consume pending simple prompt (load thread explicitly to avoid stale closure on threadKey switch)
  useEffect(() => {
    if (isOpen && pendingPrompt) {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
        isSendingRef.current = false;
        setIsSending(false);
        setStreamingMsgId(null);
      }
      onConsumePendingPrompt();
      const existing = loadTutorThread(threadKey)?.messages || [];
      activeThreadKeyRef.current = threadKey;
      setThreadState({ key: threadKey, messages: existing, dirty: false });
      if (isAiConfigured(config)) {
        setShowSettings(false);
        void handleSendText(pendingPrompt, null, existing);
      } else {
        setInput(pendingPrompt);
        setShowSettings(true);
      }
    }
  }, [isOpen, pendingPrompt, threadKey]);

  // Consume pending handoff (e.g., from ProofWorkspace or GuidedProofBuilder)
  useEffect(() => {
    if (!isOpen || !pendingHandoff) return;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      isSendingRef.current = false;
      setIsSending(false);
      setStreamingMsgId(null);
    }
    onConsumePendingHandoff?.();
    const seeded: AiChatMessage[] = (pendingHandoff.seedMessages || []).map((sm) =>
      createChatMessage(sm.role, sm.content, sm.imageDataUrl)
    );
    const existing = loadTutorThread(threadKey)?.messages || [];
    const merged = seeded.length > 0 ? [...existing, ...seeded] : existing;
    activeThreadKeyRef.current = threadKey;
    setThreadState({ key: threadKey, messages: merged, dirty: seeded.length > 0 });
    setLoadedThreadUpdatedAt(null);
    if (isAiConfigured(config)) {
      setShowSettings(false);
      if (pendingHandoff.prompt) {
        void handleSendText(pendingHandoff.prompt, null, merged);
      }
    } else {
      if (pendingHandoff.prompt) setInput(pendingHandoff.prompt);
      setShowSettings(true);
    }
  }, [isOpen, pendingHandoff, threadKey]);

  const handleAttachFile = (file: File) => {
    void downscaleImageFile(file)
      .then((dataUrl) => {
        setAttachedImage(dataUrl);
        setErrorMsg(null);
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      });
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleAttachFile(file);
          return;
        }
      }
    }
  };

  const insertLatexSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setInput((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const next = input.slice(0, start) + snippet + input.slice(end);
    setInput(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = snippet === '$$' ? start + 1 : snippet === '\\frac{}{}' ? start + 6 : start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleCopyMessage = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedMsgId((cur) => (cur === id ? null : cur));
      }, 1600);
    } catch (_e) {}
  };

  const effectiveDocked = Boolean(config.docked) && isDesktopViewport;
  useFocusTrap(dialogOverlayRef, isOpen && !effectiveDocked);

  // Close overlay drawer with Escape key (including mobile overlay when docked=true)
  useEffect(() => {
    if (!isOpen || effectiveDocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, effectiveDocked, onClose]);

  if (!isOpen) return null;

  const activeContextLabel = context.activeExercise
    ? `📝 ${getLocalizedText(context.activeExercise.title, context.locale)}`
    : context.activeCard
    ? `★ ${getCardText(context.activeCard, context.locale).title}`
    : context.activeBoss
    ? `⚔ ${getLocalizedText(context.activeBoss.title, context.locale)}`
    : `📚 ${getLocalizedText(context.course.shortLabel, context.locale)}`;

  const flaggedPrereqs = (context.prerequisites || []).filter(
    (p) => p.status === 'locked' || p.status === 'weak'
  );

  const handleProviderChange = (provider: AiProvider) => {
    testAbortRef.current?.abort();
    testAbortRef.current = null;
    setDraftConfig((prev) => switchAiProvider(prev, provider));
    setTestStatus({ kind: 'idle' });
  };

  const handleTestConnection = async () => {
    if (draftConfig.provider === 'custom') {
      const urlErr = validateCustomBaseUrl(draftConfig.customBaseUrl || '');
      if (urlErr) {
        setTestStatus({ kind: 'err', msg: urlErr });
        return;
      }
    }
    testAbortRef.current?.abort();
    const controller = new AbortController();
    testAbortRef.current = controller;
    const testedConfig = draftConfig;
    setTestStatus({ kind: 'testing' });
    try {
      const reply = await sendAiChat(
        testedConfig,
        'You are a test responder. Reply with "OK" and one short math symbol.',
        [{ role: 'user', content: 'Say OK.' }],
        controller.signal
      );
      if (controller.signal.aborted || testAbortRef.current !== controller) return;
      onUpdateConfig(testedConfig);
      setTestStatus({ kind: 'ok', msg: `${t.aiTestOk}: ${reply.slice(0, 40)}` });
    } catch (err) {
      if (controller.signal.aborted || testAbortRef.current !== controller) return;
      setTestStatus({
        kind: 'err',
        msg: err instanceof Error ? err.message : String(err)
      });
    } finally {
      if (testAbortRef.current === controller) {
        testAbortRef.current = null;
      }
    }
  };

  // Context-adaptive quick prompts
  const quickChips = context.activeExercise
    ? [t.aiQuickHint, t.aiQuickCheckStrategy, t.aiQuickMissingPrereq, t.aiQuickPitfall]
    : context.activeCard
    ? [t.aiQuickIntuition, t.aiQuickPitfall, t.aiQuickCardExample, t.aiQuickMissingPrereq]
    : context.activeBoss
    ? [t.aiQuickBossPhase, t.aiQuickHint, t.aiQuickMissingPrereq]
    : [t.aiQuizWeakSpotsPrompt, t.aiQuickIntuition, t.aiQuickPitfall];

  const isOldSession =
    loadedThreadUpdatedAt !== null && Date.now() - loadedThreadUpdatedAt > SESSION_DIVIDER_MS;

  const lastMessage = messages[messages.length - 1];
  const showNudgeLadder =
    config.socraticMode &&
    !isSending &&
    lastMessage &&
    lastMessage.role === 'assistant' &&
    lastMessage.content.trim().length > 0;

  const isDocked = Boolean(config.docked);

  const drawerContent = (
    <div
      className={`w-full h-full bg-surface border-l border-line shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)] ${
        isDocked ? 'lg:w-[420px]' : 'max-w-md'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Bar */}
      <div className="shrink-0 px-4 py-3 border-b border-line-subtle bg-surface space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-subtle border border-line text-axiom flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink truncate">{t.aiTutorTitle}</h2>
              <div className="text-[11px] text-ink-muted truncate">
                {PROVIDER_DEFAULTS[config.provider].label} · {config.model}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onUpdateConfig({ ...config, socraticMode: !config.socraticMode })}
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
              onClick={() => onUpdateConfig({ ...config, docked: !isDocked })}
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
              onClick={() => setShowSettings((s) => !s)}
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
            {messages.length > 0 && !showSettings && (
              <button
                type="button"
                onClick={() => {
                  handleStopStreaming();
                  setThreadState({ key: threadKey, messages: [], dirty: false });
                  setErrorMsg(null);
                  setLastFailedAttempt(null);
                  clearTutorThread(threadKey);
                  setSavedThreadCount(getSavedTutorThreadCount());
                }}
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
              aria-label="Close AI Tutor"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Active Context Pill */}
        <div className="text-[11px] px-2.5 py-1 rounded-lg bg-subtle border border-line-subtle text-ink-secondary truncate">
          <span className="text-ink-muted mr-1">{t.aiContextLabel}:</span>
          <span className="text-ink font-medium">{activeContextLabel}</span>
        </div>

        {/* Flagged Prerequisite Concepts Bar (Locked / Weak from DAG) */}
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
                  } else {
                    void handleSendText(
                      `${t.aiReviewPrereqPrefix} "${p.title}" (${p.chapterRef}).`
                    );
                  }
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

      {/* Settings Panel */}
      {showSettings ? (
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
                  onClick={() => handleProviderChange(prov)}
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
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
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
                onUpdateConfig(draftConfig);
                setShowSettings(false);
              }}
              className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
            >
              {t.aiSaveBtn}
            </button>
            {testStatus.kind === 'testing' ? (
              <button
                type="button"
                onClick={() => {
                  testAbortRef.current?.abort();
                  testAbortRef.current = null;
                  setTestStatus({ kind: 'idle' });
                }}
                className="px-3 py-2 rounded-xl bg-danger/10 hover:bg-danger/15 border border-danger/30 text-danger text-xs font-medium transition"
              >
                {t.cancel}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleTestConnection}
                className="px-3 py-2 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-ink text-xs font-medium transition"
              >
                {t.aiTestBtn}
              </button>
            )}
            {draftConfig.apiKey && (
              <button
                type="button"
                onClick={() => {
                  const cleared = { ...draftConfig, apiKey: '' };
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
                ([prov, val]) => prov !== draftConfig.provider && typeof val === 'string' && val.trim().length > 0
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
              onClick={() => {
                clearAllTutorThreads();
                setThreadState({ key: threadKey, messages: [], dirty: false });
                setSavedThreadCount(0);
              }}
              className="px-2.5 py-1 rounded-lg bg-subtle hover:bg-danger/10 disabled:opacity-40 border border-line-subtle hover:border-danger/35 text-[11px] text-ink-secondary hover:text-danger transition"
            >
              {t.aiClearAllChatsBtn}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Chat Messages */}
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
                        onClick={() => void handleSendText(chip)}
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
                        alt="Attached work"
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
                          onClick={() => void handleCopyMessage(m.id, m.content)}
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

            {/* Socratic Nudge Ladder */}
            {showNudgeLadder && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSendText(t.aiNudgeHintPrompt)}
                  className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition"
                >
                  <Lightbulb className="w-3 h-3 text-brand" />
                  <span>{t.aiNudgeHintLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendText(t.aiNudgeTheoremPrompt)}
                  className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition"
                >
                  <Compass className="w-3 h-3 text-axiom" />
                  <span>{t.aiNudgeTheoremLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendText(t.aiNudgePrereqPrompt)}
                  className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-surface hover:bg-elevated border border-line-subtle hover:border-line text-ink-secondary hover:text-ink transition"
                >
                  <Link2 className="w-3 h-3 text-auxiliary" />
                  <span>{t.aiNudgePrereqLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendText(t.aiNudgeStepPrompt)}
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
                      void handleSendText(
                        lastFailedAttempt.text,
                        lastFailedAttempt.imageDataUrl || null,
                        undefined,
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

          {/* Composer */}
          <div
            onPaste={handlePaste}
            className="shrink-0 p-3 border-t border-line-subtle bg-surface space-y-2"
          >
            {attachedImage && (
              <div className="relative inline-block">
                <img
                  src={attachedImage}
                  alt="Preview"
                  className="max-h-20 rounded-lg border border-line bg-canvas"
                />
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  aria-label={t.close}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-surface border border-line text-ink-secondary hover:text-danger flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {showLatexBar && (
              <div className="flex flex-wrap gap-1">
                {LATEX_CHIPS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => insertLatexSnippet(c.snippet)}
                    className="px-2 py-0.5 rounded-md bg-subtle hover:bg-elevated border border-line-subtle text-[11px] font-mono text-ink transition"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-1.5 items-end">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleAttachFile(f);
                  e.target.value = '';
                }}
              />
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-7 h-7 rounded-lg bg-subtle hover:bg-elevated border border-line-subtle text-ink-muted hover:text-ink flex items-center justify-center transition"
                  title={t.aiAttachImageBtn}
                  aria-label={t.aiAttachImageBtn}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowLatexBar((s) => !s)}
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center transition ${
                    showLatexBar
                      ? 'bg-elevated border-line-strong text-ink'
                      : 'bg-subtle hover:bg-elevated border-line-subtle text-ink-muted hover:text-ink'
                  }`}
                  title="LaTeX"
                  aria-label="LaTeX"
                >
                  <Sigma className="w-3.5 h-3.5" />
                </button>
              </div>

              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendText(input);
                  }
                }}
                placeholder={t.aiInputPlaceholder}
                aria-label={t.aiInputPlaceholder}
                className="flex-1 resize-none rounded-xl bg-subtle border border-line-subtle px-3 py-2 text-base sm:text-sm text-ink placeholder-slate-400 focus:outline-none focus:border-line-strong"
              />

              {isSending ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition flex items-center justify-center shrink-0"
                  title={t.aiStopBtn}
                  aria-label={t.aiStopBtn}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!input.trim() && !attachedImage}
                  onClick={() => void handleSendText(input)}
                  aria-label="Send"
                  className="w-9 h-9 rounded-xl bg-brand text-ink-inverse hover:opacity-95 disabled:bg-subtle disabled:text-ink-muted disabled:border disabled:border-line-subtle transition flex items-center justify-center shrink-0"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );

  // Mount exactly ONE instance of drawerContent so refs & streaming KaTeX renders never duplicate
  if (effectiveDocked) {
    return (
      <aside
        aria-label={t.aiTutorTitle}
        className="flex fixed top-0 right-0 bottom-0 z-40 w-[420px]"
      >
        {drawerContent}
      </aside>
    );
  }

  return (
    <div
      ref={dialogOverlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={t.aiTutorTitle}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      {drawerContent}
    </div>
  );
}
