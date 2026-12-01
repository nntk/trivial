import Mathlib.Data.ZMod.Basic

/-- Counterexample: `ℤ/6ℤ` is not an integral domain, since `2 ≠ 0`, `3 ≠ 0`, yet `2 * 3 = 0`. -/
theorem la_ex_1_1 : ¬ (∀ n : ℕ, 2 ≤ n → IsDomain (ZMod n)) := by
  intro h
  have hdom : IsDomain (ZMod 6) := h 6 (by decide)
  have hmul : (2 : ZMod 6) * (3 : ZMod 6) = 0 := by decide
  have h2 : (2 : ZMod 6) ≠ 0 := by decide
  have h3 : (3 : ZMod 6) ≠ 0 := by decide
  exact (mul_eq_zero.mp hmul).elim h2 h3
