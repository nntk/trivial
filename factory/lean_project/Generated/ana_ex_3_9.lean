import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Topology

theorem ana_ex_3_9 (a : ℕ → ℝ) (q C : ℝ)
    (hq0 : 0 ≤ q) (hq1 : q < 1) (hC : 0 ≤ C)
    (hstep : ∀ n : ℕ, |a (n + 1) - a n| ≤ q ^ n * C) :
    CauchySeq a ∧ ∃ L : ℝ, Tendsto a atTop (nhds L) := by
  have h1q : 0 < 1 - q := by linarith
  have htele : ∀ n k : ℕ, |a (n + k) - a n| ≤ (C / (1 - q)) * (q ^ n - q ^ (n + k)) := by
    intro n k
    induction k with
    | zero => simp
    | succ k ih =>
      have htri : |a (n + (k + 1)) - a n| ≤ |a (n + k + 1) - a (n + k)| + |a (n + k) - a n| := by
        simpa [Nat.add_assoc, sub_add_sub_cancel] using
          abs_add_le (a (n + k + 1) - a (n + k)) (a (n + k) - a n)
      have h1 : |a (n + k + 1) - a (n + k)| ≤ q ^ (n + k) * C := hstep (n + k)
      have hident : q ^ (n + k) * C + (C / (1 - q)) * (q ^ n - q ^ (n + k)) =
          (C / (1 - q)) * (q ^ n - q ^ (n + (k + 1))) := by
        rw [show n + (k + 1) = (n + k) + 1 by omega, pow_succ]
        have hne : 1 - q ≠ 0 := ne_of_gt h1q
        field_simp [hne]
        ring
      linarith
  have hbound : ∀ n m : ℕ, n ≤ m → |a m - a n| ≤ (C / (1 - q)) * q ^ n := by
    intro n m hnm
    have hm : n + (m - n) = m := Nat.add_sub_of_le hnm
    have h1 := htele n (m - n)
    rw [hm] at h1
    have hq_nonneg : 0 ≤ q ^ m := pow_nonneg hq0 m
    have hC_nonneg : 0 ≤ C / (1 - q) := div_nonneg hC (le_of_lt h1q)
    have h2 : (C / (1 - q)) * (q ^ n - q ^ m) ≤ (C / (1 - q)) * q ^ n := by
      nlinarith
    exact le_trans h1 h2
  have hcauchy : CauchySeq a := by
    rw [Metric.cauchySeq_iff]
    intro ε hε
    have htend : Tendsto (fun n : ℕ => (C / (1 - q)) * q ^ n) atTop (nhds 0) := by
      simpa using (tendsto_pow_atTop_nhds_zero_of_lt_one hq0 hq1).const_mul (C / (1 - q))
    rw [Metric.tendsto_atTop] at htend
    rcases htend ε hε with ⟨N, hN⟩
    refine ⟨N, fun m hm n hn => ?_⟩
    have hq_lt : ∀ k ≥ N, (C / (1 - q)) * q ^ k < ε := by
      intro k hk
      have hd := hN k hk
      rw [Real.dist_eq, sub_zero, abs_of_nonneg (by positivity)] at hd
      exact hd
    rcases le_total n m with hnm | hmn
    · rw [Real.dist_eq]
      exact lt_of_le_of_lt (hbound n m hnm) (hq_lt n hn)
    · rw [dist_comm, Real.dist_eq]
      exact lt_of_le_of_lt (hbound m n hmn) (hq_lt m hm)
  exact ⟨hcauchy, cauchySeq_tendsto_of_complete hcauchy⟩
