import Mathlib.Data.Real.Sqrt
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Topology.MetricSpace.Cauchy

open Filter Topology

theorem ana_ex_3_3 :
    ¬ (∀ a : ℕ → ℝ, Tendsto (fun n => |a (n + 1) - a n|) atTop (nhds 0) → CauchySeq a) := by
  intro h
  have hdiff : Tendsto (fun n : ℕ => |Real.sqrt ((n + 1 : ℕ) : ℝ) - Real.sqrt (n : ℝ)|) atTop (nhds 0) := by
    rw [Metric.tendsto_atTop]
    intro ε hε
    obtain ⟨N, hN⟩ := exists_nat_gt (1 / ε ^ 2)
    refine ⟨max N 1, fun n hn => ?_⟩
    have hn1 : 1 ≤ n := le_trans (le_max_right _ _) hn
    have hnN : N ≤ n := le_trans (le_max_left _ _) hn
    have hsqrt_pos : 0 < Real.sqrt (n : ℝ) := Real.sqrt_pos.mpr (by positivity)
    have hsqrt_le : Real.sqrt (n : ℝ) ≤ Real.sqrt ((n + 1 : ℕ) : ℝ) :=
      Real.sqrt_le_sqrt (by push_cast; linarith)
    have hnonneg : 0 ≤ Real.sqrt ((n + 1 : ℕ) : ℝ) - Real.sqrt (n : ℝ) := sub_nonneg.mpr hsqrt_le
    rw [Real.dist_eq, sub_zero, abs_abs, abs_of_nonneg hnonneg]
    have hsum_pos : 0 < Real.sqrt ((n + 1 : ℕ) : ℝ) + Real.sqrt (n : ℝ) := by linarith
    have hmul : (Real.sqrt ((n + 1 : ℕ) : ℝ) - Real.sqrt (n : ℝ)) *
        (Real.sqrt ((n + 1 : ℕ) : ℝ) + Real.sqrt (n : ℝ)) = 1 := by
      have h1 : Real.sqrt ((n + 1 : ℕ) : ℝ) ^ 2 = (n : ℝ) + 1 := by
        rw [Real.sq_sqrt (by positivity)]; push_cast; ring
      have h2 : Real.sqrt (n : ℝ) ^ 2 = (n : ℝ) := Real.sq_sqrt (by positivity)
      nlinarith
    have hlt_inv : 1 / ε < Real.sqrt (n : ℝ) := by
      have h1 : 1 / ε ^ 2 < (n : ℝ) := lt_of_lt_of_le hN (by exact_mod_cast hnN)
      have h2 : (1 / ε) ^ 2 < Real.sqrt (n : ℝ) ^ 2 := by
        rw [Real.sq_sqrt (by positivity), div_pow, one_pow]
        exact h1
      nlinarith [div_pos one_pos hε]
    have hε_gt : 1 < ε * (Real.sqrt ((n + 1 : ℕ) : ℝ) + Real.sqrt (n : ℝ)) := by
      have : 1 < ε * Real.sqrt (n : ℝ) := by
        have := (div_lt_iff₀ hε).mp hlt_inv
        linarith
      nlinarith
    nlinarith
  have hcauchy : CauchySeq (fun n : ℕ => Real.sqrt (n : ℝ)) := h (fun n => Real.sqrt (n : ℝ)) hdiff
  rw [Metric.cauchySeq_iff] at hcauchy
  rcases hcauchy 1 zero_lt_one with ⟨N, hN⟩
  let m : ℕ := (N + 2) ^ 2
  have hm : N ≤ m := by dsimp [m]; nlinarith
  have hdist : dist (Real.sqrt (m : ℝ)) (Real.sqrt (N : ℝ)) < 1 := hN m hm N le_rfl
  rw [Real.dist_eq] at hdist
  have hsqrt_m : Real.sqrt (m : ℝ) = (N : ℝ) + 2 := by
    have : (m : ℝ) = ((N : ℝ) + 2) ^ 2 := by dsimp [m]; push_cast; ring
    rw [this, Real.sqrt_sq (by positivity)]
  have hsqrt_N : Real.sqrt (N : ℝ) ≤ (N : ℝ) := by
    have hN0 : (0 : ℝ) ≤ (N : ℝ) := Nat.cast_nonneg N
    rcases eq_or_lt_of_le hN0 with h0 | hpos
    · rw [← h0, Real.sqrt_zero]
    · have hN1 : (1 : ℝ) ≤ (N : ℝ) := by
        have : 0 < N := by exact_mod_cast hpos
        exact_mod_cast this
      rw [Real.sqrt_le_iff]
      exact ⟨hN0, by nlinarith⟩
  have hge : 2 ≤ Real.sqrt (m : ℝ) - Real.sqrt (N : ℝ) := by linarith
  have habs : 2 ≤ |Real.sqrt (m : ℝ) - Real.sqrt (N : ℝ)| := le_trans hge (le_abs_self _)
  linarith
