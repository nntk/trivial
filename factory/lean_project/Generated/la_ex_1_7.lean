import Mathlib.Data.ZMod.Basic

/-- For every prime `p`, every nonzero element `a ∈ ℤ/pℤ` has a multiplicative inverse `b`
    satisfying `a * b = 1` and `b * a = 1`. -/
theorem la_ex_1_7 (p : ℕ) (hp : Nat.Prime p) (a : ZMod p) (ha : a ≠ 0) :
    ∃ b : ZMod p, a * b = 1 ∧ b * a = 1 := by
  haveI : Fact p.Prime := ⟨hp⟩
  exact ⟨a⁻¹, mul_inv_cancel₀ ha, inv_mul_cancel₀ ha⟩
