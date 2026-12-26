import Mathlib.MeasureTheory.Integral.IntervalIntegral

/-- Guided Proof `ana_gp_8_2` (Dreiecksungleichung für Integrale):
    For `a ≤ b`, `|∫ x in a..b, f x| ≤ ∫ x in a..b, |f x|`. -/
theorem ana_gp_8_2
    (f : ℝ → ℝ) (a b : ℝ)
    (hab : a ≤ b) :
    |∫ x in a..b, f x| ≤ ∫ x in a..b, |f x| := by
  simpa [Real.norm_eq_abs] using intervalIntegral.norm_integral_le_integral_norm (f := f) hab
