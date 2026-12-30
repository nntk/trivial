import { motion } from 'framer-motion';
import { ChevronDown, ChevronUp, Sparkles, Wrench } from 'lucide-react';
import type {
  CardRecallRecord,
  Locale,
  MathCard,
  SelfCheckConfidence
} from '../../../types';
import { MathText } from '../../../utils/math';
import { isCardRecallDue } from '../../../utils/mastery';
import type { FlashcardStudyMode } from './flashcardHelpers';
import { OperationalToolkitPanel } from './OperationalToolkitPanel';
import type { UiTextMap } from '../../../i18n';

export interface FlashcardAuditChecks {
  quantifiers: boolean;
  preconditions: boolean;
  conclusion: boolean;
}

export interface FlashcardBackPanelProps {
  card: MathCard;
  title: string;
  shortDesc: string;
  intuition: string;
  studyMode: Exclude<FlashcardStudyMode, 'smart'>;
  autoNegation: string | null;
  hasAnyOperational: boolean;
  scratchPreview: string | null;
  rec: CardRecallRecord | undefined;
  auditChecks: FlashcardAuditChecks;
  showBackOpToolkit: boolean;
  hasAskAi: boolean;
  locale: Locale;
  t: UiTextMap;
  onChangeAuditChecks: (next: FlashcardAuditChecks) => void;
  onToggleBackOpToolkit: () => void;
  onCheckAttemptWithAi: () => void;
  onRate: (rating: SelfCheckConfidence) => void;
}

export function FlashcardBackPanel({
  card,
  title,
  shortDesc,
  intuition,
  studyMode,
  autoNegation,
  hasAnyOperational,
  scratchPreview,
  rec,
  auditChecks,
  showBackOpToolkit,
  hasAskAi,
  locale,
  t,
  onChangeAuditChecks,
  onToggleBackOpToolkit,
  onCheckAttemptWithAi,
  onRate
}: FlashcardBackPanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-3 pt-3 border-t border-slate-800"
    >
      {(studyMode === 'reverse' || studyMode === 'intuition') && (
        <div className="space-y-0.5">
          <div className="text-[11px] font-mono text-amber-300/90">
            {card.chapterRef}
          </div>
          <h3 className="text-base sm:text-xl font-bold text-white">
            <MathText content={title} />
          </h3>
        </div>
      )}

      {studyMode === 'operational' && (
        <OperationalToolkitPanel
          card={card}
          autoNegation={autoNegation}
          locale={locale}
          t={t}
        />
      )}

      {scratchPreview && card.formulaLatex ? (
        <div className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/85 border border-sky-500/40 px-4 py-3.5 overflow-x-auto text-sm sm:text-base text-slate-100">
              <div className="text-xs uppercase tracking-wider font-semibold text-sky-300 mb-1">
                {t.flashcardYourAttempt || 'Your Attempt'}
              </div>
              <MathText content={scratchPreview} />
            </div>
            <div className="rounded-xl bg-slate-950/95 border border-emerald-500/45 px-4 py-3.5 overflow-x-auto text-sm sm:text-base text-white">
              <div className="text-xs uppercase tracking-wider font-semibold text-emerald-300 mb-1">
                {t.formalStatement}
              </div>
              <MathText content={`$$${card.formulaLatex}$$`} />
            </div>
          </div>

          {hasAskAi && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onCheckAttemptWithAi}
                className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-semibold transition inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {t.flashcardCheckWithAiBtn || 'Check my attempt with AI Tutor'}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        card.formulaLatex &&
        studyMode !== 'reverse' && (
          <div className="rounded-xl bg-slate-950/95 border border-slate-700/85 px-4 py-3.5 overflow-x-auto text-base sm:text-lg text-white">
            <div className="text-xs uppercase tracking-wider font-semibold text-slate-300 mb-1">
              {t.formalStatement}
            </div>
            <MathText content={`$$${card.formulaLatex}$$`} />
          </div>
        )
      )}

      {studyMode === 'recall' && (
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <span className="font-semibold text-slate-400">
            {t.flashcardAuditLabel || 'Quick check:'}
          </span>
          {(
            [
              {
                key: 'quantifiers',
                label: t.flashcardAuditQuantifiers || 'Quantifiers & order'
              },
              {
                key: 'preconditions',
                label: t.flashcardAuditPreconditions || 'Preconditions / domains'
              },
              {
                key: 'conclusion',
                label: t.flashcardAuditConclusion || 'Conclusion / relation'
              }
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="inline-flex items-center gap-1.5 cursor-pointer select-none hover:text-white"
            >
              <input
                type="checkbox"
                checked={auditChecks[item.key]}
                onChange={(e) =>
                  onChangeAuditChecks({
                    ...auditChecks,
                    [item.key]: e.target.checked
                  })
                }
                className="rounded border-slate-600 bg-slate-900 text-emerald-400 focus:ring-emerald-400/50"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      )}

      <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
        <MathText content={shortDesc} />
      </p>

      {studyMode !== 'intuition' && (
        <div className="rounded-xl bg-slate-900/90 border border-slate-700/85 p-3.5 text-sm text-slate-100 leading-relaxed">
          <span className="font-bold text-amber-300 mr-1.5">{t.intuitionTitle}:</span>
          <MathText content={intuition} />
        </div>
      )}

      {studyMode !== 'operational' && hasAnyOperational && (
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={onToggleBackOpToolkit}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-sky-200 hover:bg-slate-900/70 transition"
          >
            <span className="inline-flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-sky-400" />
              <span>
                {t.flashcardOpToolkitToggle ||
                  'Operational Toolkit (Proof Opener, Negation & Edge Cases)'}
              </span>
            </span>
            {showBackOpToolkit ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>
          {showBackOpToolkit && (
            <div className="p-3 pt-0 border-t border-slate-800/70">
              <OperationalToolkitPanel
                card={card}
                autoNegation={autoNegation}
                locale={locale}
                t={t}
              />
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 pt-1">
        <button
          type="button"
          onClick={() => onRate('again')}
          className="py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/45 text-rose-200 text-xs font-bold transition active:scale-95"
        >
          ↻ {t.rateAgain}
        </button>
        <button
          type="button"
          onClick={() => onRate('good')}
          className="py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-200 text-xs font-bold transition active:scale-95"
        >
          ✓ {t.rateGood}
          {isCardRecallDue(rec) ? ' (+10 XP)' : ''}
        </button>
        <button
          type="button"
          onClick={() => onRate('easy')}
          className="py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-emerald-200 text-xs font-bold transition active:scale-95"
        >
          ★ {t.rateEasy}
          {isCardRecallDue(rec) ? ' (+15 XP)' : ''}
        </button>
      </div>
    </motion.div>
  );
}
