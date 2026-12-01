import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas

open Filter Topology

theorem ana_ex_3_5 (a : ℕ → ℝ) (L : ℝ) (h : Tendsto a atTop (nhds L)) :
    ∃ B : ℝ, 0 < B ∧ ∀ n : ℕ, |a n| ≤ B := by
  rw [Metric.tendsto_atTop] at h
  rcases h 1 zero_lt_one with ⟨N, hN⟩
  have hfin : ∀ k : ℕ, ∃ M : ℝ, ∀ n < k, |a n| ≤ M := by
    intro k
    induction k with
    | zero => exact ⟨0, fun n hn => absurd hn (Nat.not_lt_zero n)⟩
    | succ k ih =>
      rcases ih with ⟨M, hM⟩
      refine ⟨max M |a k|, fun n hn => ?_⟩
      rcases Nat.lt_succ_iff_lt_or_eq.mp hn with hlt | rfl
      · exact le_trans (hM n hlt) (le_max_left _ _)
      · exact le_max_right _ _
  rcases hfin N with ⟨M, hM⟩
  refine ⟨max M (|L| + 1), lt_of_lt_of_le (by positivity) (le_max_right _ _), fun n => ?_⟩
  by_cases hn : n < N
  · exact le_trans (hM n hn) (le_max_left _ _)
  · have hge : N ≤ n := Nat.le_of_not_lt hn
    have hdist : |a n - L| < 1 := by
      simpa [Real.dist_eq] using hN n hge
    have h1 := abs_lt.mp hdist
    have habs : |a n| ≤ |L| + 1 := abs_le.mpr ⟨by linarith [neg_abs_le L], by linarith [le_abs_self L]⟩
    exact le_trans habs (le_max_right _ _)
