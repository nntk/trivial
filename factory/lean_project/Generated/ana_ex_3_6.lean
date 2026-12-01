import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Topology.Instances.Real.Lemmas

open Filter Topology

theorem ana_ex_3_6 :
    Tendsto (fun n : ℕ => Real.sin (n : ℝ) / ((n : ℝ) + 1)) atTop (nhds 0) := by
  have hupper : Tendsto (fun n : ℕ => (1 : ℝ) / ((n : ℝ) + 1)) atTop (nhds 0) :=
    tendsto_one_div_add_atTop_nhds_zero_nat
  have hlower : Tendsto (fun n : ℕ => -1 / ((n : ℝ) + 1)) atTop (nhds 0) := by
    simpa [neg_div] using hupper.neg
  refine tendsto_of_tendsto_of_tendsto_of_le_of_le hlower hupper ?_ ?_
  · intro n
    exact div_le_div_of_nonneg_right (Real.neg_one_le_sin (n : ℝ)) (by positivity)
  · intro n
    exact div_le_div_of_nonneg_right (Real.sin_le_one (n : ℝ)) (by positivity)
