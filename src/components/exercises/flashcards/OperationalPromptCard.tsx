import { MathText } from '../../../utils/math';
import type { MathCard } from '../../../types';
import type { OperationalPromptTab } from './flashcardHelpers';
import type { UiTextMap } from '../../../i18n';

export interface OperationalPromptCardProps {
  card: MathCard;
  title: string;
  autoNegation: string | null;
  effectiveOpTab: OperationalPromptTab;
  flipped: boolean;
  t: UiTextMap;
  onSelectTab: (tab: OperationalPromptTab) => void;
  renderScratchpad: (placeholder?: string) => React.ReactNode;
}

export function OperationalPromptCard({
  card,
  title,
  autoNegation,
  effectiveOpTab,
  flipped,
  t,
  onSelectTab,
  renderScratchpad
}: OperationalPromptCardProps) {
  const op = card.operational;
  const hasProofOpener = Boolean(op?.proofOpener);
  const hasTheoremGuide = Boolean(
    !hasProofOpener &&
      (op?.whenToApply ||
        (op?.hypothesisChecklist && op.hypothesisChecklist.length > 0) ||
        op?.typicalTrap)
  );
  const opTabs = [
    {
      id: 'opener' as const,
      label: hasTheoremGuide
        ? t.flashcardOpWhenToApply || 'When to Apply'
        : t.flashcardOpTabOpener || 'Proof Opener',
      enabled: hasProofOpener || hasTheoremGuide
    },
    {
      id: 'negation' as const,
      label: t.flashcardOpTabNegation || 'Formal Negation',
      enabled: Boolean(op?.formalNegationLatex || autoNegation)
    },
    {
      id: 'boundary' as const,
      label: t.flashcardOpTabBoundary || 'Boundary Check',
      enabled: Boolean(op?.boundaryExample || op?.boundaryNonExample)
    }
  ];

  return (
    <div className="space-y-3 py-1">
      <h2 className="text-lg sm:text-2xl font-bold text-slate-100 leading-snug">
        <MathText content={title} />
      </h2>

      <div className="flex flex-wrap items-center gap-1.5">
        {opTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            disabled={!tab.enabled}
            onClick={() => onSelectTab(tab.id)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
              !tab.enabled
                ? 'bg-slate-950/30 text-slate-600 border-slate-800/60 cursor-not-allowed'
                : effectiveOpTab === tab.id
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/55'
                  : 'bg-slate-950/75 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-slate-950/80 border border-sky-400/35 p-3.5 text-sm text-sky-100 leading-relaxed">
        {effectiveOpTab === 'opener'
          ? hasTheoremGuide
            ? t.flashcardOpPromptTheorem ||
              'When do you invoke this theorem in an exam proof, what hypotheses must you check first, and what is the typical trap?'
            : t.flashcardOpPromptOpener ||
              'You need to prove an object satisfies this definition. Write the exact first line(s) of your proof:'
          : effectiveOpTab === 'negation'
            ? t.flashcardOpPromptNegation ||
              'State formally what it means for this definition to FAIL (flip quantifiers & negate the conclusion):'
            : t.flashcardOpPromptBoundary ||
              'Name one object that barely satisfies this definition and one near-miss that fails it:'}
      </div>

      {!flipped &&
        renderScratchpad(
          effectiveOpTab === 'opener'
            ? hasTheoremGuide
              ? t.flashcardOpPlaceholderTheorem ||
                'Hypotheses to verify, when to apply, and common trap...'
              : t.flashcardOpPlaceholderOpener ||
                'e.g. Let \\varepsilon > 0 be arbitrary. We must find...'
            : effectiveOpTab === 'negation'
              ? t.flashcardOpPlaceholderNegation ||
                'e.g. \\exists \\varepsilon > 0 \\forall n_0 \\in \\mathbb{N} ...'
              : t.flashcardOpPlaceholderBoundary ||
                'Example that satisfies vs. near-miss that fails...'
        )}
    </div>
  );
}
