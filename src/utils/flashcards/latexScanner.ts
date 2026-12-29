export type ClozeCategory = 'quantifier' | 'precondition' | 'connective' | 'relation';

export interface ClozeTextSegment {
  kind: 'text';
  latex: string;
}

export interface ClozeBlankSegment {
  kind: 'blank';
  id: string;
  answer: string;
  category: ClozeCategory;
}

export type ClozeSegment = ClozeTextSegment | ClozeBlankSegment;

export interface ClozeChip {
  id: string;
  latex: string;
}

export interface ClozeDrill {
  segments: ClozeSegment[];
  blanks: ClozeBlankSegment[];
  chips: ClozeChip[];
  hasQuantifierOrder: boolean;
}

export interface RawCandidate {
  start: number;
  end: number;
  latex: string;
  category: ClozeCategory;
  priority: number;
}

export function normalizeLatexChip(latex: string): string {
  return latex.replace(/\s+/g, ' ').trim();
}

/**
 * Computes a boolean mask of indices in `latex` that are at brace depth 0
 * and outside `\left ... \right` pairs, `\begin{...} ... \end{...}` environments,
 * and (optionally) `(...)` parenthesized groups.
 */
export function computeSafeTopLevelMask(latex: string, trackParens: boolean = false): boolean[] {
  const safe = new Array<boolean>(latex.length).fill(false);
  let braceDepth = 0;
  let leftRightDepth = 0;
  let envDepth = 0;
  let parenDepth = 0;
  let i = 0;

  const isSafeNow = () =>
    braceDepth === 0 && leftRightDepth === 0 && envDepth === 0 && (!trackParens || parenDepth === 0);

  while (i < latex.length) {
    const ch = latex[i];

    // Escaped character or LaTeX command
    if (ch === '\\') {
      // Atomic double-backslash `\\` (line break) so `\\{` is not misread as `\` + `\{`
      if (latex[i + 1] === '\\') {
        safe[i] = false;
        if (i + 1 < latex.length) safe[i + 1] = false;
        i += 2;
        continue;
      }
      if (latex.startsWith('\\begin{', i)) {
        const closeBrace = latex.indexOf('}', i + 7);
        envDepth++;
        const endPos = closeBrace !== -1 ? closeBrace + 1 : i + 7;
        for (let k = i; k < Math.min(endPos, latex.length); k++) safe[k] = false;
        i = endPos;
        continue;
      }
      if (latex.startsWith('\\end{', i)) {
        const closeBrace = latex.indexOf('}', i + 5);
        envDepth = Math.max(0, envDepth - 1);
        const endPos = closeBrace !== -1 ? closeBrace + 1 : i + 5;
        for (let k = i; k < Math.min(endPos, latex.length); k++) safe[k] = false;
        i = endPos;
        continue;
      }
      if (latex.startsWith('\\left', i) && !/[a-zA-Z]/.test(latex[i + 5] || '')) {
        leftRightDepth++;
        for (let k = i; k < Math.min(i + 5, latex.length); k++) safe[k] = false;
        i += 5;
        continue;
      }
      if (latex.startsWith('\\right', i) && !/[a-zA-Z]/.test(latex[i + 6] || '')) {
        leftRightDepth = Math.max(0, leftRightDepth - 1);
        for (let k = i; k < Math.min(i + 6, latex.length); k++) safe[k] = false;
        i += 6;
        continue;
      }
      if (latex[i + 1] === '{' || latex[i + 1] === '}') {
        const ok = isSafeNow();
        safe[i] = ok;
        if (i + 1 < latex.length) safe[i + 1] = ok;
        i += 2;
        continue;
      }
      safe[i] = isSafeNow();
      i++;
      continue;
    }

    if (ch === '{') {
      braceDepth++;
      safe[i] = false;
      i++;
      continue;
    }

    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      safe[i] = false;
      i++;
      continue;
    }

    if (trackParens && ch === '(') {
      // Do not treat half-open intervals `(a; b]` as unclosed parentheses
      const rest = latex.slice(i + 1, Math.min(latex.length, i + 40));
      const nextCloseParen = rest.indexOf(')');
      const nextCloseBracket = rest.indexOf(']');
      const isHalfOpenInterval =
        nextCloseBracket !== -1 &&
        (nextCloseParen === -1 || nextCloseBracket < nextCloseParen) &&
        rest.slice(0, nextCloseBracket).includes(';');
      if (!isHalfOpenInterval) {
        parenDepth++;
      }
      safe[i] = false;
      i++;
      continue;
    }

    if (trackParens && ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      safe[i] = false;
      i++;
      continue;
    }

    safe[i] = isSafeNow();
    i++;
  }

  return safe;
}

/**
 * Checks that a candidate span starts and ends at top-level safe positions
 * and has balanced braces, `\left`/`\right`, and `\begin`/`\end` environments inside it.
 */
export function isSpanSafe(latex: string, start: number, end: number, safeMask: boolean[]): boolean {
  if (start < 0 || end > latex.length || start >= end) return false;
  if (!safeMask[start]) return false;

  let braceDepth = 0;
  let leftRightDepth = 0;
  let envDepth = 0;
  for (let i = start; i < end; i++) {
    if (latex[i] === '\\') {
      if (latex[i + 1] === '\\' || latex[i + 1] === '{' || latex[i + 1] === '}') {
        i++;
        continue;
      }
      if (latex.startsWith('\\begin{', i)) {
        const closeBrace = latex.indexOf('}', i + 7);
        envDepth++;
        i = closeBrace !== -1 ? closeBrace : i + 6;
        continue;
      }
      if (latex.startsWith('\\end{', i)) {
        const closeBrace = latex.indexOf('}', i + 5);
        envDepth--;
        if (envDepth < 0) return false;
        i = closeBrace !== -1 ? closeBrace : i + 4;
        continue;
      }
      if (latex.startsWith('\\left', i) && !/[a-zA-Z]/.test(latex[i + 5] || '')) {
        leftRightDepth++;
        i += 4;
        continue;
      }
      if (latex.startsWith('\\right', i) && !/[a-zA-Z]/.test(latex[i + 6] || '')) {
        leftRightDepth--;
        if (leftRightDepth < 0) return false;
        i += 5;
        continue;
      }
      continue;
    }
    if (latex[i] === '{') braceDepth++;
    else if (latex[i] === '}') braceDepth--;
    if (braceDepth < 0 || leftRightDepth < 0 || envDepth < 0) return false;
  }

  return braceDepth === 0 && leftRightDepth === 0 && envDepth === 0;
}

/**
 * Scans forward from the end of a quantifier command (`\forall`, `\exists!`, `\exists`, `\nexists`)
 * to capture its bound variable + domain/inequality (e.g., `\forall \varepsilon > 0`, `\exists n_0 \in \mathbb{N}`).
 */
export function scanQuantifierEnd(latex: string, afterCmd: number): number {
  let i = afterCmd;
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  const maxEnd = Math.min(latex.length, afterCmd + 64);

  while (i < maxEnd) {
    const ch = latex[i];
    if (ch === '\\') {
      if (latex[i + 1] === '\\') {
        if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) break;
        i += 2;
        continue;
      }
      if (latex[i + 1] === '{' || latex[i + 1] === '}') {
        i += 2;
        continue;
      }
      if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
        // Stop at spacing/separator/connective/next-quantifier commands
        const rest = latex.slice(i);
        if (
          /^\\(?:forall|exists|nexists|implies|iff|wedge|vee|quad|qquad|text|begin|end)\b/.test(rest) ||
          /^\\[;,:]/.test(rest)
        ) {
          break;
        }
      }
      // Consume command name
      i++;
      while (i < maxEnd && /[a-zA-Z]/.test(latex[i])) i++;
      continue;
    }

    if (ch === '{') {
      braceDepth++;
      i++;
      continue;
    }
    if (ch === '}') {
      if (braceDepth === 0) break;
      braceDepth--;
      i++;
      continue;
    }

    if (braceDepth === 0) {
      if (ch === '[') {
        bracketDepth++;
        i++;
        continue;
      }
      if (ch === ']') {
        if (bracketDepth === 0) break;
        bracketDepth--;
        i++;
        continue;
      }
      if (ch === '(') {
        // Allow `(...)` when it is an interval or domain argument right after `\in`, a set/operator, or already inside delimiters
        const before = latex.slice(afterCmd, i).trimEnd();
        const isDomainArg =
          parenDepth > 0 ||
          bracketDepth > 0 ||
          /\\in$/.test(before) ||
          /(?:\\(?:operatorname|mathrm)\{[A-Za-z0-9_]+\}|[A-Za-z0-9_}\]])$/.test(before);
        if (isDomainArg) {
          parenDepth++;
          i++;
          continue;
        }
        break;
      }
      if (ch === ')') {
        if (parenDepth === 0) break;
        parenDepth--;
        i++;
        continue;
      }

      if (parenDepth === 0 && bracketDepth === 0) {
        if (ch === ':' || ch === ';') {
          break;
        }
        if (ch === ',') {
          // Allow `\forall x, y \in \mathbb{R}` where comma is followed by a short variable list
          const afterComma = latex.slice(i + 1);
          if (/^\s*[a-zA-Z](?:_[0-9a-zA-Z]+)?\s*(?:\\in|,)/.test(afterComma)) {
            i++;
            continue;
          }
          break;
        }
      }
    }
    i++;
  }

  let end = i;
  // Trim trailing whitespace or dangling `\in` if the domain exceeded maxEnd or was truncated
  let slice = latex.slice(afterCmd, end).trimEnd();
  if (/\\in$/.test(slice)) {
    slice = slice.replace(/\\in$/, '').trimEnd();
  }
  // Ensure balanced `()` and `[]` so we never emit broken LaTeX chips
  let pBal = 0;
  let bBal = 0;
  for (let k = 0; k < slice.length; k++) {
    if (slice[k] === '(') pBal++;
    else if (slice[k] === ')') pBal--;
    else if (slice[k] === '[') bBal++;
    else if (slice[k] === ']') bBal--;
  }
  if (pBal !== 0 || bBal !== 0) {
    // Strip back to before the first unclosed opener
    const firstOpen = Math.min(
      pBal > 0 ? slice.indexOf('(') : slice.length,
      bBal > 0 ? slice.indexOf('[') : slice.length
    );
    slice = slice.slice(0, firstOpen).replace(/\\in\s*$/, '').trimEnd();
  }
  end = afterCmd + slice.length;
  return end;
}

export function extractCandidates(latex: string): RawCandidate[] {
  const safeMask = computeSafeTopLevelMask(latex);
  const candidates: RawCandidate[] = [];

  // 1. Quantifier phrases (highest pedagogical priority)
  const quantRegex = /\\(?:forall|exists!|exists|nexists)(?![a-zA-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = quantRegex.exec(latex)) !== null) {
    const start = m.index;
    const afterCmd = start + m[0].length;
    const end = scanQuantifierEnd(latex, afterCmd);
    const snippet = latex.slice(start, end).trim();
    const trimmedEnd = start + snippet.length;
    // Require at least a bound variable after the quantifier
    if (trimmedEnd > afterCmd && isSpanSafe(latex, start, trimmedEnd, safeMask)) {
      candidates.push({
        start,
        end: trimmedEnd,
        latex: snippet,
        category: 'quantifier',
        priority: 100
      });
    }
  }

  // 2. Preconditions (e.g., \emptyset \neq M, \emptyset \ne A)
  const precondRegex = /\\emptyset\s*\\(?:neq|ne)\s*[A-Za-z](?:_[0-9a-zA-Z]+)?/g;
  while ((m = precondRegex.exec(latex)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isSpanSafe(latex, start, end, safeMask)) {
      candidates.push({
        start,
        end,
        latex: m[0].trim(),
        category: 'precondition',
        priority: 85
      });
    }
  }

  // 3. Logical connectives
  const connRegex = /\\(?:implies|iff|wedge|vee)(?![a-zA-Z])/g;
  while ((m = connRegex.exec(latex)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isSpanSafe(latex, start, end, safeMask)) {
      candidates.push({
        start,
        end,
        latex: m[0],
        category: 'connective',
        priority: 70
      });
    }
  }

  // 4. Key mathematical relations
  const relRegex = /\\(?:le|leq|ge|geq|neq|ne|preceq|succeq|subset|subseteq|notin|in)(?![a-zA-Z])/g;
  while ((m = relRegex.exec(latex)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isSpanSafe(latex, start, end, safeMask)) {
      candidates.push({
        start,
        end,
        latex: m[0],
        category: 'relation',
        priority: 50
      });
    }
  }

  // 5. Bare strict inequalities < and > at top level
  for (let i = 0; i < latex.length; i++) {
    if (!safeMask[i]) continue;
    if (latex[i] === '<' || latex[i] === '>') {
      candidates.push({
        start: i,
        end: i + 1,
        latex: latex[i],
        category: 'relation',
        priority: 45
      });
    }
  }

  return candidates;
}
