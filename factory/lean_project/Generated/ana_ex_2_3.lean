import Mathlib.Data.Real.Archimedean
import Mathlib.Order.ConditionallyCompleteLattice.Basic
import Mathlib.Tactic.Linarith

/-- Analysis 1 Exercise `ana_ex_2_3` (Supremum of a Sumset):
    If `A, B ⊂ ℝ` are nonempty and bounded above, then `A + B = {a + b | a ∈ A, b ∈ B}`
    is bounded above and `sSup (A + B) = sSup A + sSup B`. -/
theorem ana_ex_2_3 (A B : Set ℝ) (hA : A.Nonempty) (hB : B.Nonempty)
    (hbA : BddAbove A) (hbB : BddAbove B) :
    let S : Set ℝ := {x | ∃ a ∈ A, ∃ b ∈ B, x = a + b}
    BddAbove S ∧ sSup S = sSup A + sSup B := by
  intro S
  have hS_ne : S.Nonempty := by
    obtain ⟨a, ha⟩ := hA
    obtain ⟨b, hb⟩ := hB
    exact ⟨a + b, a, ha, b, hb, rfl⟩
  have hS_ub : sSup A + sSup B ∈ upperBounds S := by
    rintro x ⟨a, ha, b, hb, rfl⟩
    exact add_le_add (le_csSup hbA ha) (le_csSup hbB hb)
  have hS_bdd : BddAbove S := ⟨sSup A + sSup B, hS_ub⟩
  refine ⟨hS_bdd, le_antisymm (csSup_le hS_ne hS_ub) ?_⟩
  have h1 : sSup A ≤ sSup S - sSup B := by
    refine csSup_le hA (fun a ha => ?_)
    have h2 : sSup B ≤ sSup S - a := by
      refine csSup_le hB (fun b hb => ?_)
      have hab : a + b ≤ sSup S := le_csSup hS_bdd ⟨a, ha, b, hb, rfl⟩
      linarith
    linarith
  linarith
