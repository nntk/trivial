import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings, Sparkles } from 'lucide-react';
import type {
  AiProvider,
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload,
  CourseProgressState,
  SubscriptionTarget
} from '../types';
import { getCardText, getLocalizedText } from '../utils/helpers';
import {
  SUBSCRIPTION_PREFS_EVENT,
  copyTextToClipboard,
  getTutorThreadKey,
  isAiConfigured,
  loadSubscriptionPrefs,
  sendAiChat,
  switchAiProvider,
  validateCustomBaseUrl
} from '../utils/aiTutor';
import { downscaleImageFile } from '../utils/imageUtils';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { AiTutorSettingsPanel, type AiTestStatus } from './ai/AiTutorSettingsPanel';
import { AiTutorComposer } from './ai/AiTutorComposer';
import { SubscriptionHandoffPanel } from './ai/SubscriptionHandoffPanel';
import { AiDrawerHeader } from './ai/AiDrawerHeader';
import { AiChatMessageList } from './ai/AiChatMessageList';
import { useAiChatThread } from './ai/useAiChatThread';
import type { CompanionConnectionStatus } from '../hooks/useCompanionSync';
import type { UiTextMap } from '../i18n';

export interface AiTutorDrawerProps {
  isOpen: boolean;
  config: AiTutorConfig;
  context: AiTutorContext;
  progress: CourseProgressState;
  companionStatus: CompanionConnectionStatus;
  pendingPrompt?: string | null;
  pendingHandoff?: AiTutorHandoffPayload | null;
  t: UiTextMap;
  onClose: () => void;
  onUpdateConfig: (next: AiTutorConfig) => void;
  onOpenSyncModal?: () => void;
  onConsumePendingPrompt: () => void;
  onConsumePendingHandoff?: () => void;
  onInspectCard?: (cardId: string) => void;
}

const SESSION_DIVIDER_MS = 6 * 60 * 60 * 1000;

export function AiTutorDrawer({
  isOpen,
  config,
  context,
  progress,
  companionStatus,
  pendingPrompt,
  pendingHandoff,
  t,
  onClose,
  onUpdateConfig,
  onOpenSyncModal,
  onConsumePendingPrompt,
  onConsumePendingHandoff,
  onInspectCard
}: AiTutorDrawerProps) {
  const configured = isAiConfigured(config);
  const ctxCourseId = context.course.courseId;
  const ctxExerciseId = context.activeExercise?.id;
  const ctxCardId = context.activeCard?.id;
  const ctxBossId = context.activeBoss?.id;
  const threadKey = useMemo(
    () =>
      getTutorThreadKey({
        course: { courseId: ctxCourseId } as AiTutorContext['course'],
        activeExercise: ctxExerciseId
          ? ({ id: ctxExerciseId } as AiTutorContext['activeExercise'])
          : null,
        activeCard: ctxCardId
          ? ({ id: ctxCardId } as AiTutorContext['activeCard'])
          : null,
        activeBoss: ctxBossId
          ? ({ id: ctxBossId } as AiTutorContext['activeBoss'])
          : null
      }),
    [ctxCourseId, ctxExerciseId, ctxCardId, ctxBossId]
  );

  const [drawerMode, setDrawerMode] = useState<'subscription' | 'chat' | 'settings'>(
    configured ? 'chat' : 'subscription'
  );
  const showSettings = drawerMode === 'settings';
  const setShowSettings = useCallback(
    (val: boolean | ((prev: boolean) => boolean)) => {
      setDrawerMode((prev) => {
        const nextBool = typeof val === 'function' ? val(prev === 'settings') : val;
        if (nextBool) return 'settings';
        return configured ? 'chat' : 'subscription';
      });
    },
    [configured]
  );
  const [showKey, setShowKey] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] = useState<AiTutorConfig>(config);
  const [testStatus, setTestStatus] = useState<AiTestStatus>({ kind: 'idle' });
  const [subscriptionPrefill, setSubscriptionPrefill] = useState<{ text: string; nonce: number } | null>(null);
  const [subTarget, setSubTarget] = useState<SubscriptionTarget>(() => loadSubscriptionPrefs().target);
  const [input, setInput] = useState<string>('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [showLatexBar, setShowLatexBar] = useState<boolean>(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );

  useEffect(() => {
    const syncPrefs = () => setSubTarget(loadSubscriptionPrefs().target);
    window.addEventListener(SUBSCRIPTION_PREFS_EVENT, syncPrefs);
    return () => window.removeEventListener(SUBSCRIPTION_PREFS_EVENT, syncPrefs);
  }, []);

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
  const testAbortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const prevConfigRef = useRef<AiTutorConfig>(config);

  useEffect(() => {
    const prev = prevConfigRef.current;
    prevConfigRef.current = config;
    const onlyLayoutOrPedagogyChanged =
      prev.provider === config.provider &&
      prev.apiKey === config.apiKey &&
      prev.model === config.model &&
      prev.customBaseUrl === config.customBaseUrl &&
      prev.sessionOnly === config.sessionOnly &&
      JSON.stringify(prev.apiKeys || {}) === JSON.stringify(config.apiKeys || {});
    if (onlyLayoutOrPedagogyChanged) {
      setDraftConfig((cur) => ({
        ...cur,
        socraticMode: config.socraticMode,
        docked: config.docked
      }));
    } else {
      setDraftConfig(config);
    }
  }, [config]);

  const chat = useAiChatThread({
    isOpen,
    threadKey,
    config,
    context,
    t,
    pendingPrompt,
    pendingHandoff,
    onConsumePendingPrompt,
    onConsumePendingHandoff,
    onOpenSettings: () => setShowSettings(true),
    onSetDrawerMode: setDrawerMode,
    onSetInput: setInput,
    onSetSubscriptionPrefill: setSubscriptionPrefill,
    attachedImage,
    onClearAttachedImage: () => setAttachedImage(null)
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat.messages, chat.isSending]);

  useEffect(() => {
    return () => {
      testAbortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const attachSeqRef = useRef(0);

  const handleAttachFile = (file: File) => {
    const seq = ++attachSeqRef.current;
    void downscaleImageFile(file)
      .then((dataUrl) => {
        if (attachSeqRef.current !== seq) return;
        setAttachedImage(dataUrl);
        chat.setErrorMsg(null);
      })
      .catch((err) => {
        if (attachSeqRef.current !== seq) return;
        chat.setErrorMsg(err instanceof Error ? err.message : String(err));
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
      const pos =
        snippet === '$$' ? start + 1 : snippet === '\\frac{}{}' ? start + 6 : start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleCopyMessage = async (id: string, content: string) => {
    const ok = await copyTextToClipboard(content);
    if (!ok) return;
    setCopiedMsgId(id);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedMsgId((cur) => (cur === id ? null : cur));
    }, 1600);
  };

  const effectiveDocked = Boolean(config.docked) && isDesktopViewport;
  useFocusTrap(dialogOverlayRef, isOpen && !effectiveDocked, { onEscape: onClose, lockScroll: true });

  if (!isOpen) return null;

  const activeContextLabel = context.activeExercise
    ? `📝 ${getLocalizedText(context.activeExercise.title, context.locale)}`
    : context.activeCard
    ? `★ ${getCardText(context.activeCard, context.locale).title}`
    : context.activeBoss
    ? `⚔ ${getLocalizedText(context.activeBoss.title, context.locale)}`
    : context.view === 'atelier' && context.activeAtelierTarget
    ? `◎ ${context.activeAtelierTarget.title}`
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

  const quickChips = context.activeExercise
    ? [t.aiQuickHint, t.aiQuickCheckStrategy, t.aiQuickMissingPrereq, t.aiQuickPitfall]
    : context.activeCard
    ? [t.aiQuickIntuition, t.aiQuickPitfall, t.aiQuickCardExample, t.aiQuickMissingPrereq]
    : context.activeBoss
    ? [t.aiQuickBossPhase, t.aiQuickHint, t.aiQuickMissingPrereq]
    : [t.aiQuizWeakSpotsPrompt, t.aiQuickIntuition, t.aiQuickPitfall];

  const isOldSession =
    chat.loadedThreadUpdatedAt !== null &&
    Date.now() - chat.loadedThreadUpdatedAt > SESSION_DIVIDER_MS;

  const lastMessage = chat.messages[chat.messages.length - 1];
  const showNudgeLadder =
    config.socraticMode &&
    !chat.isSending &&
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
      <AiDrawerHeader
        drawerMode={drawerMode}
        showSettings={showSettings}
        configured={configured}
        config={config}
        subTarget={subTarget}
        isDocked={isDocked}
        hasMessages={chat.messages.length > 0}
        activeContextLabel={activeContextLabel}
        flaggedPrereqs={flaggedPrereqs}
        t={t}
        onToggleSocratic={() => onUpdateConfig({ ...config, socraticMode: !config.socraticMode })}
        onToggleDocked={() => onUpdateConfig({ ...config, docked: !isDocked })}
        onToggleSettings={() => setShowSettings((s) => !s)}
        onSetMode={setDrawerMode}
        onClearChat={chat.handleClearCurrentThread}
        onClose={onClose}
        onInspectCard={onInspectCard}
        onReviewPrereq={(p) => {
          const promptText = `${t.aiReviewPrereqPrefix} "${p.title}" (${p.chapterRef}).`;
          if (drawerMode === 'subscription' || !configured) {
            setSubscriptionPrefill({ text: promptText, nonce: Date.now() });
            setDrawerMode('subscription');
          } else {
            void chat.handleSendText(promptText);
          }
        }}
      />

      {drawerMode === 'subscription' ? (
        <SubscriptionHandoffPanel
          context={context}
          progress={progress}
          socraticMode={config.socraticMode}
          companionStatus={companionStatus}
          prefillPrompt={subscriptionPrefill}
          onConsumePrefill={() => setSubscriptionPrefill(null)}
          t={t}
          onOpenSyncSettings={() => {
            if (onOpenSyncModal) onOpenSyncModal();
            else setDrawerMode('settings');
          }}
        />
      ) : drawerMode === 'settings' ? (
        <AiTutorSettingsPanel
          draftConfig={draftConfig}
          setDraftConfig={setDraftConfig}
          showKey={showKey}
          setShowKey={setShowKey}
          testStatus={testStatus}
          setTestStatus={setTestStatus}
          savedThreadCount={chat.savedThreadCount}
          t={t}
          onProviderChange={handleProviderChange}
          onTestConnection={handleTestConnection}
          onCancelTest={() => {
            testAbortRef.current?.abort();
            testAbortRef.current = null;
            setTestStatus({ kind: 'idle' });
          }}
          onSave={(next) => {
            onUpdateConfig(next);
            setDrawerMode('chat');
          }}
          onUpdateConfig={onUpdateConfig}
          onClearAllThreads={chat.handleClearAllThreads}
        />
      ) : !configured ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-subtle border border-line flex items-center justify-center text-axiom">
            <Settings className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 max-w-xs">
            <h3 className="text-sm font-semibold text-ink">
              {t.aiByokUnconfiguredTitle || 'No API key configured'}
            </h3>
            <p className="text-xs text-ink-muted leading-relaxed">
              {t.aiByokUnconfiguredBody ||
                'Add your own API key to chat directly in the app, or use Subscription Mode with Gemini, Claude, or ChatGPT without a key.'}
            </p>
          </div>
          <div className="flex flex-col w-full max-w-xs gap-2">
            <button
              type="button"
              onClick={() => setDrawerMode('settings')}
              className="w-full py-2 px-3 rounded-xl bg-brand text-ink-inverse text-xs font-semibold hover:opacity-95 transition inline-flex items-center justify-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t.aiOpenSettingsBtn || 'Open API Settings'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerMode('subscription')}
              className="w-full py-2 px-3 rounded-xl bg-subtle hover:bg-elevated border border-line-subtle text-ink text-xs font-medium transition inline-flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-axiom" />
              <span>{t.aiSwitchToSubBtn || 'Use Subscription Mode'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <AiChatMessageList
            scrollRef={scrollRef}
            messages={chat.messages}
            quickChips={quickChips}
            isOldSession={isOldSession}
            streamingMsgId={chat.streamingMsgId}
            copiedMsgId={copiedMsgId}
            showNudgeLadder={Boolean(showNudgeLadder)}
            errorMsg={chat.errorMsg}
            lastFailedAttempt={chat.lastFailedAttempt}
            t={t}
            onSendPrompt={(text, overrideImage, replaceUserMsgId) =>
              void chat.handleSendText(text, overrideImage, undefined, replaceUserMsgId)
            }
            onCopyMessage={(id, content) => void handleCopyMessage(id, content)}
          />
          <AiTutorComposer
            input={input}
            attachedImage={attachedImage}
            showLatexBar={showLatexBar}
            isSending={chat.isSending}
            fileInputRef={fileInputRef}
            textareaRef={textareaRef}
            t={t}
            onChangeInput={setInput}
            onClearImage={() => setAttachedImage(null)}
            onToggleLatexBar={() => setShowLatexBar((s) => !s)}
            onInsertLatex={insertLatexSnippet}
            onAttachFile={handleAttachFile}
            onPaste={handlePaste}
            onSend={() => void chat.handleSendText(input)}
            onStop={chat.handleStopStreaming}
          />
        </>
      )}
    </div>
  );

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
