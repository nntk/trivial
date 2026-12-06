import type {
  GuidedChoiceStep,
  GuidedFillTemplateStep,
  GuidedSelectBlocksStep
} from '../types';

/**
 * Normalizes a short mathematical expression so trivial LaTeX / spacing variants
 * (e.g., `\varepsilon/2`, `\epsilon / 2`, `eps/2`, `$\varepsilon/2$`) match reliably.
 */
export function normalizeMathExpression(raw: string): string {
  let s = raw
    .trim()
    .replace(/^\$+|\$+$/g, '')
    .replace(/\\(?:left|right)(?![a-zA-Z])/g, '')
    .replace(/\\(?:varepsilon|epsilon)(?![a-zA-Z])/g, 'eps')
    .replace(/ε/g, 'eps')
    .replace(/\\delta(?![a-zA-Z])/g, 'delta')
    .replace(/δ/g, 'delta')
    .replace(/\\(?:leqslant|leq|le)(?![a-zA-Z])/g, '<=')
    .replace(/≤/g, '<=')
    .replace(/\\(?:geqslant|geq|ge)(?![a-zA-Z])/g, '>=')
    .replace(/≥/g, '>=')
    .replace(/\\(?:cdot|times)(?![a-zA-Z])/g, '*')
    .replace(/\\operatorname\{([^}]+)\}/g, '$1')
    .replace(/\\(max|min|sup|inf|abs|ker|im|dim|det|rk|log|exp|sin|cos)(?![a-zA-Z])/g, '$1');

  // Remove whitespace before unwrapping \frac so spaced forms like `\frac {\varepsilon} {2}` match
  s = s.replace(/\s+/g, '').toLowerCase();

  // Unwrap nested \frac{a}{b} iteratively so nested fractions also normalize cleanly
  let prev = '';
  let guard = 0;
  while (s !== prev && guard < 8) {
    prev = s;
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    guard += 1;
  }

  // Strip redundant parentheses around single atoms/powers (e.g. "(eps)/(2)" -> "eps/2",
  // "1/(k^2)" -> "1/k^2") while preserving function calls and implicit products like "f(x)" or "2(3)".
  prev = '';
  guard = 0;
  while (s !== prev && guard < 8) {
    prev = s;
    s = s.replace(/(^|[^a-z0-9_)])\(([a-z0-9_.^]+)\)(?=$|[^a-z0-9_(])/g, '$1$2');
    guard += 1;
  }

  return s;
}

export interface SelectBlocksResult {
  passed: boolean;
  missingIds: string[];
  extraIds: string[];
}

export function evaluateSelectBlocks(
  step: GuidedSelectBlocksStep,
  selectedCardIds: string[]
): SelectBlocksResult {
  const req = new Set(step.requiredCardIds);
  const sel = new Set(selectedCardIds);
  const missingIds = step.requiredCardIds.filter((id) => !sel.has(id));
  const extraIds = selectedCardIds.filter((id) => !req.has(id));
  return {
    passed: missingIds.length === 0 && extraIds.length === 0,
    missingIds,
    extraIds
  };
}

export interface FillTemplateResult {
  passed: boolean;
  blankResults: Record<string, boolean>;
  firstWrongBlankId: string | null;
}

export function evaluateFillTemplate(
  step: GuidedFillTemplateStep,
  answersByBlankId: Record<string, string>
): FillTemplateResult {
  const blankResults: Record<string, boolean> = {};
  let firstWrongBlankId: string | null = null;

  for (const blank of step.blanks) {
    const raw = (answersByBlankId[blank.id] ?? '').trim();
    let ok = false;
    if (step.inputMode === 'tokens') {
      ok = Boolean(raw && blank.acceptedTokenIds?.includes(raw));
    } else {
      const norm = normalizeMathExpression(raw);
      const accepted = (blank.acceptedExpressions || []).map(normalizeMathExpression);
      ok = Boolean(norm && accepted.includes(norm));
    }
    blankResults[blank.id] = ok;
    if (!ok && firstWrongBlankId === null) {
      firstWrongBlankId = blank.id;
    }
  }

  return {
    passed: firstWrongBlankId === null,
    blankResults,
    firstWrongBlankId
  };
}

export interface ChoiceStepResult {
  passed: boolean;
  selectedOption?: GuidedChoiceStep['options'][number];
}

export function evaluateChoiceStep(
  step: GuidedChoiceStep,
  selectedOptionId: string
): ChoiceStepResult {
  const selectedOption = step.options.find((o) => o.id === selectedOptionId);
  return {
    passed: selectedOptionId === step.correctOptionId,
    selectedOption
  };
}

export type TemplateSegment =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; blankId: string };

/** Splits a localized template string containing `{{blankId}}` markers into renderable segments. */
export function splitTemplateSegments(template: string): TemplateSegment[] {
  const out: TemplateSegment[] = [];
  const regex = /\{\{([a-zA-Z0-9_-]+)\}\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(template)) !== null) {
    if (match.index > lastIndex) {
      out.push({ kind: 'text', text: template.slice(lastIndex, match.index) });
    }
    out.push({ kind: 'blank', blankId: match[1] });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < template.length) {
    out.push({ kind: 'text', text: template.slice(lastIndex) });
  }
  return out;
}

/**
 * Maps multi-step Guided Proof performance to ExerciseAttemptPayload fields:
 * - Clean completion (0 mistakes, 0 hints) -> proficient/mastered eligible (hintsUsed = 0)
 * - Completion with mistakes or hints -> familiar credit (effectiveHintsUsed >= 1)
 */
export function computeGuidedProofOutcome(params: {
  totalSteps: number;
  mistakes: number;
  hintsUsed: number;
  selfRatedAgainCount?: number;
}): { correct: boolean; effectiveHintsUsed: number } {
  const { totalSteps, mistakes, hintsUsed, selfRatedAgainCount = 0 } = params;
  const maxToleratedMistakes = Math.max(2, totalSteps * 2);
  const correct = selfRatedAgainCount === 0 && mistakes <= maxToleratedMistakes;
  const effectiveHintsUsed = hintsUsed + mistakes + selfRatedAgainCount;
  return { correct, effectiveHintsUsed };
}
