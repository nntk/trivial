import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Topology

theorem ana_ex_3_7 (q : ℝ) (hq : |q| < 1) :
    Tendsto (fun n : ℕ => q ^ n) atTop (nhds 0) := by
  have habs : Tendsto (fun n : ℕ => |q| ^ n) atTop (nhds 0) :=
    tendsto_pow_atTop_nhds_zero_of_lt_one (abs_nonneg q) hq
  have hneg : Tendsto (fun n : ℕ => -(|q| ^ n)) atTop (nhds 0) := by
    simpa using habs.neg
  refine tendsto_of_tendsto_of_tendsto_of_le_of_le hneg habs ?_ ?_
  · intro n
    dsimp only
    rw [← abs_pow]
    exact neg_abs_le (q ^ n)
  · intro n
    dsimp only
    rw [← abs_pow]
    exact le_abs_self (q ^ n)
