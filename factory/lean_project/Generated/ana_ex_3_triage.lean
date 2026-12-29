import Mathlib.Analysis.SpecialFunctions.Trigonometric.Bounds
import Mathlib.Analysis.SpecificLimits.Basic

/-- Analysis 1 Exercise `ana_ex_3_triage`:
    By the squeeze theorem (null sequence times bounded sequence),
    `lim_{n → ∞} sin(n^2) / n = 0`. -/
theorem ana_ex_3_triage :
    Filter.Tendsto (fun n : ℕ => Real.sin ((n : ℝ) ^ 2) / (n : ℝ))
      Filter.atTop (nhds 0) := by
  refine squeeze_zero_norm (fun n => ?_) tendsto_one_div_atTop_nhds_zero_nat
  rw [Real.norm_eq_abs, abs_div, Nat.abs_cast]
  by_cases hn : (n : ℝ) = 0
  · simp [hn]
  · have hpos : (0 : ℝ) < (n : ℝ) := lt_of_le_of_ne (Nat.cast_nonneg n) (Ne.symm hn)
    exact div_le_div_of_nonneg_right (Real.abs_sin_le_one _) hpos.le
