import Mathlib.Data.Real.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring

/-- Guided Proof `ana_gp_3_1` (Summenregel via `ε/2`):
    If `a_n → L` and `b_n → M` in `ℝ`, then `a_n + b_n → L + M`. -/
theorem ana_gp_3_1
    (a b : ℕ → ℝ) (L M : ℝ)
    (ha : ∀ ε > 0, ∃ N : ℕ, ∀ n ≥ N, |a n - L| < ε)
    (hb : ∀ ε > 0, ∃ N : ℕ, ∀ n ≥ N, |b n - M| < ε) :
    ∀ ε > 0, ∃ N : ℕ, ∀ n ≥ N, |(a n + b n) - (L + M)| < ε := by
  intro ε hε
  obtain ⟨N₁, hN₁⟩ := ha (ε / 2) (by linarith)
  obtain ⟨N₂, hN₂⟩ := hb (ε / 2) (by linarith)
  refine ⟨max N₁ N₂, fun n hn => ?_⟩
  have h1 := hN₁ n (le_trans (le_max_left N₁ N₂) hn)
  have h2 := hN₂ n (le_trans (le_max_right N₁ N₂) hn)
  have heq : (a n + b n) - (L + M) = (a n - L) + (b n - M) := by ring
  rw [heq]
  linarith [abs_add_le (a n - L) (b n - M)]
