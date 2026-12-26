import Mathlib.MeasureTheory.Integral.IntervalIntegral

/-- Guided Proof `ana_gp_8_1` (Integralschranken):
    If `f` is interval-integrable on `[a; b]` (`a ≤ b`) and `m ≤ f(x) ≤ M` on `[a; b]`,
    then `m * (b - a) ≤ ∫ x in a..b, f x ≤ M * (b - a)`. -/
theorem ana_gp_8_1
    (f : ℝ → ℝ) (a b m M : ℝ)
    (hab : a ≤ b)
    (hint : IntervalIntegrable f MeasureTheory.volume a b)
    (hlo : ∀ x ∈ Set.Icc a b, m ≤ f x)
    (hhi : ∀ x ∈ Set.Icc a b, f x ≤ M) :
    m * (b - a) ≤ ∫ x in a..b, f x ∧ ∫ x in a..b, f x ≤ M * (b - a) := by
  constructor
  · have h := intervalIntegral.integral_mono_on hab intervalIntegrable_const hint hlo
    simpa [intervalIntegral.integral_const, smul_eq_mul, mul_comm] using h
  · have h := intervalIntegral.integral_mono_on hab hint intervalIntegrable_const hhi
    simpa [intervalIntegral.integral_const, smul_eq_mul, mul_comm] using h
