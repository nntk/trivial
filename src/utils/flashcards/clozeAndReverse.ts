import type { Locale, MathCard } from '../../types';
import { getCardText } from '../helpers';
import { deterministicShuffle } from '../shuffle';
import {
  extractCandidates,
  normalizeLatexChip,
  type ClozeBlankSegment,
  type ClozeDrill,
  type ClozeSegment,
  type RawCandidate
} from './latexScanner';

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
