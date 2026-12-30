/**
 * Shared Lean 4 static verification gates for `factory/verify_lean.ts` and `tools/validate/checks.ts`.
 * Pure Node.js 22 native TypeScript (zero extra dependencies).
 */

export const ALLOWED_LEAN_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
export const VALID_THM_RE = /^[A-Za-z_][A-Za-z0-9_'.]*$/;

export const BANNED_LEAN_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ['sorry / sorryAx / admit', /\b(?:sorry|sorryAx|admit)\b/],
  ['native_decide', /\bnative_decide\b/],
  ['unsafe declaration', /\bunsafe\b/],
  [
    'custom axiom',
    /(?:^|;|\bin\b)\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|local|scoped|noncomputable)\s+)*axiom\b/m
  ],
  [
    'disallowed set_option override',
    /\bset_option\s+(?!maxHeartbeats\b|maxRecDepth\b|pp\.)/
  ],
  ['#eval command', /(?:^|;|\bin\b)\s*#eval\b/m],
  [
    'implemented_by / extern attribute',
    /(?:@|attribute\s+)\[(?:[^\]]*\b)?(?:implemented_by|extern)\b/
  ],
  [
    'metaprogramming / compile-time exec',
    /(?:^|;|\bin\b)\s*(?:(?:private|protected|local|scoped)\s+)*(?:elab|elab_rules|macro|macro_rules|syntax|declare_syntax_cat|notation|infix|infixl|infixr|prefix|postfix|initialize|builtin_initialize|run_cmd)\b/m
  ],
  [
    'trivial True theorem',
    /\b(?:theorem|lemma)\s+[A-Za-z_][A-Za-z0-9_'.]*[\s\S]*?:\s*True\s*:=/m
  ]
];

/**
 * Strips `-- ...` line comments and nested `/- ... -/` block comments while accurately
 * skipping standard `"..."` strings, Lean 4 raw strings `r#"..."#`, and char literals
 * so string contents can never open/close fake block comments.
 * String bodies are replaced with empty quotes `""` (preserving newlines) so banned
 * keywords inside string literals do not false-positive either.
 */
export function stripLeanComments(source: string): string {
  const out: string[] = [];
  let i = 0;
  const n = source.length;
  let depth = 0;

  while (i < n) {
    const ch = source[i];
    const nxt = i + 1 < n ? source[i + 1] : '';

    if (depth > 0) {
      if (ch === '/' && nxt === '-') {
        depth += 1;
        i += 2;
      } else if (ch === '-' && nxt === '/') {
        depth -= 1;
        i += 2;
      } else {
        if (ch === '\n') out.push('\n');
        i += 1;
      }
      continue;
    }

    // Lean 4 raw string literal: r#"..."# (with 1 or more `#`)
    if (ch === 'r' && nxt === '#') {
      let hashCount = 0;
      let j = i + 1;
      while (j < n && source[j] === '#') {
        hashCount += 1;
        j += 1;
      }
      if (j < n && source[j] === '"') {
        out.push('""');
        j += 1;
        const closeSeq = '"' + '#'.repeat(hashCount);
        const closeIdx = source.indexOf(closeSeq, j);
        if (closeIdx === -1) {
          // Unterminated raw string: preserve newlines to EOF
          for (let k = j; k < n; k++) {
            if (source[k] === '\n') out.push('\n');
          }
          break;
        }
        for (let k = j; k < closeIdx; k++) {
          if (source[k] === '\n') out.push('\n');
        }
        i = closeIdx + closeSeq.length;
        continue;
      }
    }

    // Standard string literal "..."
    if (ch === '"') {
      out.push('""');
      i += 1;
      while (i < n) {
        if (source[i] === '\\' && i + 1 < n) {
          if (source[i + 1] === '\n') out.push('\n');
          i += 2;
          continue;
        }
        if (source[i] === '"') {
          i += 1;
          break;
        }
        if (source[i] === '\n') out.push('\n');
        i += 1;
      }
      continue;
    }

    // Char literal 'a' or '\n'
    if (ch === "'" && i + 2 < n) {
      if (nxt === '\\' && i + 3 < n && source[i + 3] === "'") {
        out.push(source.slice(i, i + 4));
        i += 4;
        continue;
      }
      if (nxt !== "'" && nxt !== '\n' && source[i + 2] === "'") {
        out.push(source.slice(i, i + 3));
        i += 3;
        continue;
      }
    }

    // Line comment
    if (ch === '-' && nxt === '-') {
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }

    // Nested block comment
    if (ch === '/' && nxt === '-') {
      depth = 1;
      i += 2;
      continue;
    }

    out.push(ch);
    i += 1;
  }

  return out.join('');
}

export function findBannedLeanConstructs(source: string): string[] {
  const stripped = stripLeanComments(source);
  const hits: string[] = [];
  for (const [label, pat] of BANNED_LEAN_PATTERNS) {
    if (pat.test(stripped)) {
      hits.push(label);
    }
  }
  return hits;
}

/**
 * Extracts declared non-private `theorem` / `lemma` names from comment-stripped Lean 4 source,
 * handling multi-part `namespace A.B`, `noncomputable section`, and `open ... in theorem`.
 */
export function detectTheoremNames(strippedSource: string): string[] {
  const scopeStack: Array<['namespace' | 'section', string | null]> = [];
  const found: string[] = [];

  for (const line of strippedSource.split(/\r?\n/)) {
    const mNs = /^\s*namespace\s+([A-Za-z_][A-Za-z0-9_'.]*)/.exec(line);
    if (mNs) {
      for (const part of mNs[1].split('.')) {
        scopeStack.push(['namespace', part]);
      }
      continue;
    }
    const mSec =
      /^\s*(?:noncomputable\s+)?section(?:\s+([A-Za-z_][A-Za-z0-9_'.]*))?\s*$/.exec(line);
    if (mSec) {
      scopeStack.push(['section', mSec[1] ?? null]);
      continue;
    }
    const mEnd = /^\s*end(?:\s+([A-Za-z_][A-Za-z0-9_'.]*))?\s*$/.exec(line);
    if (mEnd && scopeStack.length > 0) {
      const endParts = mEnd[1] ? mEnd[1].split('.').length : 1;
      for (let p = 0; p < endParts && scopeStack.length > 0; p++) {
        scopeStack.pop();
      }
      continue;
    }
    const mThm =
      /^\s*(?:open\s+[^\n]*?\bin\s+)?(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|noncomputable)\s+)*(?:theorem|lemma)\s+([A-Za-z_][A-Za-z0-9_'.]*)/.exec(
        line
      );
    if (mThm) {
      const isPrivate = /\bprivate\s+(?:(?:protected|noncomputable)\s+)*(?:theorem|lemma)\b/.test(
        line
      );
      if (isPrivate) continue;
      const nsParts = scopeStack
        .filter(([kind, n]) => kind === 'namespace' && Boolean(n))
        .map(([, n]) => n as string);
      const full = nsParts.length > 0 ? [...nsParts, mThm[1]].join('.') : mThm[1];
      if (!found.includes(full)) found.push(full);
    }
  }
  return found;
}
