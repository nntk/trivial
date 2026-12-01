import Mathlib.Analysis.SpecialFunctions.Trigonometric.Bounds

theorem ana_ex_6_7 :
    (∀ x : ℝ, Real.sin x ^ 2 + Real.cos x ^ 2 = 1) ∧
    (∀ x : ℝ, |Real.sin x| ≤ |x|) :=
  ⟨Real.sin_sq_add_cos_sq, fun _ => Real.abs_sin_le_abs⟩
