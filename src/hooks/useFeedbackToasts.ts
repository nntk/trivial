import { useCallback, useEffect, useRef, useState } from 'react';

export interface XpToastItem {
  text: string;
  sub?: string;
  key: number;
}

export function useFeedbackToasts() {
  const [xpToasts, setXpToasts] = useState<XpToastItem[]>([]);
  const [synthFx, setSynthFx] = useState<'idle' | 'success' | 'fizzle'>('idle');
  const toastTimersRef = useRef<Set<number>>(new Set());
  const synthFxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      if (synthFxTimerRef.current !== null) {
        window.clearTimeout(synthFxTimerRef.current);
      }
    };
  }, []);

  const pushXpToast = useCallback((text: string, sub?: string) => {
    const key = Date.now() + Math.random();
    setXpToasts((prev) => [...prev.slice(-2), { text, sub, key }]);
    const tid = window.setTimeout(() => {
      toastTimersRef.current.delete(tid);
      setXpToasts((cur) => cur.filter((item) => item.key !== key));
    }, 2800);
    toastTimersRef.current.add(tid);
  }, []);

  const triggerSynthFx = useCallback((kind: 'success' | 'fizzle') => {
    if (synthFxTimerRef.current !== null) {
      window.clearTimeout(synthFxTimerRef.current);
    }
    setSynthFx(kind);
    synthFxTimerRef.current = window.setTimeout(() => {
      synthFxTimerRef.current = null;
      setSynthFx((cur) => (cur === kind ? 'idle' : cur));
    }, 480);
  }, []);

  return {
    xpToasts,
    pushXpToast,
    synthFx,
    triggerSynthFx
  };
}
