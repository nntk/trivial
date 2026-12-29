import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.GCongr

/-- Analysis 1 Exercise `ana_ex_4_triage`:
    The series `∑ ((2n + 1) / (3n + 5))^n` converges, bounded by the geometric series `∑ (2/3)^n`. -/
theorem ana_ex_4_triage :
    Summable (fun n : ℕ => ((2 * (n : ℝ) + 1) / (3 * (n : ℝ) + 5)) ^ n) := by
  refine Summable.of_nonneg_of_le (fun n => by positivity) (fun n => ?_)
    (summable_geometric_of_lt_one (r := (2 / 3 : ℝ)) (by norm_num) (by norm_num))
  refine pow_le_pow_left₀ (by positivity) ?_ n
  rw [div_le_div_iff₀ (by positivity) (by norm_num)]
  linarith
