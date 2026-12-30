import { useEffect, useRef, useState } from 'react';
import type {
  AiChatMessage,
  AiTutorConfig,
  AiTutorContext,
  AiTutorHandoffPayload
} from '../../types';
import {
  buildTutorSystemPrompt,
  clearAllTutorThreads,
  clearTutorThread,
  createChatMessage,
  formatHandoffSeedAsPrompt,
  getSavedTutorThreadCount,
  isAiConfigured,
  loadTutorThread,
  saveTutorThread,
  streamAiChat
} from '../../utils/aiTutor';
import type { UiTextMap } from '../../i18n';

export interface FailedAttempt {
  text: string;
  imageDataUrl?: string;
  failedUserMsgId: string;
}

export function useAiChatThread(options: {
  isOpen: boolean;
  threadKey: string;
  config: AiTutorConfig;
  context: AiTutorContext;
  t: UiTextMap;
  pendingPrompt?: string | null;
  pendingHandoff?: AiTutorHandoffPayload | null;
  onConsumePendingPrompt: () => void;
  onConsumePendingHandoff?: () => void;
  onOpenSettings: () => void;
  onSetDrawerMode: (mode: 'subscription' | 'chat' | 'settings') => void;
  onSetInput: (val: string) => void;
  onSetSubscriptionPrefill: (val: { text: string; nonce: number } | null) => void;
  attachedImage: string | null;
  onClearAttachedImage: () => void;
}) {
  const {
    isOpen,
    threadKey,
    config,
    context,
    t,
    pendingPrompt,
    pendingHandoff,
    onConsumePendingPrompt,
    onConsumePendingHandoff,
    onOpenSettings,
    onSetDrawerMode,
    onSetInput,
    onSetSubscriptionPrefill,
    attachedImage,
    onClearAttachedImage
  } = options;

  const [threadState, setThreadState] = useState<{
    key: string;
    messages: AiChatMessage[];
    dirty: boolean;
  }>(() => {
    const existing = loadTutorThread(threadKey);
    return { key: threadKey, messages: existing ? existing.messages : [], dirty: false };
  });
  const [loadedThreadUpdatedAt, setLoadedThreadUpdatedAt] = useState<number | null>(() => {
    const existing = loadTutorThread(threadKey);
    return existing ? existing.updatedAt : null;
  });
  const [savedThreadCount, setSavedThreadCount] = useState<number>(() => getSavedTutorThreadCount());
  const [isSending, setIsSending] = useState<boolean>(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedAttempt, setLastFailedAttempt] = useState<FailedAttempt | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const isSendingRef = useRef<boolean>(false);
  const activeThreadKeyRef = useRef<string>(threadKey);
  const threadStateRef = useRef(threadState);
  threadStateRef.current = threadState;
  const courseIdRef = useRef(context.course.courseId);
  courseIdRef.current = context.course.courseId;
  const activeStreamRef = useRef<{
    key: string;
    placeholderId: string;
    getPending: () => string;
  } | null>(null);

  const flushAndSaveActiveThread = () => {
    const cur = threadStateRef.current;
    const stream = activeStreamRef.current;
    let msgs = cur.messages;
    if (stream && stream.key === cur.key) {
      const pending = stream.getPending();
      msgs = msgs
        .map((m) => (m.id === stream.placeholderId && pending ? { ...m, content: pending } : m))
        .filter((m) => !(m.id === stream.placeholderId && !m.content.trim()));
      activeStreamRef.current = null;
    }
    if ((cur.dirty || stream) && msgs.length > 0) {
      saveTutorThread(cur.key, courseIdRef.current, msgs);
    }
    return msgs;
  };

  useEffect(() => {
    if (activeThreadKeyRef.current === threadKey) return;
    if (abortRef.current) {
      flushAndSaveActiveThread();
      abortRef.current.abort();
      abortRef.current = null;
      isSendingRef.current = false;
      setIsSending(false);
      setStreamingMsgId(null);
    }
    activeThreadKeyRef.current = threadKey;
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

  useEffect(() => {
    if (!threadState.dirty || threadState.key !== threadKey || isSending) return;
    saveTutorThread(threadKey, context.course.courseId, threadState.messages);
    setSavedThreadCount(getSavedTutorThreadCount());
    setThreadState((prev) =>
      prev.key === threadKey && prev.dirty ? { ...prev, dirty: false } : prev
    );
  }, [threadState, isSending, threadKey, context.course.courseId]);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        flushAndSaveActiveThread();
        abortRef.current.abort();
      }
    };
  }, []);

  const handleStopStreaming = () => {
    const stream = activeStreamRef.current;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (stream) {
      const pending = stream.getPending();
      activeStreamRef.current = null;
      setThreadState((prev) => {
        if (prev.key !== stream.key) return prev;
        const cleaned = prev.messages
          .map((m) => (m.id === stream.placeholderId && pending ? { ...m, content: pending } : m))
          .filter((m) => !(m.id === stream.placeholderId && !m.content.trim()));
        return { ...prev, messages: cleaned, dirty: cleaned.length > 0 };
      });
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
      onOpenSettings();
      return;
    }

    const effectiveText = trimmed || t.aiImageOnlyPrompt || 'Please review my attached work.';
    setErrorMsg(null);
    setLastFailedAttempt(null);

    const requestThreadKey = threadKey;
    const userMsg = createChatMessage('user', effectiveText, imgToSend || undefined);
    const assistantPlaceholder = createChatMessage('assistant', '');
    const rawBase = baseHistory ?? threadState.messages;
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
    onSetInput('');
    onClearAttachedImage();
    isSendingRef.current = true;
    setIsSending(true);
    setStreamingMsgId(assistantPlaceholder.id);

    const controller = new AbortController();
    abortRef.current = controller;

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
    activeStreamRef.current = {
      key: requestThreadKey,
      placeholderId: assistantPlaceholder.id,
      getPending: () => pendingAccumulated
    };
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
      if (activeStreamRef.current?.placeholderId === assistantPlaceholder.id) {
        activeStreamRef.current = null;
      }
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

  const configRef = useRef(config);
  configRef.current = config;
  const handleSendTextRef = useRef(handleSendText);
  handleSendTextRef.current = handleSendText;
  const onConsumePendingPromptRef = useRef(onConsumePendingPrompt);
  onConsumePendingPromptRef.current = onConsumePendingPrompt;
  const onConsumePendingHandoffRef = useRef(onConsumePendingHandoff);
  onConsumePendingHandoffRef.current = onConsumePendingHandoff;
  const onSetDrawerModeRef = useRef(onSetDrawerMode);
  onSetDrawerModeRef.current = onSetDrawerMode;
  const onSetInputRef = useRef(onSetInput);
  onSetInputRef.current = onSetInput;
  const onSetSubscriptionPrefillRef = useRef(onSetSubscriptionPrefill);
  onSetSubscriptionPrefillRef.current = onSetSubscriptionPrefill;

  useEffect(() => {
    if (isOpen && pendingPrompt) {
      if (abortRef.current) {
        flushAndSaveActiveThread();
        abortRef.current.abort();
        abortRef.current = null;
        isSendingRef.current = false;
        setIsSending(false);
        setStreamingMsgId(null);
      }
      onConsumePendingPromptRef.current();
      const existing = loadTutorThread(threadKey)?.messages || [];
      activeThreadKeyRef.current = threadKey;
      setThreadState({ key: threadKey, messages: existing, dirty: false });
      if (isAiConfigured(configRef.current)) {
        onSetDrawerModeRef.current('chat');
        void handleSendTextRef.current(pendingPrompt, null, existing);
      } else {
        onSetInputRef.current(pendingPrompt);
        onSetSubscriptionPrefillRef.current({ text: pendingPrompt, nonce: Date.now() });
        onSetDrawerModeRef.current('subscription');
      }
    }
  }, [isOpen, pendingPrompt, threadKey]);

  useEffect(() => {
    if (!isOpen || !pendingHandoff) return;
    if (abortRef.current) {
      flushAndSaveActiveThread();
      abortRef.current.abort();
      abortRef.current = null;
      isSendingRef.current = false;
      setIsSending(false);
      setStreamingMsgId(null);
    }
    onConsumePendingHandoffRef.current?.();
    const seeded: AiChatMessage[] = (pendingHandoff.seedMessages || []).map((sm) =>
      createChatMessage(sm.role, sm.content, sm.imageDataUrl)
    );
    const existing = loadTutorThread(threadKey)?.messages || [];
    const willUseByokChat = isAiConfigured(configRef.current);
    activeThreadKeyRef.current = threadKey;
    if (willUseByokChat) {
      const merged = seeded.length > 0 ? [...existing, ...seeded] : existing;
      setThreadState({ key: threadKey, messages: merged, dirty: seeded.length > 0 });
      setLoadedThreadUpdatedAt(null);
      onSetDrawerModeRef.current('chat');
      if (pendingHandoff.prompt) {
        void handleSendTextRef.current(pendingHandoff.prompt, null, merged);
      }
    } else {
      setThreadState({ key: threadKey, messages: existing, dirty: false });
      const prefillText =
        pendingHandoff.prompt?.trim() || formatHandoffSeedAsPrompt(pendingHandoff.seedMessages);
      if (prefillText) {
        onSetInputRef.current(prefillText);
        onSetSubscriptionPrefillRef.current({ text: prefillText, nonce: Date.now() });
      }
      onSetDrawerModeRef.current('subscription');
    }
  }, [isOpen, pendingHandoff, threadKey]);

  const handleClearCurrentThread = () => {
    handleStopStreaming();
    setThreadState({ key: threadKey, messages: [], dirty: false });
    setErrorMsg(null);
    setLastFailedAttempt(null);
    clearTutorThread(threadKey);
    setSavedThreadCount(getSavedTutorThreadCount());
  };

  const handleClearAllThreads = () => {
    handleStopStreaming();
    clearAllTutorThreads();
    setThreadState({ key: threadKey, messages: [], dirty: false });
    setErrorMsg(null);
    setLastFailedAttempt(null);
    setSavedThreadCount(0);
  };

  return {
    messages: threadState.messages,
    loadedThreadUpdatedAt,
    savedThreadCount,
    isSending,
    streamingMsgId,
    errorMsg,
    setErrorMsg,
    lastFailedAttempt,
    handleSendText,
    handleStopStreaming,
    handleClearCurrentThread,
    handleClearAllThreads
  };
}
