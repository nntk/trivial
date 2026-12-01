import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Topology

private lemma partial_sum_tele_4_9 (N : ℕ) :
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

theorem ana_ex_4_9 :
    Summable (fun k : ℕ => (1 : ℝ) / (((k : ℝ) + 1) ^ 2 + ((k : ℝ) + 1) + 1)) := by
  have htele_sum : Summable (fun k : ℕ => (1 : ℝ) / (((k : ℝ) + 1) * ((k : ℝ) + 2))) := by
    refine summable_of_sum_range_le (c := 1) (fun k => by positivity) (fun N => ?_)
    rw [partial_sum_tele_4_9]
    have hpos : (0 : ℝ) ≤ 1 / ((N : ℝ) + 1) := by positivity
    linarith
  refine Summable.of_nonneg_of_le (fun k => by positivity) (fun k => ?_) htele_sum
  have hpos : (0 : ℝ) < ((k : ℝ) + 1) * ((k : ℝ) + 2) := by positivity
  have hle : ((k : ℝ) + 1) * ((k : ℝ) + 2) ≤ ((k : ℝ) + 1) ^ 2 + ((k : ℝ) + 1) + 1 := by
    nlinarith
  exact one_div_le_one_div_of_le hpos hle
