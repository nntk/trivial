import Mathlib.MeasureTheory.Integral.FundThmCalculus
import Mathlib.Analysis.SpecialFunctions.Log.Deriv

/-- Analysis 1 Exercise `ana_ex_8_3`:
    `∫_1^e log(x) dx = 1`. -/
theorem ana_ex_8_3 :
    (∫ x in (1 : ℝ)..Real.exp 1, Real.log x) = 1 := by
  have he : (1 : ℝ) ≤ Real.exp 1 := by
    linarith [Real.add_one_le_exp (1 : ℝ)]
  have hpos : ∀ x ∈ Set.uIcc (1 : ℝ) (Real.exp 1), (0 : ℝ) < x := by
    intro x hx
    rw [Set.uIcc_of_le he] at hx
    linarith [hx.1]
  let F : ℝ → ℝ := fun x => x * Real.log x - x
  have hderiv : ∀ x ∈ Set.uIcc (1 : ℝ) (Real.exp 1), HasDerivAt F (Real.log x) x := by
    intro x hx
    have hx0 : x ≠ 0 := ne_of_gt (hpos x hx)
    have h1 : HasDerivAt (fun t : ℝ => t * Real.log t) (1 * Real.log x + x * x⁻¹) x :=
      (hasDerivAt_id x).mul (Real.hasDerivAt_log hx0)
    have h2 : HasDerivAt (fun t : ℝ => t) 1 x := hasDerivAt_id x
    convert h1.sub h2 using 1
    field_simp [hx0]
  have hint : IntervalIntegrable Real.log MeasureTheory.volume 1 (Real.exp 1) := by
    apply ContinuousOn.intervalIntegrable
    intro x hx
    exact (Real.continuousAt_log (ne_of_gt (hpos x hx))).continuousWithinAt
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv hint]
  simp [F, Real.log_exp, Real.log_one]
