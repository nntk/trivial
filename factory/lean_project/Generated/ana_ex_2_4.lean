import Mathlib.Data.Real.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring

/-- Analysis 1 Exercise `ana_ex_2_4` (Bernoulli's Inequality by Induction):
    For every real `x ≥ -1` and every natural number `n`, `(1 + x) ^ n ≥ 1 + n * x`. -/
theorem ana_ex_2_4 (x : ℝ) (hx : -1 ≤ x) (n : ℕ) :
    1 + (n : ℝ) * x ≤ (1 + x) ^ n := by
  induction n with
  | zero => simp
  | succ n ih =>
    have h1x : 0 ≤ 1 + x := by linarith
    have hnx2 : 0 ≤ (n : ℝ) * x ^ 2 := mul_nonneg (Nat.cast_nonneg n) (sq_nonneg x)
    calc
      1 + ((n + 1 : ℕ) : ℝ) * x
          = 1 + ((n : ℝ) + 1) * x := by push_cast; rfl
      _ ≤ 1 + ((n : ℝ) + 1) * x + (n : ℝ) * x ^ 2 := by linarith
      _ = (1 + (n : ℝ) * x) * (1 + x) := by ring
      _ ≤ (1 + x) ^ n * (1 + x) := mul_le_mul_of_nonneg_right ih h1x
      _ = (1 + x) ^ (n + 1) := by rw [pow_succ]
