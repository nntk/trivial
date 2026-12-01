import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Topology

private lemma sq_le_two_pow (k : ℕ) (hk : 4 ≤ k) : k ^ 2 ≤ 2 ^ k := by
  induction k, hk using Nat.le_induction with
  | base => norm_num
  | succ m hm ih =>
    have h2m : 2 * m + 1 ≤ m ^ 2 := by nlinarith
    calc (m + 1) ^ 2 = m ^ 2 + (2 * m + 1) := by ring
      _ ≤ m ^ 2 + m ^ 2 := Nat.add_le_add_left h2m _
      _ = 2 * m ^ 2 := by ring
      _ ≤ 2 * 2 ^ m := Nat.mul_le_mul_left 2 ih
      _ = 2 ^ (m + 1) := by ring

theorem ana_ex_4_1 :
    Tendsto (fun k : ℕ => |(((k + 1 : ℕ) : ℝ) ^ 2 / (3 : ℝ) ^ (k + 1)) / ((k : ℝ) ^ 2 / (3 : ℝ) ^ k)|)
      atTop (nhds (1 / 3 : ℝ)) ∧
    Summable (fun k : ℕ => |(k : ℝ) ^ 2 / (3 : ℝ) ^ k|) := by
  constructor
  · have hlim : Tendsto (fun k : ℕ => (1 + 1 / (k : ℝ)) ^ 2 / 3) atTop (nhds (1 / 3 : ℝ)) := by
      have h1 : Tendsto (fun k : ℕ => (1 : ℝ) / (k : ℝ)) atTop (nhds 0) :=
        tendsto_one_div_atTop_nhds_zero_nat
      have h2 : Tendsto (fun k : ℕ => (1 + 1 / (k : ℝ)) ^ 2 / 3) atTop (nhds ((1 + 0) ^ 2 / 3)) :=
        ((tendsto_const_nhds.add h1).pow 2).div_const 3
      simpa using h2
    refine hlim.congr' ?_
    filter_upwards [eventually_ge_atTop 1] with k hk
    have hk_pos : (0 : ℝ) < (k : ℝ) := by positivity
    have h3_pos : (0 : ℝ) < (3 : ℝ) ^ k := by positivity
    have hnonneg : 0 ≤ (((k + 1 : ℕ) : ℝ) ^ 2 / (3 : ℝ) ^ (k + 1)) / ((k : ℝ) ^ 2 / (3 : ℝ) ^ k) := by
      positivity
    rw [abs_of_nonneg hnonneg, pow_succ]
    push_cast
    field_simp
    ring
  · rw [← summable_nat_add_iff 4]
    refine Summable.of_nonneg_of_le (fun k => abs_nonneg _) (fun k => ?_)
      ((summable_geometric_of_lt_one (by norm_num) (by norm_num : (2 / 3 : ℝ) < 1)).comp_injective
        (add_left_injective 4))
    have hnonneg : 0 ≤ ((k + 4 : ℕ) : ℝ) ^ 2 / (3 : ℝ) ^ (k + 4) := by positivity
    rw [abs_of_nonneg hnonneg]
    have hsq : ((k + 4 : ℕ) : ℝ) ^ 2 ≤ (2 : ℝ) ^ (k + 4) := by
      exact_mod_cast sq_le_two_pow (k + 4) (Nat.le_add_left 4 k)
    calc ((k + 4 : ℕ) : ℝ) ^ 2 / (3 : ℝ) ^ (k + 4)
        ≤ (2 : ℝ) ^ (k + 4) / (3 : ℝ) ^ (k + 4) := by gcongr
      _ = (2 / 3 : ℝ) ^ (k + 4) := by rw [div_pow]
