import Mathlib.Topology.MetricSpace.Basic

open Metric

theorem ana_ex_5_8 (f : ℝ → ℝ) (q : ℝ) (hq0 : 0 ≤ q) (hq1 : q < 1)
    (hcontr : ∀ x y : ℝ, |f x - f y| ≤ q * |x - y|) :
    Continuous f ∧ ∀ x y : ℝ, f x = x → f y = y → x = y := by
  constructor
  · rw [Metric.continuous_iff]
    intro x ε hε
    have hq1_pos : 0 < q + 1 := by linarith
    refine ⟨ε / (q + 1), div_pos hε hq1_pos, ?_⟩
    intro y hy
    rw [Real.dist_eq] at hy ⊢
    have h1 : (q + 1) * |y - x| < ε := by
      have := (lt_div_iff₀ hq1_pos).mp hy
      linarith
    have h2 : q * |y - x| ≤ (q + 1) * |y - x| :=
      mul_le_mul_of_nonneg_right (by linarith) (abs_nonneg _)
    linarith [hcontr y x]
  · intro x y hx hy
    have hle : |x - y| ≤ q * |x - y| := by
      have h := hcontr x y
      rwa [hx, hy] at h
    have hmul : (1 - q) * |x - y| ≤ 0 := by linarith
    have h1q : 0 < 1 - q := sub_pos.mpr hq1
    have habs_le : |x - y| ≤ 0 := nonpos_of_mul_nonpos_right hmul h1q
    have habs_eq : |x - y| = 0 := le_antisymm habs_le (abs_nonneg _)
    exact sub_eq_zero.mp (abs_eq_zero.mp habs_eq)
