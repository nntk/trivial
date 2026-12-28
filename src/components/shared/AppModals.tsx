import { AnimatePresence, motion } from 'framer-motion';
import type { AppView, CourseData, CourseProgressState, Locale } from '../../types';
import { getLocalizedText } from '../../utils/helpers';
import { ModalShell } from './ModalShell';

export interface XpToastItem {
  key: number;
  text: string;
  sub?: string;
}

export interface XpToastStackProps {
  toasts: XpToastItem[];
  view: AppView;
}

export function XpToastStack({ toasts, view }: XpToastStackProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed right-[calc(1.25rem+env(safe-area-inset-right))] z-50 flex flex-col items-end gap-2 pointer-events-none ${
        view === 'atelier' || view === 'bosses'
          ? 'bottom-[calc(6.75rem+env(safe-area-inset-bottom))] md:bottom-[calc(1.25rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom))]'
      }`}
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.key}
            layout
            initial={{ opacity: 0, y: 18, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            className="rounded-2xl bg-slate-900/95 border border-amber-400/60 shadow-2xl shadow-amber-500/20 px-4 py-2.5 flex items-center gap-2.5 backdrop-blur-md"
          >
            <span className="text-sm font-black font-mono text-amber-300">{toast.text}</span>
            {toast.sub && (
              <span className="text-xs font-semibold text-emerald-300 border-l border-slate-700 pl-2">
                {toast.sub}
              </span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export interface SwUpdateBannerProps {
  view: AppView;
  t: Record<string, string>;
  onApply: () => void;
  onDismiss: () => void;
}

export function SwUpdateBanner({ view, t, onApply, onDismiss }: SwUpdateBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed left-[calc(1rem+env(safe-area-inset-left))] z-50 flex items-center gap-3 rounded-xl bg-surface border border-brand/50 px-4 py-2.5 shadow-2xl text-xs sm:text-sm text-ink ${
        view === 'atelier' || view === 'bosses'
          ? 'bottom-[calc(6.75rem+env(safe-area-inset-bottom))] md:bottom-[calc(1rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
      }`}
    >
      <span>{t.swUpdateAvailable || 'Update available'}</span>
      <button
        type="button"
        onClick={onApply}
        className="px-2.5 py-1 rounded-lg bg-brand text-ink-inverse font-semibold hover:opacity-90 transition"
      >
        {t.swUpdateReload || 'Reload'}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t.close || 'Close'}
        className="text-ink-muted hover:text-ink transition px-1"
      >
        ✕
      </button>
    </div>
  );
}

export interface ImportConfirmModalProps {
  pendingImport: {
    progressByCourse: Record<string, CourseProgressState>;
    exportedAt?: string;
  } | null;
  courses: CourseData[];
  locale: Locale;
  t: Record<string, string>;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ImportConfirmModal({
  pendingImport,
  courses,
  locale,
  t,
  onCancel,
  onConfirm
}: ImportConfirmModalProps) {
  return (
    <ModalShell
      open={Boolean(pendingImport)}
      onClose={onCancel}
      ariaLabel={t.importConfirmTitle}
      dialogClassName="animate-pop w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
    >
      <div className="space-y-2">
        <h3 className="text-base font-bold text-amber-300">{t.importConfirmTitle}</h3>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t.importConfirmBody}</p>
        {pendingImport?.exportedAt && (
          <div className="text-[11px] font-mono text-slate-400">
            {(t.importExportedAtLabel || 'Snapshot timestamp: {time}').replace(
              '{time}',
              (() => {
                const parsed = Date.parse(pendingImport.exportedAt);
                return Number.isFinite(parsed)
                  ? new Date(parsed).toLocaleString()
                  : pendingImport.exportedAt;
              })()
            )}
          </div>
        )}
        {pendingImport && (
          <ul className="space-y-1.5 rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-200 font-mono">
            {Object.entries(pendingImport.progressByCourse).map(([cid, state]) => {
              const matchedCourse = courses.find((c) => c.courseId === cid);
              const courseTitle = matchedCourse
                ? getLocalizedText(matchedCourse.shortLabel, locale)
                : cid;
              const line = (
                t.importCourseSummaryLine || '{course}: {cards} · {exercises} · {bosses} · {xp} XP'
              )
                .replace('{course}', courseTitle)
                .replace('{cards}', String(state.unlockedIds.length))
                .replace('{exercises}', String(state.solvedExerciseIds.length))
                .replace('{bosses}', String(state.defeatedBossIds.length))
                .replace('{xp}', String(state.xp));
              return <li key={cid}>{line}</li>;
            })}
          </ul>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-medium transition"
        >
          {t.cancel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition"
        >
          {t.importConfirmBtn}
        </button>
      </div>
    </ModalShell>
  );
}

export interface ResetConfirmModalProps {
  open: boolean;
  t: Record<string, string>;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetConfirmModal({ open, t, onCancel, onConfirm }: ResetConfirmModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onCancel}
      ariaLabel={t.resetConfirmTitle}
      dialogClassName="animate-pop w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
    >
      <div className="space-y-1.5">
        <h3 className="text-base font-bold text-rose-300">{t.resetConfirmTitle}</h3>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{t.resetConfirmBody}</p>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-medium transition"
        >
          {t.cancel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition"
        >
          {t.confirmReset}
        </button>
      </div>
    </ModalShell>
  );
}
