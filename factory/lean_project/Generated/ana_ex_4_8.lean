import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Topology

theorem ana_ex_4_8 (q : ℝ) (hq0 : 0 ≤ q) (hq1 : q < 1) :
    (∀ N : ℕ, ∑ k ∈ Finset.range N, q ^ k = (1 - q ^ N) / (1 - q)) ∧
    HasSum (fun k : ℕ => q ^ k) (1 / (1 - q)) := by
  have h1q : 1 - q ≠ 0 := by linarith
  constructor
  · intro N
    induction N with
    | zero => simp
    | succ n ih =>
      rw [Finset.sum_range_succ, ih, pow_succ]
      field_simp [h1q]
      ring
  · simpa [one_div] using hasSum_geometric_of_lt_one hq0 hq1
