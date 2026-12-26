import Mathlib.Analysis.SpecialFunctions.Log.Basic

/-- Guided Proof `ana_gp_6_2`:
    Logarithm law: `log(x * y) = log(x) + log(y)` for `x > 0` and `y > 0`. -/
theorem ana_gp_6_2
    (x y : ℝ) (hx : 0 < x) (hy : 0 < y) :
    Real.log (x * y) = Real.log x + Real.log y :=
  Real.log_mul (ne_of_gt hx) (ne_of_gt hy)
