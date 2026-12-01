import Mathlib.MeasureTheory.Integral.IntervalIntegral

/-- Analysis 1 Exercise `ana_ex_8_7`:
    Triangle inequality for integrals: for any continuous `f` on `[a, b]` with `a ≤ b`,
    `|∫_a^b f(x) dx| ≤ ∫_a^b |f(x)| dx`. -/
theorem ana_ex_8_7 :
    ∀ (a b : ℝ) (f : ℝ → ℝ), a ≤ b → ContinuousOn f (Set.Icc a b) →
      |∫ x in a..b, f x| ≤ ∫ x in a..b, |f x| := by
  intro a b f hab hf
  have hf_int : IntervalIntegrable f MeasureTheory.volume a b :=
    hf.intervalIntegrable_of_Icc hab
  have habs_int : IntervalIntegrable (fun x => |f x|) MeasureTheory.volume a b :=
    (continuous_abs.comp_continuousOn hf).intervalIntegrable_of_Icc hab
  have h1 : (∫ x in a..b, f x) ≤ ∫ x in a..b, |f x| :=
    intervalIntegral.integral_mono_on hab hf_int habs_int (fun x _ => le_abs_self (f x))
  have h2 : -(∫ x in a..b, |f x|) ≤ ∫ x in a..b, f x := by
    rw [← intervalIntegral.integral_neg]
    exact intervalIntegral.integral_mono_on hab habs_int.neg hf_int (fun x _ => neg_abs_le (f x))
  exact abs_le.mpr ⟨h2, h1⟩
