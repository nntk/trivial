import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Flame } from 'lucide-react';

export interface AnimatedXpCounterProps {
  xp: number;
  courseId: string;
  comboMultiplier: number;
  progressPct: number;
  title: string;
  onClick: () => void;
}

/**
 * Isolated leaf component for the 60fps rolling XP animation so rAF frames
 * never trigger root `App` re-renders, and course switches snap cleanly without popping.
 */
export function AnimatedXpCounter({
  xp,
  courseId,
  comboMultiplier,
  progressPct,
  title,
  onClick
}: AnimatedXpCounterProps) {
  const [displayXp, setDisplayXp] = useState<number>(xp);
  const [pulsing, setPulsing] = useState<boolean>(false);
  const displayRef = useRef<number>(xp);
  const prevCourseRef = useRef<string>(courseId);

  useEffect(() => {
    if (prevCourseRef.current !== courseId) {
      prevCourseRef.current = courseId;
      displayRef.current = xp;
      setDisplayXp(xp);
      return;
    }
    const startVal = displayRef.current;
    if (startVal === xp) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      displayRef.current = xp;
      setDisplayXp(xp);
      return;
    }

    let pulseTimer: number | null = null;
    if (xp > startVal) {
      setPulsing(true);
      pulseTimer = window.setTimeout(() => setPulsing(false), 260);
    }
    const diff = xp - startVal;
    const duration = 340;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const tProg = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - tProg, 3);
      const next = Math.round(startVal + diff * eased);
      displayRef.current = next;
      setDisplayXp(next);
      if (tProg < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (pulseTimer !== null) window.clearTimeout(pulseTimer);
    };
  }, [xp, courseId]);

  return (
    <motion.button
      type="button"
      animate={{ scale: pulsing ? 1.06 : 1 }}
      transition={{ type: 'spring', stiffness: 450, damping: 24 }}
      onClick={onClick}
      className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 min-h-[34px] sm:min-h-0 py-1 rounded-lg bg-subtle hover:bg-elevated border text-[11px] sm:text-xs transition ${
        comboMultiplier > 1 ? 'border-success/45' : 'border-line-subtle'
      }`}
      title={title}
    >
      <span className="font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
        {displayXp.toLocaleString()} <span className="text-ink-muted font-normal">XP</span>
      </span>
      {comboMultiplier > 1 && (
        <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-success/15 text-success">
          <Flame className="w-3 h-3" />
          {comboMultiplier}×
        </span>
      )}
      <div className="hidden md:block w-10 h-1.5 rounded-full bg-elevated overflow-hidden">
        <div
          className="h-full bg-brand transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </motion.button>
  );
}
