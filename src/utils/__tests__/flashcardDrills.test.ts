import { describe, expect, it } from 'vitest';
import { COURSES } from '../../data/courses';
import {
  buildClozeDrill,
  buildMutationDrill,
  buildReverseChoices,
  deriveAutoFormalNegation,
  formatScratchpadPreview,
  normalizeLatexChip
} from '../flashcardDrills';
import type { MathCard } from '../../types';

function reconstructCloze(drill: NonNullable<ReturnType<typeof buildClozeDrill>>): string {
  return drill.segments.map((s) => (s.kind === 'text' ? s.latex : s.answer)).join('');
}

function reconstructOriginalFromMutation(
  drill: NonNullable<ReturnType<typeof buildMutationDrill>>
): string {
  return drill.segments.map((s) => (s.isMutated ? s.originalLatex || '' : s.latex)).join('');
}

describe('flashcardDrills', () => {
  it('extracts quantifier-order blanks for epsilon-n0 convergence', () => {
    const formula =
      'a_n \\to a \\iff \\forall \\varepsilon > 0\\;\\exists n_0 \\in \\mathbb{N}:\\; n > n_0 \\implies |a_n - a| < \\varepsilon';
    const drill = buildClozeDrill('ana_def_seq', formula, 0);
    expect(drill).not.toBeNull();
    expect(drill!.hasQuantifierOrder).toBe(true);
    expect(drill!.blanks.length).toBe(2);
    expect(drill!.blanks[0].answer).toBe('\\forall \\varepsilon > 0');
    expect(drill!.blanks[1].answer).toBe('\\exists n_0 \\in \\mathbb{N}');
    expect(reconstructCloze(drill!)).toBe(formula);
    const chipTexts = drill!.chips.map((c) => normalizeLatexChip(c.latex));
    expect(chipTexts).toContain('\\exists \\varepsilon > 0');
    expect(chipTexts).toContain('\\forall n_0 \\in \\mathbb{N}');
  });

  it('scales blank count progressively with recall streak', () => {
    const formula =
      '\\emptyset \\ne A, B \\subset M,\\; (\\forall a\\in A,\\, \\forall b\\in B:\\; a \\preceq b) \\implies \\exists c\\in M\\; \\forall a\\in A,\\, \\forall b\\in B:\\; a \\preceq c \\preceq b';
    const low = buildClozeDrill('ana_def_2_9', formula, 0);
    const mid = buildClozeDrill('ana_def_2_9', formula, 2);
    const high = buildClozeDrill('ana_def_2_9', formula, 4);

    expect(low?.blanks.length).toBe(2);
    expect(mid?.blanks.length).toBe(3);
    expect(high?.blanks.length).toBe(4);
    expect(reconstructCloze(high!)).toBe(formula);
  });

  it('never splits inside braces or \\left...\\right delimiters', () => {
    const formula =
      'V\\text{ über }\\mathbb{R}: (V,+),\\; \\cdot:\\mathbb{R}\\times V \\to V; \\quad \\|x\\| := \\left(\\sum_{j=1}^m x_j^2\\right)^{1/2}';
    const drill = buildClozeDrill('ana_def_2_32', formula, 0);
    if (drill) {
      expect(reconstructCloze(drill)).toBe(formula);
      for (const seg of drill.segments) {
        const text = seg.kind === 'text' ? seg.latex : seg.answer;
        const leftCount = (text.match(/\\left(?![a-zA-Z])/g) || []).length;
        const rightCount = (text.match(/\\right(?![a-zA-Z])/g) || []).length;
        expect(leftCount).toBe(rightCount);
      }
    }
  });

  it('builds 4 reverse choices with exactly 1 correct option prioritizing same category', () => {
    const mkCard = (id: string, chapterRef: string, category: 'axiom' | 'theorem'): MathCard => ({
      id,
      chapterRef,
      category,
      isStarter: true,
      formulaLatex: 'x = x',
      text: {
        de: { title: `Title ${id}`, shortDesc: 'desc', intuition: 'int' },
        en: { title: `Title ${id}`, shortDesc: 'desc', intuition: 'int' }
      }
    });

    const cards = [
      mkCard('a1', 'Ch. 2.1, Def. 2.1', 'axiom'),
      mkCard('a2', 'Ch. 2.1, Def. 2.2', 'axiom'),
      mkCard('a3', 'Ch. 2.1, Def. 2.3', 'axiom'),
      mkCard('a4', 'Ch. 3.1, Def. 3.1', 'axiom'),
      mkCard('t1', 'Ch. 2.1, Thm. 2.1', 'theorem')
    ];

    const choices = buildReverseChoices(cards[0], cards, 'en');
    expect(choices.length).toBe(4);
    expect(choices.filter((c) => c.isCorrect).length).toBe(1);
    expect(choices.find((c) => c.isCorrect)?.cardId).toBe('a1');
    expect(choices.some((c) => c.cardId === 't1')).toBe(false);
  });

  it('auto-wraps raw LaTeX and Unicode math in scratchpad preview', () => {
    expect(formatScratchpadPreview('')).toBe('');
    expect(formatScratchpadPreview('\\forall \\varepsilon > 0')).toBe('$$\\forall \\varepsilon > 0$$');
    expect(formatScratchpadPreview('∀ ε > 0 ⇒ x ∈ ℝ')).toBe(
      '$$\\forall  \\varepsilon  > 0 \\implies  x \\in  \\mathbb{R}$$'
    );
    expect(formatScratchpadPreview('Let $\\varepsilon > 0$')).toBe('Let $\\varepsilon > 0$');
    expect(formatScratchpadPreview('plain words only')).toBe('plain words only');
  });

  it('generates quantifier-swap mutations and reverses cleanly to original formula', () => {
    const formula =
      'a_n \\to a \\iff \\forall \\varepsilon > 0\\;\\exists n_0 \\in \\mathbb{N}:\\; n > n_0 \\implies |a_n - a| < \\varepsilon';
    // Try streaks 0..9 to verify both valid and quantifier_swap cases occur deterministically
    let sawSwap = false;
    let sawValid = false;
    for (let s = 0; s < 10; s++) {
      const drill = buildMutationDrill('ana_def_seq', formula, s);
      expect(drill).not.toBeNull();
      expect(reconstructOriginalFromMutation(drill!)).toBe(formula);
      if (drill!.isValidStatement) {
        sawValid = true;
        expect(drill!.mutatedSegmentIds.length).toBe(0);
      } else {
        expect(drill!.mutationKind).toBe('quantifier_swap');
        expect(drill!.mutatedSegmentIds.length).toBe(2);
        sawSwap = true;
      }
    }
    expect(sawSwap).toBe(true);
    expect(sawValid).toBe(true);
  });

  it('derives clean auto formal negation for quantifier-headed definitions', () => {
    // Implicitly quantified `n > n_0 \implies ...` without `\forall n` returns null (avoids free variables)
    const implicitSeq =
      'a_n \\to a \\iff \\forall \\varepsilon > 0\\;\\exists n_0 \\in \\mathbb{N}:\\; n > n_0 \\implies |a_n - a| < \\varepsilon';
    expect(deriveAutoFormalNegation(implicitSeq)).toBeNull();

    // Explicitly quantified formula negates cleanly
    const explicitSeq =
      'a_n \\to a \\iff \\forall \\varepsilon > 0\\;\\exists n_0 \\in \\mathbb{N}\\;\\forall n > n_0:\\; |a_n - a| < \\varepsilon';
    expect(deriveAutoFormalNegation(explicitSeq)).toBe(
      '\\exists \\varepsilon > 0\\;\\forall n_0 \\in \\mathbb{N}\\;\\exists n > n_0:\\; |a_n - a| \\ge \\varepsilon'
    );

    const bddFormula = '\\exists b > 0\\;\\forall n \\in \\mathbb{N}:\\; |a_n| < b';
    expect(deriveAutoFormalNegation(bddFormula)).toBe(
      '\\forall b > 0\\;\\exists n \\in \\mathbb{N}:\\; |a_n| \\ge b'
    );

    expect(deriveAutoFormalNegation('f \\circ (g \\circ h) = (f \\circ g) \\circ h')).toBeNull();
    // \exists! requires a curated negation (cannot be flipped to \forall)
    expect(deriveAutoFormalNegation('\\exists! x \\in X:\\; P(x)')).toBeNull();
    // \nexists unnegates cleanly without double-negating the predicate body
    expect(deriveAutoFormalNegation('\\nexists x \\in X:\\; x > 0')).toBe(
      '\\exists x \\in X:\\; x > 0'
    );
  });

  it('captures full Swiss interval and matrix domains in quantifier blanks without truncating brackets', () => {
    const ivt = buildClozeDrill(
      'ana_thm_ivt',
      '\\exists c \\in (a; b):\\; f(c) = y',
      0
    );
    expect(ivt).not.toBeNull();
    expect(ivt!.blanks.some((b) => b.answer === '\\exists c \\in (a; b)')).toBe(true);

    const unif = buildClozeDrill(
      'ana_thm_unif_cont',
      '\\forall \\varepsilon > 0\\;\\exists \\delta > 0\\;\\forall x, y \\in [a; b]:\\; |x - y| < \\delta \\implies |f(x) - f(y)| < \\varepsilon',
      2
    );
    expect(unif).not.toBeNull();
    for (const b of unif!.blanks) {
      expect(b.answer).not.toMatch(/\[[^\]]*$/);
      expect(b.answer).not.toMatch(/\\in$/);
    }
  });

  it('safely parses and reconstructs cloze and mutation drills across all 285 course cards', () => {
    let checkedCards = 0;

    for (const course of COURSES) {
      for (const card of course.cards) {
        if ((card.category !== 'axiom' && card.category !== 'theorem') || !card.formulaLatex) {
          continue;
        }
        checkedCards++;
        const cloze = buildClozeDrill(card.id, card.formulaLatex, 2);
        if (cloze) {
          expect(reconstructCloze(cloze)).toBe(card.formulaLatex);
        }
        const mut = buildMutationDrill(card.id, card.formulaLatex, 0);
        if (mut) {
          expect(reconstructOriginalFromMutation(mut)).toBe(card.formulaLatex);
        }
      }
    }

    expect(checkedCards).toBeGreaterThanOrEqual(250);
  });

  it('never splits inside \\begin{cases}...\\end{cases} environments and avoids invalid auto-negations', () => {
    // ana_thm_5_11 contains \in inside \begin{cases}...\end{cases}
    const casesFormula =
      '\\lim_{x \\to a} f(x) = b \\implies \\tilde{f}(x) := \\begin{cases} f(x) & x \\in D \\setminus \\{a\\} \\\\ b & x = a \\end{cases}';
    const cloze = buildClozeDrill('ana_thm_5_11', casesFormula, 3);
    if (cloze) {
      for (const seg of cloze.segments) {
        const tex = seg.kind === 'text' ? seg.latex : seg.answer;
        const begins = (tex.match(/\\begin\{/g) || []).length;
        const ends = (tex.match(/\\end\{/g) || []).length;
        expect(begins).toBe(ends);
      }
    }
    const mut = buildMutationDrill('ana_thm_5_11', casesFormula, 0);
    if (mut) {
      for (const seg of mut.segments) {
        const begins = (seg.latex.match(/\\begin\{/g) || []).length;
        const ends = (seg.latex.match(/\\end\{/g) || []).length;
        expect(begins).toBe(ends);
      }
    }

    // Balanced parens on implication inside parentheses (ana_def_1_11)
    const negParens = deriveAutoFormalNegation('\\forall x \\in A:\\; (m \\preceq x \\implies x = m)');
    expect(negParens).not.toBeNull();
    expect((negParens!.match(/\(/g) || []).length).toBe((negParens!.match(/\)/g) || []).length);

    // Prose quantifier ("für unendlich viele n") must not blindly flip `<` to `\ge` (ana_def_3_16)
    const negProse = deriveAutoFormalNegation(
      '\\forall \\varepsilon > 0:\\; |a_n - b| < \\varepsilon\\text{ für unendlich viele } n'
    );
    expect(negProse).toContain('\\neg\\bigl(');

    // Function-type colon (\exists \phi : A \to B) must not split on `:` (ana_def_2_19)
    expect(deriveAutoFormalNegation('\\exists \\phi : A \\to B \\text{ bijektiv}')).toBeNull();

    // Chained \iff must return null
    expect(deriveAutoFormalNegation('A \\iff B \\iff \\forall x: x > 0')).toBeNull();

    // Unbound function argument `f(x)` and trailing `\quad \forall` must return null
    expect(
      deriveAutoFormalNegation('\\exists k \\text{ stetig in } x_0:\\; f(x) = f(x_0) + k(x)(x - x_0)')
    ).toBeNull();
    expect(
      deriveAutoFormalNegation('\\exists r > 0:\\; f(x) = \\sum_{k=0}^{\\infty} a_k(x-x_0)^k \\quad \\forall x \\in (x_0-r; x_0+r)')
    ).toBeNull();
  });

  it('never weakens prenex forall before implies and returns null for 0-bug formulas', () => {
    // ana_thm_2_16: outer prenex \forall before `:` scoping over `x < y \implies ...` must not flip to \exists
    const dense = '\\forall x, y \\in \\mathbb{R}:\\; x < y \\implies \\exists r \\in \\mathbb{Q}:\\; x < r < y';
    for (let s = 0; s < 10; s++) {
      const drill = buildMutationDrill('ana_thm_2_16', dense, s);
      if (drill && !drill.isValidStatement) {
        const rendered = drill.segments.map((seg) => seg.latex).join('');
        expect(rendered.startsWith('\\exists x, y')).toBe(false);
      }
    }

    // Pure symmetric implication with no other valid bug returns null instead of always-valid drill
    expect(buildMutationDrill('sym_only', 'a \\implies b', 0)).toBeNull();
  });
});
