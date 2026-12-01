import Mathlib.Data.Real.Basic

/-- Analysis 1 Exercise `ana_ex_2_5` (Reverse Triangle Inequality):
    For all real numbers `x, y : ℝ`, `|(|x| - |y|)| ≤ |x - y|`. -/
theorem ana_ex_2_5 (x y : ℝ) : |(|x| - |y|)| ≤ |x - y| := by
  exact abs_abs_sub_abs_le_abs_sub x y
