import Mathlib.Data.Real.Archimedean
import Mathlib.Order.ConditionallyCompleteLattice.Basic
import Mathlib.Tactic.Linarith

/-- Analysis 1 Exercise `ana_ex_2_9` (Affine Supremum Law):
    For every nonempty bounded-above subset `A ⊂ ℝ`, every `c > 0`, and every `d ∈ ℝ`,
    the affine image `c · A + d = {c * a + d | a ∈ A}` is bounded above and
    `sSup (c · A + d) = c * sSup A + d`. -/
theorem ana_ex_2_9 (A : Set ℝ) (hA : A.Nonempty) (hbA : BddAbove A)
    (c d : ℝ) (hc : 0 < c) :
    let S : Set ℝ := {x | ∃ a ∈ A, x = c * a + d}
    BddAbove S ∧ sSup S = c * sSup A + d := by
  intro S
  have hS_ne : S.Nonempty := by
    obtain ⟨a, ha⟩ := hA
    exact ⟨c * a + d, a, ha, rfl⟩
  have hS_ub : c * sSup A + d ∈ upperBounds S := by
    rintro x ⟨a, ha, rfl⟩
    have hle : a ≤ sSup A := le_csSup hbA ha
    have hmul : c * a ≤ c * sSup A := mul_le_mul_of_nonneg_left hle (le_of_lt hc)
    linarith
  have hS_bdd : BddAbove S := ⟨c * sSup A + d, hS_ub⟩
  refine ⟨hS_bdd, le_antisymm (csSup_le hS_ne hS_ub) ?_⟩
  have hsup : sSup A ≤ (sSup S - d) / c := by
    refine csSup_le hA (fun a ha => ?_)
    have hle : c * a + d ≤ sSup S := le_csSup hS_bdd ⟨a, ha, rfl⟩
    rw [le_div_iff₀ hc]
    linarith
  have hmul : sSup A * c ≤ sSup S - d := (le_div_iff₀ hc).mp hsup
  linarith
