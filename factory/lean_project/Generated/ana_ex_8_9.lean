import Mathlib.MeasureTheory.Integral.FundThmCalculus
import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv

/-- Analysis 1 Exercise `ana_ex_8_9`:
    FTC evaluation pair:
    (1) `∫_0^x exp(t) dt = exp(x) - 1` for all `x ∈ ℝ`, and
    (2) `∫_0^π sin(t) dt = 2`. -/
theorem ana_ex_8_9 :
    (∀ x : ℝ, (∫ t in (0 : ℝ)..x, Real.exp t) = Real.exp x - 1) ∧
    (∫ t in (0 : ℝ)..Real.pi, Real.sin t) = 2 := by
  constructor
  · intro x
    have hderiv : ∀ t ∈ Set.uIcc (0 : ℝ) x, HasDerivAt Real.exp (Real.exp t) t :=
      fun t _ => Real.hasDerivAt_exp t
    have hint : IntervalIntegrable Real.exp MeasureTheory.volume 0 x :=
      Real.continuous_exp.intervalIntegrable 0 x
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv hint, Real.exp_zero]
  · have hderiv : ∀ t ∈ Set.uIcc (0 : ℝ) Real.pi,
        HasDerivAt (fun u : ℝ => -Real.cos u) (Real.sin t) t := by
      intro t _
      simpa using (Real.hasDerivAt_cos t).neg
    have hint : IntervalIntegrable Real.sin MeasureTheory.volume 0 Real.pi :=
      Real.continuous_sin.intervalIntegrable 0 Real.pi
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv hint]
    rw [Real.cos_pi, Real.cos_zero]
    norm_num
