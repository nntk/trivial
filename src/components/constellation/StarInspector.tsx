import React from 'react';
import { FlaskConical, X } from 'lucide-react';
import type { Locale, MathCard, SynthesisRecipe } from '../../types';
import { getCardText } from '../../utils/helpers';
import { MathText } from '../../utils/math';
import { type GraphNodeMeta, truncateTitle } from './constellationTypes';
import type { UiTextMap } from '../../i18n';

export interface StarInspectorProps {
  pinnedNode: GraphNodeMeta;
  pinnedRecipe: SynthesisRecipe | null;
  lineage: { ancestors: Set<string>; descendants: Set<string> };
  cardMap: Record<string, MathCard>;
  unlockedSet: Set<string>;
  locale: Locale;
  t: UiTextMap;
  onClose: () => void;
  onInspectCard: (cardId: string) => void;
  onPracticeStage: (stageId: string) => void;
  onLoadIntoAtelier?: (inputA: string, inputB?: string) => void;
}

export function StarInspector({
  pinnedNode,
  pinnedRecipe,
  lineage,
  cardMap,
  unlockedSet,
  locale,
  t,
  onClose,
  onInspectCard,
  onPracticeStage,
  onLoadIntoAtelier
}: StarInspectorProps) {
  return (
    <div className="animate-pop absolute bottom-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-80 max-w-sm rounded-2xl bg-surface/95 border border-line p-3.5 shadow-xl backdrop-blur-md text-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-semibold px-2 py-0.5 rounded-full text-[11px] border ${
            pinnedNode.status === 'mastered'
              ? 'bg-brand/15 text-brand-text border-brand/35'
              : pinnedNode.status === 'discovered'
              ? 'bg-success/15 text-success border-success/35'
              : pinnedNode.status === 'craftable'
              ? 'bg-brand/15 text-brand-text border-brand/35'
              : 'bg-subtle text-ink-muted border-line-subtle'
          }`}
        >
          {pinnedNode.status === 'mastered'
            ? t.masteryMastered
            : pinnedNode.status === 'discovered'
            ? t.graphDiscovered
            : pinnedNode.status === 'craftable'
            ? t.graphCraftable
            : t.bossLocked}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-ink-muted hover:text-ink p-0.5 rounded"
          aria-label={t.close}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div>
        <div className="text-[10px] font-mono text-ink-muted">
          {pinnedNode.card.chapterRef}
        </div>
        <div className="text-sm font-semibold text-ink leading-snug">
          <MathText content={getCardText(pinnedNode.card, locale).title} />
        </div>
      </div>

      {/* Lineage Summary Counters */}
      <div className="flex items-center gap-2 text-[11px]">
        <span className="px-2 py-0.5 rounded-md bg-subtle border border-line-subtle text-ink-secondary">
          ↑ {t.constellationUpstream}: <b className="text-ink">{lineage.ancestors.size}</b>
        </span>
        <span className="px-2 py-0.5 rounded-md bg-subtle border border-line-subtle text-ink-secondary">
          ↓ {t.constellationDownstream}: <b className="text-ink">{lineage.descendants.size}</b>
        </span>
      </div>

      {/* Recipe Ingredients */}
      {pinnedRecipe && (
        <div className="rounded-xl bg-subtle/80 border border-line-subtle p-2.5 space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider font-medium text-ink-muted">
            {t.craftedFrom}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            {pinnedRecipe.inputs.map((inpId, idx) => {
              const has = unlockedSet.has(inpId);
              const c = cardMap[inpId];
              return (
                <React.Fragment key={`${inpId}-${idx}`}>
                  {idx === 1 && <span className="text-ink-muted font-bold">+</span>}
                  <span
                    className={`px-1.5 py-0.5 rounded border ${
                      has
                        ? 'bg-success/12 border-success/35 text-success'
                        : 'bg-surface border-line-subtle text-ink-muted'
                    }`}
                  >
                    {c ? truncateTitle(getCardText(c, locale).title, 22) : inpId}
                  </span>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        {pinnedNode.status === 'craftable' && pinnedRecipe && onLoadIntoAtelier && (
          <button
            type="button"
            onClick={() =>
              onLoadIntoAtelier(pinnedRecipe.inputs[0], pinnedRecipe.inputs[1])
            }
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-brand text-ink-inverse font-semibold hover:opacity-95 transition"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{t.constellationLoadAtelier}</span>
          </button>
        )}
        {(pinnedNode.status === 'discovered' || pinnedNode.status === 'mastered') && (
          <button
            type="button"
            onClick={() => onInspectCard(pinnedNode.id)}
            className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition"
          >
            {t.inspectBtn}
          </button>
        )}
        <button
          type="button"
          onClick={() => onPracticeStage(pinnedNode.stageId)}
          className="py-1.5 px-3 rounded-lg bg-subtle hover:bg-elevated text-ink-secondary hover:text-ink font-medium border border-line-subtle transition"
        >
          {t.practiceChapterBtn} →
        </button>
      </div>
    </div>
  );
}
