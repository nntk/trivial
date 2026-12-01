import Mathlib.Topology.MetricSpace.Basic

open Metric

theorem ana_ex_5_5 (f : ℝ → ℝ) (L : ℝ) (hL : 0 ≤ L)
    (hlip : ∀ x y : ℝ, |f x - f y| ≤ L * |x - y|) :
    UniformContinuous f := by
  rw [Metric.uniformContinuous_iff]
  intro ε hε
  have hL1 : 0 < L + 1 := by linarith [hL]
  refine ⟨ε / (L + 1), div_pos hε hL1, ?_⟩
  intro x y hxy
  rw [Real.dist_eq] at hxy ⊢
  have h1 : (L + 1) * |x - y| < ε := by
    have := (lt_div_iff₀ hL1).mp hxy
    linarith
  have h2 : L * |x - y| ≤ (L + 1) * |x - y| :=
    mul_le_mul_of_nonneg_right (by linarith) (abs_nonneg _)
  linarith [hlip x y]
