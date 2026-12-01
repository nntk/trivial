import Mathlib.MeasureTheory.Integral.IntervalIntegral

/-- Analysis 1 Exercise `ana_ex_8_8`:
    Integral mean-value bounds: if `f` is continuous on `[a, b]` (`a ≤ b`) and
    `m ≤ f(x) ≤ M` for all `x ∈ [a, b]`, then `m * (b - a) ≤ ∫_a^b f(x) dx ≤ M * (b - a)`. -/
theorem ana_ex_8_8 :
    ∀ (a b m M : ℝ) (f : ℝ → ℝ), a ≤ b →
      ContinuousOn f (Set.Icc a b) →
      (∀ x ∈ Set.Icc a b, m ≤ f x ∧ f x ≤ M) →
      m * (b - a) ≤ (∫ x in a..b, f x) ∧ (∫ x in a..b, f x) ≤ M * (b - a) := by
  intro a b m M f hab hf hbound
  have hf_int : IntervalIntegrable f MeasureTheory.volume a b :=
    hf.intervalIntegrable_of_Icc hab
  have hm_int : IntervalIntegrable (fun _ : ℝ => m) MeasureTheory.volume a b :=
    intervalIntegrable_const
  have hM_int : IntervalIntegrable (fun _ : ℝ => M) MeasureTheory.volume a b :=
    intervalIntegrable_const
  constructor
  · have h1 := intervalIntegral.integral_mono_on hab hm_int hf_int (fun x hx => (hbound x hx).1)
    rw [intervalIntegral.integral_const, smul_eq_mul] at h1
    linarith
  · have h2 := intervalIntegral.integral_mono_on hab hf_int hM_int (fun x hx => (hbound x hx).2)
    rw [intervalIntegral.integral_const, smul_eq_mul] at h2
    linarith
