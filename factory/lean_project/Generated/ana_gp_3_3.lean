import Mathlib.Data.Real.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity

/-- Guided Proof `ana_gp_3_3`:
    The product of a null sequence `a_n → 0` and a bounded sequence `b_n` converges to `0`. -/
theorem ana_gp_3_3
    (a b : ℕ → ℝ)
    (ha : ∀ ε > 0, ∃ N : ℕ, ∀ n ≥ N, |a n| < ε)
    (hb : ∃ M > 0, ∀ n : ℕ, |b n| ≤ M) :
    ∀ ε > 0, ∃ N : ℕ, ∀ n ≥ N, |a n * b n| < ε := by
  intro ε hε
  obtain ⟨M, hMpos, hM⟩ := hb
  obtain ⟨N, hN⟩ := ha (ε / M) (div_pos hε hMpos)
  refine ⟨N, fun n hn => ?_⟩
  rw [abs_mul]
  calc |a n| * |b n|
      ≤ |a n| * M := mul_le_mul_of_nonneg_left (hM n) (abs_nonneg (a n))
    _ < (ε / M) * M := mul_lt_mul_of_pos_right (hN n hn) hMpos
    _ = ε := div_mul_cancel₀ ε (ne_of_gt hMpos)
