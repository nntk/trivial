import { Lightbulb, Lock, Sparkles, Trophy, X } from 'lucide-react';
import type {
  ChapterStage,
  Locale,
  MathCard,
  NearMissCounterexample,
  SynthesisRecipe
} from '../../types';
import { getCardText, getLocalizedText } from '../../utils/helpers';
import { MathText } from '../../utils/math';
import type { UiTextMap } from '../../i18n';

export type SynthesisBanner =
  | { kind: 'idle' }
  | {
      kind: 'new_discovery';
      cardId: string;
      recipe: SynthesisRecipe;
      unlockedStage?: ChapterStage | null;
      allStagesCleared?: boolean;
      key: number;
    }
  | { kind: 'already_known'; cardId: string; recipe: SynthesisRecipe; key: number }
  | { kind: 'chapter_locked_recipe'; stage: ChapterStage; key: number }
  | { kind: 'near_miss'; nearMiss: NearMissCounterexample; key: number }
  | { kind: 'no_reaction'; key: number }
  | { kind: 'self_combine'; key: number }
  | { kind: 'hint'; message: string; key: number };

export interface SynthesisFeedbackBannerProps {
  banner: SynthesisBanner;
  cardMap: Record<string, MathCard>;
  locale: Locale;
  t: UiTextMap;
  compact?: boolean;
  onDismiss?: () => void;
  onInspectCard: (params: {
    cardId: string;
    recipe: SynthesisRecipe | null;
    isNew: boolean;
    unlockedStage?: ChapterStage | null;
    allStagesCleared?: boolean;
  }) => void;
}

export function SynthesisFeedbackBanner({
  banner,
  cardMap,
  locale,
  t,
  compact = false,
  onDismiss,
  onInspectCard
}: SynthesisFeedbackBannerProps) {
  const pad = compact ? 'px-3 py-2' : 'px-3.5 py-2.5';
  const margin = compact ? 'mb-2' : 'mt-2';

  // New discovery renders as a floating dismissible toast (never blocks grid or stacks above mobile dock)
  if (banner.kind === 'new_discovery' && cardMap[banner.cardId]) {
    const nextShort = banner.unlockedStage
      ? getLocalizedText(banner.unlockedStage.shortTitle, locale).split('·')[0].trim()
      : '';
    const unlockedLabel = banner.unlockedStage
      ? (t.chapterClearedShort || '{prev} cleared · {next} unlocked')
          .replace('{prev}', t.chapterCleared?.replace(/!$/, '') || 'Chapter cleared')
          .replace('{next}', nextShort || getLocalizedText(banner.unlockedStage.shortTitle, locale))
      : null;

    return (
      <div
        key={banner.key}
        role="status"
        aria-live="polite"
        className="animate-pop fixed top-[calc(var(--nav-height,58px)+10px)] left-3 right-3 sm:left-auto sm:right-5 sm:w-[24rem] z-40 rounded-2xl bg-slate-950/95 backdrop-blur-md border border-emerald-400/70 shadow-2xl shadow-black/50 p-3.5 flex items-start justify-between gap-2.5"
      >
        <div className="min-w-0 space-y-1 flex-1">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{t.newDiscovery}</span>
          </div>
          <div className="text-sm sm:text-[15px] font-bold text-white leading-snug break-words">
            <MathText content={getCardText(cardMap[banner.cardId], locale).title} />
          </div>
          {unlockedLabel && (
            <div className="text-xs font-medium text-amber-200 leading-snug">
              {unlockedLabel}
            </div>
          )}
          {banner.allStagesCleared && (
            <div className="text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>{t.allChaptersCleared}</span>
            </div>
          )}
          <div className="pt-1">
            <button
              type="button"
              onClick={() =>
                onInspectCard({
                  cardId: banner.cardId,
                  recipe: banner.recipe,
                  isNew: true,
                  unlockedStage: banner.unlockedStage,
                  allStagesCleared: banner.allStagesCleared
                })
              }
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
            >
              {t.inspectBtn}
            </button>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t.close}
            className="shrink-0 w-7 h-7 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  const dismissBtn = onDismiss ? (
    <button
      type="button"
      onClick={onDismiss}
      aria-label={t.close}
      className="shrink-0 w-6 h-6 rounded-md text-slate-300/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition"
    >
      <X className="w-3.5 h-3.5" />
    </button>
  ) : null;

  if (banner.kind === 'chapter_locked_recipe') {
    return (
      <div
        key={banner.key}
        className={`animate-shake ${margin} rounded-xl bg-amber-950/60 border border-amber-400/60 ${pad} text-xs sm:text-sm text-amber-100 flex items-start justify-between gap-2`}
      >
        <div className="flex items-start gap-2 min-w-0">
          <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-amber-300">
              {t.chapterLockedRecipeTitle} ({getLocalizedText(banner.stage.shortTitle, locale)}):{' '}
            </span>
            <span>{t.chapterLockedRecipeBody}</span>
          </div>
        </div>
        {dismissBtn}
      </div>
    );
  }

  if (banner.kind === 'already_known' && cardMap[banner.cardId]) {
    return (
      <div
        key={banner.key}
        className={`animate-pop ${margin} rounded-xl bg-sky-950/65 border border-sky-400/55 ${pad} flex items-center justify-between gap-2.5`}
      >
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
            ✓ {t.alreadyKnown}
          </div>
          <div className="text-sm font-bold text-white truncate">
            <MathText content={getCardText(cardMap[banner.cardId], locale).title} />
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              onInspectCard({ cardId: banner.cardId, recipe: banner.recipe, isNew: false })
            }
            className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
          >
            {t.inspectBtn}
          </button>
          {dismissBtn}
        </div>
      </div>
    );
  }

  if (banner.kind === 'near_miss') {
    return (
      <div
        key={banner.key}
        className={`animate-shake ${margin} rounded-xl bg-rose-950/75 border border-rose-400/65 ${pad} space-y-1.5 max-h-36 overflow-y-auto`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
            ⚡ {t.reactionFizzled}
          </div>
          {dismissBtn}
        </div>
        <p className="text-xs sm:text-sm text-rose-50 leading-relaxed">
          <MathText content={getLocalizedText(banner.nearMiss.explanation, locale)} />
        </p>
        {banner.nearMiss.counterexampleLatex && (
          <div className="rounded-lg bg-slate-950/90 border border-rose-400/35 px-2.5 py-1.5 text-sm text-rose-100 overflow-x-auto">
            <MathText content={`$${banner.nearMiss.counterexampleLatex}$`} />
          </div>
        )}
      </div>
    );
  }

  if (banner.kind === 'no_reaction') {
    return (
      <div
        key={banner.key}
        className={`animate-shake ${margin} rounded-xl bg-rose-950/55 border border-rose-400/50 ${pad} text-xs sm:text-sm text-rose-100 flex items-start justify-between gap-2`}
      >
        <div>
          <span className="font-bold text-rose-300">✕ {t.noReaction}: </span>
          <span>{t.noReactionDetail}</span>
        </div>
        {dismissBtn}
      </div>
    );
  }

  if (banner.kind === 'self_combine') {
    return (
      <div
        key={banner.key}
        className={`animate-shake ${margin} rounded-xl bg-rose-950/55 border border-rose-400/50 ${pad} text-xs sm:text-sm text-rose-100 flex items-center justify-between gap-2`}
      >
        <span>{t.selfCombineError}</span>
        {dismissBtn}
      </div>
    );
  }

  if (banner.kind === 'hint') {
    return (
      <div
        key={banner.key}
        className={`animate-pop ${margin} rounded-xl bg-amber-950/55 border border-amber-400/55 ${pad} text-xs sm:text-sm text-amber-100 flex items-start justify-between gap-2`}
      >
        <div className="flex items-start gap-2 min-w-0">
          <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <span>{banner.message}</span>
        </div>
        {dismissBtn}
      </div>
    );
  }

  return null;
}
