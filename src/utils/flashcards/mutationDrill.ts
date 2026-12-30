import { hashString } from '../shuffle';
import { computeSafeTopLevelMask, extractCandidates, type RawCandidate } from './latexScanner';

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

type CandidatePolarity = 'positive' | 'negative' | 'biconditional';

function classifyPolarity(formulaLatex: string, pos: number): CandidatePolarity {
  const mask = computeSafeTopLevelMask(formulaLatex, true);
  let topIff = -1;
  let topImp = -1;
  const re = /\\(iff|implies)(?![a-zA-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(formulaLatex)) !== null) {
    if (!mask[m.index]) continue;
    if (m[1] === 'iff' && topIff === -1) topIff = m.index;
    if (m[1] === 'implies' && topImp === -1) topImp = m.index;
  }
  if (topIff !== -1) {
    if (topImp !== -1 && topImp > topIff && pos > topIff && pos < topImp) {
      return 'negative';
    }
    return 'biconditional';
  }
  if (topImp !== -1) {
    if (pos < topImp) {
      // An outer prenex quantifier before a top-level `:` scoping over `P \implies Q`
      // (e.g. `\forall x, y \in \mathbb{R}: x < y \implies ...`) has positive polarity.
      for (let i = pos; i < topImp; i++) {
        if (mask[i] && formulaLatex[i] === ':' && formulaLatex[i + 1] !== '=') {
          return 'positive';
        }
      }
      return 'negative';
    }
    return 'positive';
  }
  return 'positive';
}

function mutateSingleCandidate(
  cand: RawCandidate,
  formulaLatex: string
): { mutatedLatex: string; kind: MutationKind } | null {
  const s = cand.latex;
  const polarity = classifyPolarity(formulaLatex, cand.start);

  if (cand.category === 'quantifier') {
    if (s.startsWith('\\forall')) {
      // Weakening `\forall -> \exists` in positive polarity (a standalone theorem or consequent)
      // produces a still-true existential statement; only allow in negative/biconditional positions.
      if (polarity === 'positive') return null;
      return { mutatedLatex: s.replace(/^\\forall/, '\\exists'), kind: 'quantifier_flip' };
    }
    if (s.startsWith('\\exists!')) {
      // Avoid weakening `\exists! -> \exists` where uniqueness is automatic (e.g. inverses f^{-1})
      // or in positive polarity; strengthen to `\forall` instead, which is genuinely false.
      if (polarity === 'positive' || /\^\{?-1\}?/.test(s)) {
        return { mutatedLatex: s.replace(/^\\exists!/, '\\forall'), kind: 'quantifier_flip' };
      }
      return { mutatedLatex: s.replace(/^\\exists!/, '\\exists'), kind: 'quantifier_flip' };
    }
    if (s.startsWith('\\exists')) {
      // Strengthening `\exists -> \forall` in negative polarity (antecedent) weakens the implication.
      if (polarity === 'negative') return null;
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
    // Omit weakening flips (`\iff -> \implies`, `\wedge -> \vee` in positive polarity,
    // `\vee -> \wedge` in negative polarity) and omit `\implies -> \iff` (which produces
    // still-true biconditionals on symmetric/equivalent definitions).
    if (s === '\\wedge' && polarity === 'positive') return null;
    if (s === '\\vee' && polarity === 'negative') return null;
    const connMap: Record<string, string> = {
      '\\iff': '\\not\\iff',
      '\\wedge': '\\vee',
      '\\vee': '\\wedge'
    };
    if (connMap[s]) {
      return { mutatedLatex: connMap[s], kind: 'connective_flip' };
    }
  }

  if (cand.category === 'relation') {
    // Weakening `< -> \le` / `> -> \ge` in positive polarity, or strengthening `\le -> <` / `\ge -> >`
    // in negative polarity (antecedent), leaves the statement mathematically true.
    if ((s === '<' || s === '>') && polarity === 'positive') return null;
    if ((s === '\\le' || s === '\\leq' || s === '\\ge' || s === '\\geq') && polarity === 'negative') {
      return null;
    }
    if (s === '<' || s === '>') {
      const after = formulaLatex.slice(cand.end, cand.end + 40);
      if (/[,;\\]\s*[^<>]*[<>]/.test(after)) return null;
    }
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

  // Compute available genuine mutations first so cards with 0 valid bugs return null
  // (preventing always-valid cards from entering Bug mode / Smart Sprint L3).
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

  const mutable: Array<{
    idx: number;
    priority: number;
    mutatedLatex: string;
    originalLatex: string;
    kind: MutationKind;
  }> = [];

  if (swapPairs.length === 0) {
    selected.forEach((cand, idx) => {
      const res = mutateSingleCandidate(cand, formulaLatex);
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
  }

  if (swapPairs.length === 0 && mutable.length === 0) {
    return null;
  }

  const shouldBeValid = hashString(`mutValid:${cardId}:${streak}`) % 10 < 3;

  // Determine mutation if not valid
  const mutatedIndexMap = new Map<number, { mutatedLatex: string; originalLatex: string }>();
  let chosenKind: MutationKind | null = null;

  if (!shouldBeValid) {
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
    } else if (mutable.length > 0) {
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
