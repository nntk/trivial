import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Topology.MetricSpace.Basic

open Set Metric Real

theorem ana_ex_5_1 :
    ¬ (∀ f : ℝ → ℝ,
        ContinuousOn f (Ioo 0 1) →
        (∃ M : ℝ, ∀ x ∈ Ioo (0 : ℝ) 1, |f x| ≤ M) →
        UniformContinuousOn f (Ioo 0 1)) := by
  intro h
  let f : ℝ → ℝ := fun x => Real.sin (1 / x)
  have hf_cont : ContinuousOn f (Ioo 0 1) := by
    refine Real.continuous_sin.comp_continuousOn ?_
    exact continuousOn_const.div continuousOn_id (fun x hx => ne_of_gt hx.1)
  have hf_bdd : ∃ M : ℝ, ∀ x ∈ Ioo (0 : ℝ) 1, |f x| ≤ M :=
    ⟨1, fun x _ => Real.abs_sin_le_one (1 / x)⟩
  have hf_unif : UniformContinuousOn f (Ioo 0 1) := h f hf_cont hf_bdd
  rw [Metric.uniformContinuousOn_iff] at hf_unif
  obtain ⟨δ, hδ_pos, hδ⟩ := hf_unif (1 / 2) (by norm_num)
  have hpi : (0 : ℝ) < Real.pi := Real.pi_pos
  have h2pi_pos : (0 : ℝ) < 2 * Real.pi := by positivity
  obtain ⟨n, hn⟩ := exists_nat_gt (1 / (2 * Real.pi * δ) + 1 / (2 * Real.pi))
  let a : ℝ := 2 * Real.pi * n
  let b : ℝ := 2 * Real.pi * n + Real.pi / 2
  have ha_gt1 : 1 < a := by
    have h1 : 1 / (2 * Real.pi) < (n : ℝ) := by
      have : (0 : ℝ) < 1 / (2 * Real.pi * δ) := by positivity
      linarith
    have h2 : 1 < (n : ℝ) * (2 * Real.pi) := (div_lt_iff₀ h2pi_pos).mp h1
    dsimp only [a]
    linarith
  have ha_gt_inv_delta : 1 / δ < a := by
    have h1 : 1 / (2 * Real.pi * δ) < (n : ℝ) := by
      have : (0 : ℝ) < 1 / (2 * Real.pi) := by positivity
      linarith
    have h2 : 1 < (n : ℝ) * (2 * Real.pi * δ) := (div_lt_iff₀ (by positivity)).mp h1
    rw [div_lt_iff₀ hδ_pos]
    dsimp only [a]
    linarith
  have hb_gt1 : 1 < b := by
    dsimp only [b]
    have : 0 < Real.pi / 2 := half_pos hpi
    dsimp only [a] at ha_gt1
    linarith
  have ha_pos : 0 < a := by linarith
  have hb_pos : 0 < b := by linarith
  let x : ℝ := 1 / a
  let y : ℝ := 1 / b
  have hx_mem : x ∈ Ioo (0 : ℝ) 1 := ⟨one_div_pos.mpr ha_pos, (div_lt_one ha_pos).mpr ha_gt1⟩
  have hy_mem : y ∈ Ioo (0 : ℝ) 1 := ⟨one_div_pos.mpr hb_pos, (div_lt_one hb_pos).mpr hb_gt1⟩
  have hdist : dist x y < δ := by
    have hab : a < b := by
      dsimp only [a, b]
      have : 0 < Real.pi / 2 := half_pos hpi
      linarith
    have hxy_pos : 0 < x - y := sub_pos.mpr (one_div_lt_one_div_of_lt ha_pos hab)
    rw [Real.dist_eq, abs_of_pos hxy_pos]
    have h1b : 0 < 1 / b := one_div_pos.mpr hb_pos
    have h1a : 1 / a < δ := by
      rw [div_lt_iff₀ ha_pos]
      have := (div_lt_iff₀ hδ_pos).mp ha_gt_inv_delta
      linarith
    dsimp only [x, y]
    linarith
  have hfx : f x = 0 := by
    simp only [f, x, one_div_one_div, a]
    have : 2 * Real.pi * (n : ℝ) = 0 + (n : ℝ) * (2 * Real.pi) := by ring
    rw [this, Real.sin_add_nat_mul_two_pi, Real.sin_zero]
  have hfy : f y = 1 := by
    simp only [f, y, one_div_one_div, b]
    have : 2 * Real.pi * (n : ℝ) + Real.pi / 2 = Real.pi / 2 + (n : ℝ) * (2 * Real.pi) := by ring
    rw [this, Real.sin_add_nat_mul_two_pi, Real.sin_pi_div_two]
  have hcontra := hδ x hx_mem y hy_mem hdist
  rw [hfx, hfy, Real.dist_eq, zero_sub, abs_neg, abs_one] at hcontra
  norm_num at hcontra
