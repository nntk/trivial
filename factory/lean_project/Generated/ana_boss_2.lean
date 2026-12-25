import Mathlib.Analysis.SpecificLimits.Basic
import Mathlib.Topology.MetricSpace.Cauchy
import Mathlib.Data.Real.Basic

/-- Proof Boss `ana_boss_2` (Geometrische Kontraktion):
    If a real sequence `(a_n)` satisfies `|a_{n+1} - a_n| ≤ (1/3)^n` for all `n ∈ ℕ`,
    then `(a_n)` is Cauchy and therefore converges in `ℝ`. -/
theorem ana_boss_2
    (a : ℕ → ℝ)
    (hstep : ∀ n : ℕ, |a (n + 1) - a n| ≤ (1 / 3 : ℝ) ^ n) :
    ∃ L : ℝ, Filter.Tendsto a Filter.atTop (nhds L) := by
  have hcauchy : CauchySeq a := by
    apply cauchySeq_of_le_geometric (1 / 3 : ℝ) 1 (by norm_num)
    intro n
    rw [Real.dist_eq, one_mul]
    have := hstep n
    rwa [abs_sub_comm] at this
  exact cauchySeq_tendsto_of_complete hcauchy
