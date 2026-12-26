import Mathlib.Analysis.SpecificLimits.Normed

/-- Guided Proof `ana_gp_4_3`:
    The series `∑ n² / 2ⁿ` converges. -/
theorem ana_gp_4_3 :
    Summable (fun n : ℕ => ((n : ℝ) ^ 2) / ((2 : ℝ) ^ n)) := by
  have h := summable_pow_mul_geometric_of_norm_lt_one 2 (r := (1 / 2 : ℝ)) (by norm_num)
  convert h using 1
  ext n
  rw [one_div, inv_pow, div_eq_mul_inv]
