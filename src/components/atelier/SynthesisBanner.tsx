import { Lightbulb, Lock, Sparkles, Trophy } from 'lucide-react';
import type {
  ChapterStage,
  Locale,
  MathCard,
  NearMissCounterexample,
  SynthesisRecipe
} from '../../types';
import { getCardText, getLocalizedText } from '../../utils/helpers';
import { MathText } from '../../utils/math';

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
  t: Record<string, string>;
  compact?: boolean;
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
  onInspectCard
}: SynthesisFeedbackBannerProps) {
  const pad = compact ? 'px-3 py-2' : 'px-3.5 py-2.5';
  const margin = compact ? 'mb-2' : 'mt-2.5';

  if (banner.kind === 'new_discovery' && cardMap[banner.cardId]) {
    return (
      <div
        key={banner.key}
        role="status"
        aria-live="polite"
        className={`animate-pop ${margin} rounded-xl bg-emerald-950/75 border border-emerald-400/65 ${pad} flex items-center justify-between gap-3`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.newDiscovery}</span>
          </div>
          <div className="text-sm sm:text-base font-bold text-white truncate">
            <MathText content={getCardText(cardMap[banner.cardId], locale).title} />
          </div>
          {banner.unlockedStage && (
            <div className="text-xs font-semibold text-amber-200">
              {t.chapterCleared} → {getLocalizedText(banner.unlockedStage.shortTitle, locale)}
            </div>
          )}
          {banner.allStagesCleared && (
            <div className="text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>{t.allChaptersCleared}</span>
            </div>
          )}
        </div>
        <button
          onClick={() =>
            onInspectCard({
              cardId: banner.cardId,
              recipe: banner.recipe,
              isNew: true,
              unlockedStage: banner.unlockedStage,
              allStagesCleared: banner.allStagesCleared
            })
          }
          className="shrink-0 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition"
        >
          {t.inspectBtn}
        </button>
      </div>
    );
  }

  if (banner.kind === 'chapter_locked_recipe') {
    return (
      <div
        key={banner.key}
        className={`animate-shake ${margin} rounded-xl bg-amber-950/60 border border-amber-400/60 ${pad} text-xs sm:text-sm text-amber-100 flex items-start gap-2`}
      >
        <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-amber-300">
            {t.chapterLockedRecipeTitle} ({getLocalizedText(banner.stage.shortTitle, locale)}):{' '}
          </span>
          <span>{t.chapterLockedRecipeBody}</span>
        </div>
      </div>
    );
  }

  if (banner.kind === 'already_known' && cardMap[banner.cardId]) {
    return (
      <div
        key={banner.key}
        className={`animate-pop ${margin} rounded-xl bg-sky-950/65 border border-sky-400/55 ${pad} flex items-center justify-between gap-3`}
      >
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
            ✓ {t.alreadyKnown}
          </div>
          <div className="text-sm font-bold text-white truncate">
            <MathText content={getCardText(cardMap[banner.cardId], locale).title} />
          </div>
        </div>
        <button
          onClick={() =>
            onInspectCard({ cardId: banner.cardId, recipe: banner.recipe, isNew: false })
          }
          className="shrink-0 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold transition"
        >
          {t.inspectBtn}
        </button>
      </div>
    );
  }

  if (banner.kind === 'near_miss') {
    return (
      <div
        key={banner.key}
        className={`animate-shake ${margin} rounded-xl bg-rose-950/75 border border-rose-400/65 ${pad} space-y-1.5 max-h-36 overflow-y-auto`}
      >
        <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
          ⚡ {t.reactionFizzled}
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
        className={`animate-shake ${margin} rounded-xl bg-rose-950/55 border border-rose-400/50 ${pad} text-xs sm:text-sm text-rose-100`}
      >
        <span className="font-bold text-rose-300">✕ {t.noReaction}: </span>
        <span>{t.noReactionDetail}</span>
      </div>
    );
  }

  if (banner.kind === 'self_combine') {
    return (
      <div
        key={banner.key}
        className={`animate-shake ${margin} rounded-xl bg-rose-950/55 border border-rose-400/50 ${pad} text-xs sm:text-sm text-rose-100`}
      >
        {t.selfCombineError}
      </div>
    );
  }

  if (banner.kind === 'hint') {
    return (
      <div
        key={banner.key}
        className={`animate-pop ${margin} rounded-xl bg-amber-950/55 border border-amber-400/55 ${pad} text-xs sm:text-sm text-amber-100 flex items-start gap-2`}
      >
        <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <span>{banner.message}</span>
      </div>
    );
  }

  return null;
}
