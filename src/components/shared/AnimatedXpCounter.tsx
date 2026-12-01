import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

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
  const [popKey, setPopKey] = useState<number>(0);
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
    if (xp > startVal) setPopKey((k) => k + 1);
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
    return () => window.cancelAnimationFrame(rafId);
  }, [xp, courseId]);

  return (
    <motion.button
      key={`xp-pill-${popKey}`}
      initial={popKey > 0 ? { scale: 1.09 } : false}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 450, damping: 22 }}
      onClick={onClick}
      className={`hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border text-xs transition ${
        comboMultiplier > 1
          ? 'border-emerald-400/50 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
          : 'border-slate-800'
      }`}
      title={title}
    >
      <span className="font-mono font-bold text-amber-300 tabular-nums">
        {displayXp.toLocaleString()} XP
      </span>
      {comboMultiplier > 1 && (
        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
          🔥 {comboMultiplier}×
        </span>
      )}
      <div className="w-12 h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </motion.button>
  );
}
