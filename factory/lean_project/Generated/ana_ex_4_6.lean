import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Topology

private lemma partial_sum_4_6 (N : ℕ) :
    ∑ k ∈ Finset.range N, (1 : ℝ) / (((k : ℝ) + 1) * ((k : ℝ) + 2)) =
      1 - 1 / ((N : ℝ) + 1) := by
  induction N with
  | zero => simp
  | succ n ih =>
    rw [Finset.sum_range_succ, ih]
    have h1 : (n : ℝ) + 1 ≠ 0 := by positivity
    have h2 : (n : ℝ) + 2 ≠ 0 := by positivity
    push_cast
    field_simp [h1, h2]
    ring

theorem ana_ex_4_6 :
    Tendsto (fun N : ℕ => ∑ k ∈ Finset.range N, (1 : ℝ) / (((k : ℝ) + 1) * ((k : ℝ) + 2)))
      atTop (nhds 1) := by
  have heq : (fun N : ℕ => ∑ k ∈ Finset.range N, (1 : ℝ) / (((k : ℝ) + 1) * ((k : ℝ) + 2))) =
      (fun N : ℕ => 1 - 1 / ((N : ℝ) + 1)) := funext partial_sum_4_6
  rw [heq]
  have h0 : Tendsto (fun N : ℕ => (1 : ℝ) / ((N : ℝ) + 1)) atTop (nhds 0) :=
    tendsto_one_div_add_atTop_nhds_zero_nat
  simpa using tendsto_const_nhds.sub h0
