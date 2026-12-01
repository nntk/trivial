import Mathlib.Analysis.SpecialFunctions.Complex.Log

theorem ana_ex_6_5 :
    (∀ x y : ℝ, Real.exp (x + y) = Real.exp x * Real.exp y) ∧
    (∀ x : ℝ, 0 < Real.exp x) :=
  ⟨Real.exp_add, Real.exp_pos⟩
