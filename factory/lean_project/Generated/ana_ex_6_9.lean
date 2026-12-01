import Mathlib.Analysis.SpecialFunctions.Log.Basic

theorem ana_ex_6_9 (x y : ℝ) (hx : 0 < x) (hy : 0 < y) :
    Real.log (x * y) = Real.log x + Real.log y ∧
    (x ≤ y → Real.log x ≤ Real.log y) := by
  constructor
  · exact Real.log_mul (ne_of_gt hx) (ne_of_gt hy)
  · intro hxy
    exact Real.log_le_log hx hxy
