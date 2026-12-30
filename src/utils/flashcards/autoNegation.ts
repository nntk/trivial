import { computeSafeTopLevelMask } from './latexScanner';

const PROSE_QUANTIFIER_RE =
  /\b(?:unendlich|endlich|fast alle|alle|jedes|jeden|mindestens|h[oö]chstens|infinitely|finitely|almost all|for all|some)\b/i;

function negateSimplePredicate(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '\\neg(\\dots)';

  // Track parentheses so we never split `P \implies Q` inside `(...)`
  const safeMask = computeSafeTopLevelMask(trimmed, true);
  const impRegex = /\\implies(?![a-zA-Z])/g;
  let impMatch: RegExpExecArray | null;
  while ((impMatch = impRegex.exec(trimmed)) !== null) {
    if (safeMask[impMatch.index]) {
      const lhs = trimmed.slice(0, impMatch.index).trim();
      const rhs = trimmed.slice(impMatch.index + impMatch[0].length).trim();
      if (lhs && rhs) {
        const needsParens = /\\(?:vee|lor|iff|Leftrightarrow|implies|Rightarrow)(?![a-zA-Z])/.test(lhs);
        const safeLhs = needsParens ? `\\bigl(${lhs}\\bigr)` : lhs;
        return `${safeLhs} \\;\\wedge\\; ${negateSimplePredicate(rhs)}`;
      }
    }
  }

  // Only flip a single comparison operator when no nested quantifiers, connectives,
  // or prose quantifiers (e.g. "für unendlich viele n") are present.
  const hasComplexLogic =
    /\\(?:forall|exists|nexists|wedge|land|vee|lor|neg|lnot|iff|Leftrightarrow|implies|Rightarrow)(?![a-zA-Z])/.test(
      trimmed
    ) || PROSE_QUANTIFIER_RE.test(trimmed);

  if (!hasComplexLogic) {
    const relFlips: Array<[RegExp, string]> = [
      [/\\le(?![a-zA-Z])/g, '>'],
      [/\\leq(?![a-zA-Z])/g, '>'],
      [/\\ge(?![a-zA-Z])/g, '<'],
      [/\\geq(?![a-zA-Z])/g, '<'],
      [/\\neq(?![a-zA-Z])/g, '='],
      [/\\ne(?![a-zA-Z])/g, '='],
      [/</g, '\\ge'],
      [/>/g, '\\le']
    ];

    let foundOp: { index: number; len: number; replacement: string } | null = null;
    let opCount = 0;

    for (const [rx, rep] of relFlips) {
      rx.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(trimmed)) !== null) {
        if (safeMask[m.index]) {
          opCount++;
          foundOp = { index: m.index, len: m[0].length, replacement: rep };
        }
      }
    }

    if (opCount === 1 && foundOp) {
      return (
        trimmed.slice(0, foundOp.index) +
        foundOp.replacement +
        trimmed.slice(foundOp.index + foundOp.len)
      );
    }
  }

  return `\\neg\\bigl(${trimmed}\\bigr)`;
}

/**
 * Mechanically derives a formal negation for quantifier-headed formulas
 * as a fallback when a card does not yet have a curated `operational.formalNegationLatex`.
 */
export function deriveAutoFormalNegation(formulaLatex: string | undefined): string | null {
  if (!formulaLatex || !formulaLatex.trim()) return null;

  // If the formula is a single `LHS \iff RHS`, negate the RHS; reject chained `\iff`
  let target = formulaLatex.trim();
  const safeRoot = computeSafeTopLevelMask(target, true);
  const iffRegex = /\\iff(?![a-zA-Z])/g;
  const iffMatches: RegExpExecArray[] = [];
  let iffMatch: RegExpExecArray | null;
  while ((iffMatch = iffRegex.exec(target)) !== null) {
    if (safeRoot[iffMatch.index]) {
      iffMatches.push(iffMatch);
    }
  }
  if (iffMatches.length > 1) return null;
  if (iffMatches.length === 1) {
    const rhs = target.slice(iffMatches[0].index + iffMatches[0][0].length).trim();
    if (/^\\(?:forall|exists|nexists)/.test(rhs)) {
      target = rhs;
    } else {
      return null;
    }
  }

  // Must start with a quantifier
  if (!/^\\(?:forall|exists|nexists)/.test(target)) return null;

  // Find the colon `:` separating quantifier prefix from body at top level,
  // skipping function-type annotations such as `\exists \phi : A \to B`.
  const safeTarget = computeSafeTopLevelMask(target, true);
  const colonIndices: number[] = [];
  for (let i = 0; i < target.length; i++) {
    if (safeTarget[i] && target[i] === ':') {
      // Skip `:=` definition colons
      if (target[i + 1] === '=') continue;
      colonIndices.push(i);
    }
  }
  if (colonIndices.length === 0) return null;

  const isFunctionTypeColon = (idx: number): boolean => {
    const after = target.slice(idx + 1, idx + 45);
    return /^[\s\\,;]*[^\s:=]+[\s\\,;]*\\(?:to|rightarrow|longrightarrow|mapsto)(?![a-zA-Z])/.test(
      after
    );
  };

  let colonIdx = -1;
  for (const idx of colonIndices) {
    if (!isFunctionTypeColon(idx)) {
      colonIdx = idx;
      break;
    }
  }
  if (colonIdx === -1) return null;

  const prefix = target.slice(0, colonIdx).trim();
  const body = target
    .slice(colonIdx + 1)
    .replace(/^(?:\s|\\[,;:])+/, '')
    .trim();
  if (!prefix || !body) return null;

  // Reject formulas with trailing non-predicate commentary or trailing quantifiers (`\quad \forall ...`)
  if (/[;,]\s*\\q?quad\b/.test(body) || /\\q?quad\s*\\(?:forall|exists)\b/.test(body)) return null;

  // Reject when `body` contains an implicitly universally quantified variable (in an antecedent
  // `P \implies Q` or as an unbound single-letter argument like `f(x)`) not bound in `prefix`,
  // since mechanical negation would drop `\exists x` and leave free variables.
  const strippedPrefix = prefix.replace(/\\[a-zA-Z]+/g, ' ');
  const bodyMask = computeSafeTopLevelMask(body, true);
  const impRe = /\\implies(?![a-zA-Z])/g;
  let impM: RegExpExecArray | null;
  while ((impM = impRe.exec(body)) !== null) {
    if (!bodyMask[impM.index]) continue;
    const lhs = body.slice(0, impM.index);
    const strippedLhs = lhs.replace(/\\[a-zA-Z]+/g, ' ');
    const lhsVars = strippedLhs.match(/\b[a-z]\b/g) || [];
    for (const v of lhsVars) {
      if (!new RegExp(`\\b${v}\\b`).test(strippedPrefix)) {
        return null;
      }
    }
    break;
  }
  const argVarMatches = body.matchAll(/[a-zA-Z]\(\s*([a-z])\s*\)/g);
  for (const am of argVarMatches) {
    const v = am[1];
    if (!new RegExp(`\\b${v}\\b`).test(strippedPrefix)) {
      return null;
    }
  }

  // \exists! ("there exists a unique") cannot be negated by a simple quantifier flip
  // (its negation is "none exist OR at least two exist") — require a curated negation.
  if (/\\exists!(?![a-zA-Z])/.test(prefix)) return null;

  // \nexists ("there does not exist") already carries a negation in the quantifier.
  if (/\\nexists(?![a-zA-Z])/.test(prefix)) {
    const onlyNexists = !/\\(?:forall|exists)(?![a-zA-Z])/.test(prefix);
    if (!onlyNexists) return null;
    const unnegatedPrefix = prefix.replace(/\\nexists(?![a-zA-Z])/g, '\\exists');
    return `${unnegatedPrefix}:\\; ${body}`;
  }

  const flippedPrefix = prefix.replace(
    /\\(?:forall|exists)(?![a-zA-Z])/g,
    (tok) => {
      if (tok === '\\forall') return '\\exists';
      if (tok === '\\exists') return '\\forall';
      return tok;
    }
  );

  return `${flippedPrefix}:\\; ${negateSimplePredicate(body)}`;
}
