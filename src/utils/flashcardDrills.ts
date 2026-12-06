import type { Locale, MathCard } from '../types';
import { getCardText } from './helpers';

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

export interface ReverseChoiceOption {
  cardId: string;
  title: string;
  chapterRef: string;
  isCorrect: boolean;
}

export interface MathToolbarSymbol {
  label: string;
  insert: string;
  title: string;
}

export const SCRATCHPAD_MATH_SYMBOLS: MathToolbarSymbol[] = [
  { label: '∀', insert: '\\forall ', title: 'For all (\\forall)' },
  { label: '∃', insert: '\\exists ', title: 'Exists (\\exists)' },
  { label: '∃!', insert: '\\exists! ', title: 'Unique existence (\\exists!)' },
  { label: '∈', insert: '\\in ', title: 'Element of (\\in)' },
  { label: '∉', insert: '\\notin ', title: 'Not element of (\\notin)' },
  { label: '⊂', insert: '\\subset ', title: 'Subset (\\subset)' },
  { label: '⇒', insert: '\\implies ', title: 'Implies (\\implies)' },
  { label: '⇔', insert: '\\iff ', title: 'If and only if (\\iff)' },
  { label: '∧', insert: '\\wedge ', title: 'Logical AND (\\wedge)' },
  { label: '∨', insert: '\\vee ', title: 'Logical OR (\\vee)' },
  { label: '≤', insert: '\\le ', title: 'Less than or equal (\\le)' },
  { label: '≥', insert: '\\ge ', title: 'Greater than or equal (\\ge)' },
  { label: '≠', insert: '\\neq ', title: 'Not equal (\\neq)' },
  { label: 'ε', insert: '\\varepsilon ', title: 'Epsilon (\\varepsilon)' },
  { label: 'δ', insert: '\\delta ', title: 'Delta (\\delta)' },
  { label: 'ℕ', insert: '\\mathbb{N}', title: 'Natural numbers (\\mathbb{N})' },
  { label: 'ℝ', insert: '\\mathbb{R}', title: 'Real numbers (\\mathbb{R})' },
  { label: '∅', insert: '\\emptyset', title: 'Empty set (\\emptyset)' }
];

interface RawCandidate {
  start: number;
  end: number;
  latex: string;
  category: ClozeCategory;
  priority: number;
}

/** Deterministic string hash for stable shuffling across re-renders. */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(items: T[], seed: string): T[] {
  const out = [...items];
  let state = hashString(seed) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function normalizeLatexChip(latex: string): string {
  return latex.replace(/\s+/g, ' ').trim();
}

/**
 * Computes a boolean mask of indices in `latex` that are at brace depth 0
 * and outside `\left ... \right` pairs, `\begin{...} ... \end{...}` environments,
 * and (optionally) `(...)` parenthesized groups.
 */
function computeSafeTopLevelMask(latex: string, trackParens: boolean = false): boolean[] {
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
      parenDepth++;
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
function isSpanSafe(latex: string, start: number, end: number, safeMask: boolean[]): boolean {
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
function scanQuantifierEnd(latex: string, afterCmd: number): number {
  let i = afterCmd;
  let braceDepth = 0;
  const maxEnd = Math.min(latex.length, afterCmd + 40);

  while (i < maxEnd) {
    const ch = latex[i];
    if (ch === '\\') {
      if (latex[i + 1] === '\\') {
        if (braceDepth === 0) break;
        i += 2;
        continue;
      }
      if (latex[i + 1] === '{' || latex[i + 1] === '}') {
        i += 2;
        continue;
      }
      if (braceDepth === 0) {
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
      if (ch === ':' || ch === ';' || ch === ')' || ch === ']' || ch === '(') {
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
    i++;
  }

  // Trim trailing whitespace
  while (i > afterCmd && /\s/.test(latex[i - 1])) i--;
  return i;
}

function extractCandidates(latex: string): RawCandidate[] {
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

function generateDistractorsForBlank(blank: ClozeBlankSegment): string[] {
  const ans = blank.answer;

  if (blank.category === 'quantifier') {
    if (ans.startsWith('\\forall')) {
      return [ans.replace(/^\\forall/, '\\exists')];
    }
    if (ans.startsWith('\\exists!')) {
      return [ans.replace(/^\\exists!/, '\\exists'), ans.replace(/^\\exists!/, '\\forall')];
    }
    if (ans.startsWith('\\exists')) {
      return [ans.replace(/^\\exists/, '\\forall')];
    }
    if (ans.startsWith('\\nexists')) {
      return [ans.replace(/^\\nexists/, '\\exists')];
    }
  }

  if (blank.category === 'precondition') {
    const varMatch = /[A-Za-z](?:_[0-9a-zA-Z]+)?$/.exec(ans);
    if (varMatch) {
      return [`${varMatch[0]} = \\emptyset`];
    }
  }

  const map: Record<string, string[]> = {
    '\\implies': ['\\iff', '\\impliedby'],
    '\\iff': ['\\implies'],
    '\\wedge': ['\\vee'],
    '\\vee': ['\\wedge'],
    '\\le': ['<', '\\ge'],
    '\\leq': ['<', '\\geq'],
    '\\ge': ['>', '\\le'],
    '\\geq': ['>', '\\leq'],
    '<': ['\\le', '>'],
    '>': ['\\ge', '<'],
    '\\neq': ['='],
    '\\ne': ['='],
    '\\preceq': ['\\prec', '\\succeq'],
    '\\succeq': ['\\succ', '\\preceq'],
    '\\subset': ['\\supset', '\\in'],
    '\\subseteq': ['\\supseteq', '\\in'],
    '\\in': ['\\notin', '\\subset'],
    '\\notin': ['\\in']
  };

  return map[ans] || [];
}

/**
 * Builds an interactive cloze & quantifier-order drill from a card's `formulaLatex`.
 * Returns `null` if the card has no `formulaLatex` or no safely maskable tokens.
 */
export function buildClozeDrill(
  cardId: string,
  formulaLatex: string | undefined,
  streak = 0
): ClozeDrill | null {
  if (!formulaLatex || !formulaLatex.trim()) return null;

  const candidates = extractCandidates(formulaLatex);
  if (candidates.length === 0) return null;

  // Progressive difficulty based on recall streak
  const targetBlanks = streak >= 3 ? 4 : streak === 2 ? 3 : 2;

  // Sort by priority desc, then earlier position asc
  const ranked = [...candidates].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.start - b.start;
  });

  const selected: RawCandidate[] = [];
  const overlaps = (a: RawCandidate, b: RawCandidate) => a.start < b.end && b.start < a.end;

  for (const cand of ranked) {
    if (selected.length >= targetBlanks) break;
    if (selected.some((s) => overlaps(s, cand))) continue;
    selected.push(cand);
  }

  if (selected.length === 0) return null;

  // Sort selected blanks by source order
  selected.sort((a, b) => a.start - b.start);

  const segments: ClozeSegment[] = [];
  const blanks: ClozeBlankSegment[] = [];
  let cursor = 0;

  selected.forEach((cand, idx) => {
    if (cand.start > cursor) {
      segments.push({ kind: 'text', latex: formulaLatex.slice(cursor, cand.start) });
    }
    const blank: ClozeBlankSegment = {
      kind: 'blank',
      id: `blank_${idx}`,
      answer: cand.latex,
      category: cand.category
    };
    segments.push(blank);
    blanks.push(blank);
    cursor = cand.end;
  });

  if (cursor < formulaLatex.length) {
    segments.push({ kind: 'text', latex: formulaLatex.slice(cursor) });
  }

  // Build chip bank: all correct answers + up to 2 deduplicated distractors
  const chipLatexList: string[] = [];
  const seenNormalized = new Set<string>();

  for (const blank of blanks) {
    const norm = normalizeLatexChip(blank.answer);
    if (!seenNormalized.has(norm)) {
      seenNormalized.add(norm);
      chipLatexList.push(blank.answer);
    }
  }

  let distractorsAdded = 0;
  const maxDistractors = Math.max(2, Math.min(3, blanks.length));
  for (const blank of blanks) {
    if (distractorsAdded >= maxDistractors) break;
    for (const d of generateDistractorsForBlank(blank)) {
      const norm = normalizeLatexChip(d);
      if (!seenNormalized.has(norm)) {
        seenNormalized.add(norm);
        chipLatexList.push(d);
        distractorsAdded++;
        break;
      }
    }
  }

  const shuffledChips = deterministicShuffle(
    chipLatexList.map((latex, i) => ({ id: `chip_${i}`, latex })),
    `${cardId}:${streak}`
  );

  const quantifierBlankCount = blanks.filter((b) => b.category === 'quantifier').length;

  return {
    segments,
    blanks,
    chips: shuffledChips,
    hasQuantifierOrder: quantifierBlankCount >= 2
  };
}

/**
 * Generates 4 multiple-choice options for Reverse Mode (Formula -> Name).
 */
export function buildReverseChoices(
  targetCard: MathCard,
  allCards: MathCard[],
  locale: Locale
): ReverseChoiceOption[] {
  const targetChapter = targetCard.chapterRef.split(',')[0].trim();

  const eligible = allCards.filter(
    (c) =>
      c.id !== targetCard.id &&
      (c.category === 'axiom' || c.category === 'theorem')
  );

  const sameCatSameChapter = eligible.filter(
    (c) => c.category === targetCard.category && c.chapterRef.split(',')[0].trim() === targetChapter
  );
  const sameCatOtherChapter = eligible.filter(
    (c) => c.category === targetCard.category && c.chapterRef.split(',')[0].trim() !== targetChapter
  );
  const otherCat = eligible.filter((c) => c.category !== targetCard.category);

  const pool = [
    ...deterministicShuffle(sameCatSameChapter, `rev1:${targetCard.id}`),
    ...deterministicShuffle(sameCatOtherChapter, `rev2:${targetCard.id}`),
    ...deterministicShuffle(otherCat, `rev3:${targetCard.id}`)
  ];

  const distractors = pool.slice(0, 3);
  const rawOptions: ReverseChoiceOption[] = [targetCard, ...distractors].map((card) => ({
    cardId: card.id,
    title: getCardText(card, locale).title,
    chapterRef: card.chapterRef,
    isCorrect: card.id === targetCard.id
  }));

  return deterministicShuffle(rawOptions, `revOpt:${targetCard.id}`);
}

const UNICODE_TO_LATEX: Array<[RegExp, string]> = [
  [/∀/g, '\\forall '],
  [/∃!/g, '\\exists! '],
  [/∃/g, '\\exists '],
  [/∈/g, '\\in '],
  [/∉/g, '\\notin '],
  [/⊂/g, '\\subset '],
  [/⇒/g, '\\implies '],
  [/⇔/g, '\\iff '],
  [/∧/g, '\\wedge '],
  [/∨/g, '\\vee '],
  [/≤/g, '\\le '],
  [/≥/g, '\\ge '],
  [/≠/g, '\\neq '],
  [/ε/g, '\\varepsilon '],
  [/δ/g, '\\delta '],
  [/ℕ/g, '\\mathbb{N}'],
  [/ℝ/g, '\\mathbb{R}'],
  [/ℤ/g, '\\mathbb{Z}'],
  [/ℚ/g, '\\mathbb{Q}'],
  [/∅/g, '\\emptyset ']
];

/**
 * Formats user scratchpad text for live KaTeX preview.
 * If the user wrote raw LaTeX or Unicode math without `$...$` delimiters,
 * wraps it in display math so it previews cleanly automatically.
 */
export function formatScratchpadPreview(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('$') || trimmed.includes('\\(') || trimmed.includes('\\[')) {
    return trimmed;
  }

  let converted = trimmed;
  let hasMathSyntax = /[\\^_<>≤≥≠∀∃∈∉⊂⇒⇔∧∨εδℕℝℤℚ∅]/.test(trimmed);
  for (const [pattern, replacement] of UNICODE_TO_LATEX) {
    if (pattern.test(converted)) {
      converted = converted.replace(pattern, replacement);
      hasMathSyntax = true;
    }
  }

  return hasMathSyntax ? `$$${converted}$$` : trimmed;
}

export type MutationKind =
  | 'quantifier_swap'
  | 'quantifier_flip'
  | 'precondition_invert'
  | 'connective_flip'
  | 'relation_shift';

export interface MutationSegment {
  id: string;
  latex: string;
  clickable: boolean;
  isMutated: boolean;
  originalLatex?: string;
}

export interface MutationDrill {
  segments: MutationSegment[];
  isValidStatement: boolean;
  mutatedSegmentIds: string[];
  mutationKind: MutationKind | null;
}

function getQuantifierHead(latex: string): 'forall' | 'exists' | 'exists_unique' | 'nexists' | null {
  if (latex.startsWith('\\forall')) return 'forall';
  if (latex.startsWith('\\exists!')) return 'exists_unique';
  if (latex.startsWith('\\exists')) return 'exists';
  if (latex.startsWith('\\nexists')) return 'nexists';
  return null;
}

function mutateSingleCandidate(
  cand: RawCandidate
): { mutatedLatex: string; kind: MutationKind } | null {
  const s = cand.latex;
  if (cand.category === 'quantifier') {
    if (s.startsWith('\\forall')) {
      return { mutatedLatex: s.replace(/^\\forall/, '\\exists'), kind: 'quantifier_flip' };
    }
    if (s.startsWith('\\exists!')) {
      return { mutatedLatex: s.replace(/^\\exists!/, '\\exists'), kind: 'quantifier_flip' };
    }
    if (s.startsWith('\\exists')) {
      return { mutatedLatex: s.replace(/^\\exists/, '\\forall'), kind: 'quantifier_flip' };
    }
    if (s.startsWith('\\nexists')) {
      return { mutatedLatex: s.replace(/^\\nexists/, '\\exists'), kind: 'quantifier_flip' };
    }
  }

  if (cand.category === 'precondition') {
    const varMatch = /[A-Za-z](?:_[0-9a-zA-Z]+)?$/.exec(s);
    if (varMatch) {
      return { mutatedLatex: `${varMatch[0]} = \\emptyset`, kind: 'precondition_invert' };
    }
  }

  if (cand.category === 'connective') {
    const connMap: Record<string, string> = {
      '\\implies': '\\iff',
      '\\iff': '\\implies',
      '\\wedge': '\\vee',
      '\\vee': '\\wedge'
    };
    if (connMap[s]) {
      return { mutatedLatex: connMap[s], kind: 'connective_flip' };
    }
  }

  if (cand.category === 'relation') {
    const relMap: Record<string, string> = {
      '<': '\\le',
      '>': '\\ge',
      '\\le': '<',
      '\\leq': '<',
      '\\ge': '>',
      '\\geq': '>',
      '\\neq': '=',
      '\\ne': '=',
      '\\subset': '\\in',
      '\\subseteq': '\\in',
      '\\preceq': '\\prec',
      '\\succeq': '\\succ',
      '\\in': '\\notin',
      '\\notin': '\\in'
    };
    if (relMap[s]) {
      return { mutatedLatex: relMap[s], kind: 'relation_shift' };
    }
  }

  return null;
}

/**
 * Builds a "Spot the Subtle Bug" mutation drill from a card's `formulaLatex`.
 * Deterministically mixes ~70% single-bug mutations with ~30% untouched valid statements.
 */
export function buildMutationDrill(
  cardId: string,
  formulaLatex: string | undefined,
  streak = 0
): MutationDrill | null {
  if (!formulaLatex || !formulaLatex.trim()) return null;

  const candidates = extractCandidates(formulaLatex);
  if (candidates.length === 0) return null;

  // Select up to 8 non-overlapping clickable spans prioritizing high-signal tokens
  const ranked = [...candidates].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.start - b.start;
  });

  const selected: RawCandidate[] = [];
  const overlaps = (a: RawCandidate, b: RawCandidate) => a.start < b.end && b.start < a.end;
  for (const cand of ranked) {
    if (selected.length >= 8) break;
    if (selected.some((s) => overlaps(s, cand))) continue;
    selected.push(cand);
  }
  if (selected.length === 0) return null;

  selected.sort((a, b) => a.start - b.start);

  const shouldBeValid = hashString(`mutValid:${cardId}:${streak}`) % 10 < 3;

  // Determine mutation if not valid
  const mutatedIndexMap = new Map<number, { mutatedLatex: string; originalLatex: string }>();
  let chosenKind: MutationKind | null = null;

  if (!shouldBeValid) {
    // 1. Check for adjacent alternating quantifiers to swap (highest pedagogical value)
    const swapPairs: Array<[number, number]> = [];
    for (let i = 0; i < selected.length - 1; i++) {
      const a = selected[i];
      const b = selected[i + 1];
      if (a.category === 'quantifier' && b.category === 'quantifier') {
        const between = formulaLatex.slice(a.end, b.start);
        const headA = getQuantifierHead(a.latex);
        const headB = getQuantifierHead(b.latex);
        if (
          headA &&
          headB &&
          headA !== headB &&
          /^[\s,;]*(?:\\[;,]|\\quad|\\qquad)?[\s,;]*$/.test(between)
        ) {
          swapPairs.push([i, i + 1]);
        }
      }
    }

    if (swapPairs.length > 0) {
      const pick = swapPairs[hashString(`mutSwap:${cardId}:${streak}`) % swapPairs.length];
      const [idxA, idxB] = pick;
      mutatedIndexMap.set(idxA, {
        mutatedLatex: selected[idxB].latex,
        originalLatex: selected[idxA].latex
      });
      mutatedIndexMap.set(idxB, {
        mutatedLatex: selected[idxA].latex,
        originalLatex: selected[idxB].latex
      });
      chosenKind = 'quantifier_swap';
    } else {
      // 2. Pick highest-priority mutable candidate
      const mutable: Array<{
        idx: number;
        priority: number;
        mutatedLatex: string;
        originalLatex: string;
        kind: MutationKind;
      }> = [];

      selected.forEach((cand, idx) => {
        const res = mutateSingleCandidate(cand);
        if (res) {
          mutable.push({
            idx,
            priority: cand.priority,
            mutatedLatex: res.mutatedLatex,
            originalLatex: cand.latex,
            kind: res.kind
          });
        }
      });

      if (mutable.length > 0) {
        const topPriority = Math.max(...mutable.map((m) => m.priority));
        const topBucket = mutable.filter((m) => m.priority === topPriority);
        const pick = topBucket[hashString(`mutPick:${cardId}:${streak}`) % topBucket.length];
        mutatedIndexMap.set(pick.idx, {
          mutatedLatex: pick.mutatedLatex,
          originalLatex: pick.originalLatex
        });
        chosenKind = pick.kind;
      }
    }
  }

  const segments: MutationSegment[] = [];
  const mutatedSegmentIds: string[] = [];
  let cursor = 0;

  selected.forEach((cand, idx) => {
    if (cand.start > cursor) {
      segments.push({
        id: `txt_${idx}`,
        latex: formulaLatex.slice(cursor, cand.start),
        clickable: false,
        isMutated: false
      });
    }
    const mut = mutatedIndexMap.get(idx);
    const segId = `tok_${idx}`;
    if (mut) {
      mutatedSegmentIds.push(segId);
      segments.push({
        id: segId,
        latex: mut.mutatedLatex,
        clickable: true,
        isMutated: true,
        originalLatex: mut.originalLatex
      });
    } else {
      segments.push({
        id: segId,
        latex: cand.latex,
        clickable: true,
        isMutated: false
      });
    }
    cursor = cand.end;
  });

  if (cursor < formulaLatex.length) {
    segments.push({
      id: 'txt_end',
      latex: formulaLatex.slice(cursor),
      clickable: false,
      isMutated: false
    });
  }

  return {
    segments,
    isValidStatement: mutatedSegmentIds.length === 0,
    mutatedSegmentIds,
    mutationKind: chosenKind
  };
}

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
        return `${lhs} \\;\\wedge\\; ${negateSimplePredicate(rhs)}`;
      }
    }
  }

  // Only flip a single comparison operator when no nested quantifiers, connectives,
  // or prose quantifiers (e.g. "für unendlich viele n") are present.
  const hasComplexLogic =
    /\\(?:forall|exists|nexists|wedge|vee|iff|implies)(?![a-zA-Z])/.test(trimmed) ||
    PROSE_QUANTIFIER_RE.test(trimmed);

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
