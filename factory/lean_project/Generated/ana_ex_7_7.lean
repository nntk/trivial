import Mathlib.Analysis.Convex.Function
import Mathlib.Analysis.SpecialFunctions.Exp

/-- Analysis 1 Exercise `ana_ex_7_7`:
    (1) `x ↦ x^2` is convex on `ℝ`, and
    (2) `exp(x) ≥ 1 + x` for all `x ∈ ℝ`. -/
theorem ana_ex_7_7 :
    ConvexOn ℝ Set.univ (fun x : ℝ => x ^ 2) ∧ ∀ x : ℝ, 1 + x ≤ Real.exp x := by
  constructor
  · refine ⟨convex_univ, ?_⟩
    intro x _ y _ a b ha hb hab
    simp only [smul_eq_mul]
    have hsq : 0 ≤ a * b * (x - y) ^ 2 := by positivity
    nlinarith [hab]
  · intro x
    linarith [Real.add_one_le_exp x]
