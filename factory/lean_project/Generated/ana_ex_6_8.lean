import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic

theorem ana_ex_6_8 :
    (∀ x : ℝ, Real.cosh x ^ 2 - Real.sinh x ^ 2 = 1) ∧
    (∀ x : ℝ, 1 ≤ Real.cosh x) := by
  have hid : ∀ x : ℝ, Real.cosh x ^ 2 - Real.sinh x ^ 2 = 1 := by
    intro x
    rw [Real.cosh_eq, Real.sinh_eq]
    have hmul : Real.exp x * Real.exp (-x) = 1 := by
      rw [← Real.exp_add, add_neg_cancel, Real.exp_zero]
    linear_combination hmul
  refine ⟨hid, fun x => ?_⟩
  have hsq : Real.cosh x ^ 2 = 1 + Real.sinh x ^ 2 := by linarith [hid x]
  have hcosh_pos : 0 < Real.cosh x := Real.cosh_pos x
  have h1 : 1 ≤ Real.cosh x ^ 2 := by nlinarith [sq_nonneg (Real.sinh x)]
  nlinarith
