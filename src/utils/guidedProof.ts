import type {
  GuidedChoiceStep,
  GuidedFillTemplateStep,
  GuidedProofTier,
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
    .replace(/\\(?:dfrac|tfrac)(?![a-zA-Z])/g, '\\frac')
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

  // Unwrap single-atom braces in exponents/subscripts (e.g. `k^{2}` -> `k^2`, `a_{n}` -> `a_n`)
  s = s.replace(/([_^])\{([+-]?[a-z0-9.]+)\}/g, '$1$2');

  // Unwrap nested \frac{a}{b} iteratively so nested fractions also normalize cleanly
  let prev = '';
  let guard = 0;
  while (s !== prev && guard < 8) {
    prev = s;
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    guard += 1;
  }

  // Strip redundant parentheses around single atoms/powers (e.g. "(eps)/(2)" -> "eps/2",
  // "1/(k^2)" -> "1/k^2", "(-1)/2" -> "-1/2") while preserving function calls and implicit products.
  prev = '';
  guard = 0;
  while (s !== prev && guard < 8) {
    prev = s;
    s = s.replace(/(^|[^a-z0-9_)])\(([a-z0-9_.^]+)\)(?=$|[^a-z0-9_(])/g, '$1$2');
    s = s.replace(/^\(([+-][a-z0-9_.^]+)\)(?=$|\/)/, '$1');
    s = s.replace(/^\(([+-][a-z0-9_.^]+)\)$/, '$1');
    guard += 1;
  }

  // Canonicalize signed denominators on pure rational literals: `1/(-2)` -> `-1/2`, `(-1)/(-2)` -> `1/2`
  s = s.replace(/^([+-]?\d+(?:\.\d+)?)\/\((-?\d+(?:\.\d+)?)\)$/, (_m, num: string, den: string) => {
    if (den.startsWith('-')) {
      const absDen = den.slice(1);
      if (num.startsWith('-')) return `${num.slice(1)}/${absDen}`;
      if (num.startsWith('+')) return `-${num.slice(1)}/${absDen}`;
      return `-${num}/${absDen}`;
    }
    return `${num}/${den}`;
  });

  // Strip redundant leading unary '+' (e.g. "+1" -> "1")
  s = s.replace(/^\+([a-z0-9_.(])/, '$1');

  return s;
}

/** Parses a normalized numeric literal or simple rational fraction (e.g. `-3`, `0.25`, `1/5`). */
export function parseNumericLiteral(normalized: string): number | null {
  if (!normalized) return null;
  if (/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) {
    const val = Number(normalized);
    return Number.isFinite(val) ? val : null;
  }
  const fracMatch = /^([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/.exec(normalized);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }
  return null;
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

  // Support coupled linear constraints across multiple freeform blanks (e.g. any valid Bezout pair 2x + 3y = 1)
  if (step.inputMode === 'freeform' && step.linearRelation) {
    const { coeffs, rhs, integerOnly } = step.linearRelation;
    const parsedByBlank: Record<string, number> = {};
    let allValidNumbers = true;

    for (const blank of step.blanks) {
      if (!Object.prototype.hasOwnProperty.call(coeffs, blank.id)) continue;
      const norm = normalizeMathExpression(answersByBlankId[blank.id] ?? '');
      const num = parseNumericLiteral(norm);
      const okNum = num !== null && (!integerOnly || Number.isInteger(num));
      if (okNum && num !== null) {
        parsedByBlank[blank.id] = num;
      } else {
        allValidNumbers = false;
      }
    }

    if (allValidNumbers) {
      let sum = 0;
      for (const [bid, coeff] of Object.entries(coeffs)) {
        sum += coeff * (parsedByBlank[bid] ?? 0);
      }
      const relationOk = Math.abs(sum - rhs) < 1e-9;
      for (const blank of step.blanks) {
        if (!Object.prototype.hasOwnProperty.call(coeffs, blank.id)) continue;
        let ok = relationOk;
        if (ok && blank.numericRange) {
          const num = parsedByBlank[blank.id];
          const { min, max, minExclusive, maxExclusive, integerOnly: blankInt } = blank.numericRange;
          const intOk = !blankInt || Number.isInteger(num);
          const minOk = min === undefined || (minExclusive ? num > min : num >= min - 1e-12);
          const maxOk = max === undefined || (maxExclusive ? num < max : num <= max + 1e-12);
          ok = intOk && minOk && maxOk;
        }
        blankResults[blank.id] = ok;
      }
      if (
        Object.keys(blankResults).length === step.blanks.length &&
        Object.values(blankResults).every(Boolean)
      ) {
        return { passed: true, blankResults, firstWrongBlankId: null };
      }
    }
  }

  for (const blank of step.blanks) {
    if (blankResults[blank.id] === true) continue;
    const raw = (answersByBlankId[blank.id] ?? '').trim();
    let ok: boolean;
    if (step.inputMode === 'tokens') {
      ok = Boolean(raw && blank.acceptedTokenIds?.includes(raw));
    } else {
      const norm = normalizeMathExpression(raw);
      const accepted = (blank.acceptedExpressions || []).map(normalizeMathExpression);
      ok = Boolean(norm && accepted.includes(norm));
      if (!ok && blank.numericRange && norm) {
        const num = parseNumericLiteral(norm);
        if (num !== null && (!blank.numericRange.integerOnly || Number.isInteger(num))) {
          const { min, max, minExclusive, maxExclusive } = blank.numericRange;
          const minOk =
            min === undefined || (minExclusive ? num > min : num >= min - 1e-12);
          const maxOk =
            max === undefined || (maxExclusive ? num < max : num <= max + 1e-12);
          ok = minOk && maxOk;
        }
      }
      // If a linearRelation governs this blank, canonical acceptedExpressions only pass when the relation holds
      if (
        ok &&
        step.linearRelation &&
        Object.prototype.hasOwnProperty.call(step.linearRelation.coeffs, blank.id) &&
        blankResults[blank.id] === false
      ) {
        ok = false;
      }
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

/**
 * Escalates the Faded Proof Ladder (`scaffolded -> faded -> blank_page`) after a clean solve.
 * Clean = 0 mistakes, 0 hints used, and no self-rated "again" steps.
 */
export function computeRecommendedGuidedTier(params: {
  currentTier: GuidedProofTier;
  correct: boolean;
  effectiveHintsUsed: number;
}): GuidedProofTier {
  const { currentTier, correct, effectiveHintsUsed } = params;
  if (!correct || effectiveHintsUsed > 0) return currentTier;
  if (currentTier === 'scaffolded') return 'faded';
  if (currentTier === 'faded') return 'blank_page';
  return 'blank_page';
}
