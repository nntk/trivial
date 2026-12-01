import Mathlib.MeasureTheory.Integral.IntervalIntegral

/-- Analysis 1 Exercise `ana_ex_8_5`:
    Monotonicity of the interval integral: if `a ≤ b`, `f` and `g` are integrable on `[a, b]`,
    and `f x ≤ g x` for all `x ∈ [a, b]`, then `∫_a^b f(x) dx ≤ ∫_a^b g(x) dx`. -/
theorem ana_ex_8_5 :
    ∀ (a b : ℝ) (f g : ℝ → ℝ), a ≤ b →
      IntervalIntegrable f MeasureTheory.volume a b →
      IntervalIntegrable g MeasureTheory.volume a b →
      (∀ x ∈ Set.Icc a b, f x ≤ g x) →
      (∫ x in a..b, f x) ≤ ∫ x in a..b, g x := by
  intro a b f g hab hf hg hle
  exact intervalIntegral.integral_mono_on hab hf hg hle
