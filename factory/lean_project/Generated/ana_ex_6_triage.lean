import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity

/-- Analysis 1 Exercise `ana_ex_6_triage`:
    The power series `∑ 4^k x^(2k)` converges if and only if `|x| < 1/2`. -/
theorem ana_ex_6_triage (x : ℝ) :
    Summable (fun k : ℕ => (4 : ℝ) ^ k * x ^ (2 * k)) ↔ |x| < 1 / 2 := by
  have heq : (fun k : ℕ => (4 : ℝ) ^ k * x ^ (2 * k)) = (fun k : ℕ => (4 * x ^ 2) ^ k) := by
    ext k
    rw [mul_pow, pow_mul]
  rw [heq, summable_geometric_iff_norm_lt_one, Real.norm_eq_abs, abs_of_nonneg (by positivity)]
  constructor
  · intro h
    have hsq : |x| ^ 2 < (1 / 2 : ℝ) ^ 2 := by
      rw [sq_abs]
      linarith
    have h1 : |x| < 1 / 2 := by nlinarith [abs_nonneg x]
    exact h1
  · intro h
    have hsq : |x| ^ 2 < (1 / 2 : ℝ) ^ 2 := by nlinarith [abs_nonneg x]
    rw [sq_abs] at hsq
    linarith
