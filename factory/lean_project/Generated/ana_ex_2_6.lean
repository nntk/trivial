import Mathlib.Data.Real.Archimedean
import Mathlib.Tactic.Positivity

/-- Analysis 1 Exercise `ana_ex_2_6` (Archimedean Consequence):
    For every real `ε > 0`, there exists `n : ℕ` such that `1 / ((n : ℝ) + 1) < ε`. -/
theorem ana_ex_2_6 (ε : ℝ) (hε : 0 < ε) :
    ∃ n : ℕ, 1 / ((n : ℝ) + 1) < ε := by
  obtain ⟨n, hn⟩ := exists_nat_gt (1 / ε)
  refine ⟨n, ?_⟩
  have hpos : (0 : ℝ) < (n : ℝ) + 1 := by positivity
  rw [div_lt_iff₀ hpos]
  have h1 : 1 / ε < (n : ℝ) + 1 := lt_trans hn (lt_add_one (n : ℝ))
  have h2 : 1 < ((n : ℝ) + 1) * ε := (div_lt_iff₀ hε).mp h1
  rwa [mul_comm] at h2
