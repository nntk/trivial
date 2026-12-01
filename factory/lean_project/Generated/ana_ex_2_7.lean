import Mathlib.Data.Real.Archimedean
import Mathlib.Order.ConditionallyCompleteLattice.Basic
import Mathlib.Tactic.Linarith

/-- Analysis 1 Exercise `ana_ex_2_7` (Infimum of the Negated Set):
    If `A ⊂ ℝ` is nonempty and bounded above, then `-A = {x | ∃ a ∈ A, x = -a}`
    is bounded below and `sInf (-A) = -sSup A`. -/
theorem ana_ex_2_7 (A : Set ℝ) (hA : A.Nonempty) (hbA : BddAbove A) :
    let negA : Set ℝ := {x | ∃ a ∈ A, x = -a}
    BddBelow negA ∧ sInf negA = -sSup A := by
  intro negA
  have hne : negA.Nonempty := by
    obtain ⟨a, ha⟩ := hA
    exact ⟨-a, a, ha, rfl⟩
  have hlb : -sSup A ∈ lowerBounds negA := by
    rintro x ⟨a, ha, rfl⟩
    have hle : a ≤ sSup A := le_csSup hbA ha
    linarith
  have hbdd : BddBelow negA := ⟨-sSup A, hlb⟩
  refine ⟨hbdd, le_antisymm ?_ (le_csInf hne hlb)⟩
  have hsup : sSup A ≤ -sInf negA := by
    refine csSup_le hA (fun a ha => ?_)
    have hle : sInf negA ≤ -a := csInf_le hbdd ⟨a, ha, rfl⟩
    linarith
  linarith
