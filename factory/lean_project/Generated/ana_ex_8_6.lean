import Mathlib.MeasureTheory.Integral.FundThmCalculus
import Mathlib.Analysis.Calculus.Deriv.Pow

/-- Analysis 1 Exercise `ana_ex_8_6`:
    For every `n ∈ ℕ`, `∫_0^1 x^n dx = 1 / (n + 1)`. -/
theorem ana_ex_8_6 :
    ∀ n : ℕ, (∫ x in (0 : ℝ)..(1 : ℝ), x ^ n) = 1 / ((n : ℝ) + 1) := by
  intro n
  have hderiv : ∀ x ∈ Set.uIcc (0 : ℝ) 1,
      HasDerivAt (fun t : ℝ => t ^ (n + 1) / ((n : ℝ) + 1)) (x ^ n) x := by
    intro x _
    have h1 := (hasDerivAt_pow (n + 1) x).div_const ((n : ℝ) + 1)
    convert h1 using 1
    have hne : ((n : ℝ) + 1) ≠ 0 := by positivity
    push_cast
    field_simp [hne]
  have hint : IntervalIntegrable (fun x : ℝ => x ^ n) MeasureTheory.volume 0 1 :=
    (continuous_pow n).intervalIntegrable 0 1
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv hint]
  simp
