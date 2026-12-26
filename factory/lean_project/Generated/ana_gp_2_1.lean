import Mathlib.Data.Real.Archimedean
import Mathlib.Tactic.Linarith

/-- Guided Proof `ana_gp_2_1` (Archimedisches Korollar):
    For every `ε > 0`, there exists `n ∈ ℕ` with `1 / (n + 1) < ε`. -/
theorem ana_gp_2_1
    (ε : ℝ) (hε : 0 < ε) :
    ∃ n : ℕ, 1 / ((n : ℝ) + 1) < ε := by
  obtain ⟨n, hn⟩ := exists_nat_gt (1 / ε)
  refine ⟨n, ?_⟩
  have hpos : (0 : ℝ) < (n : ℝ) + 1 := by positivity
  rw [div_lt_iff₀ hpos]
  have h1 : 1 < ε * (n : ℝ) := by
    have := (div_lt_iff₀ hε).mp hn
    linarith
  linarith
