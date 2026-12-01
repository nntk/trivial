import Mathlib.Topology.MetricSpace.Basic
import Mathlib.Topology.Compactness.Compact
import Mathlib.Topology.UniformSpace.HeineCantor
import Mathlib.Topology.Instances.Real.Lemmas

open Filter Set Metric

theorem ana_ex_5_4 (f : ℝ → ℝ) (L : ℝ)
    (hf : ContinuousOn f (Ici 0))
    (hlim : Tendsto f atTop (nhds L)) :
    UniformContinuousOn f (Ici 0) := by
  rw [Metric.uniformContinuousOn_iff]
  intro ε hε
  rw [Metric.tendsto_atTop] at hlim
  obtain ⟨R₀, hR₀⟩ := hlim (ε / 2) (half_pos hε)
  let R : ℝ := max R₀ 0
  have hR_ge : ∀ x, R ≤ x → dist (f x) L < ε / 2 := fun x hx =>
    hR₀ x (le_trans (le_max_left R₀ 0) hx)
  have hf_icc : ContinuousOn f (Icc 0 (R + 1)) :=
    hf.mono (fun x hx => hx.1)
  have hf_unif : UniformContinuousOn f (Icc 0 (R + 1)) :=
    isCompact_Icc.uniformContinuousOn_of_continuous hf_icc
  rw [Metric.uniformContinuousOn_iff] at hf_unif
  obtain ⟨δ₁, hδ₁_pos, hδ₁⟩ := hf_unif ε hε
  refine ⟨min δ₁ 1, lt_min hδ₁_pos zero_lt_one, ?_⟩
  intro x hx y hy hxy
  have hxy_δ₁ : dist x y < δ₁ := lt_of_lt_of_le hxy (min_le_left _ _)
  have hxy_1 : |x - y| < 1 := by
    rw [← Real.dist_eq]
    exact lt_of_lt_of_le hxy (min_le_right _ _)
  by_cases hxr : x ≤ R
  · have hyr : y ≤ R + 1 := by
      have := (abs_lt.mp hxy_1).1
      linarith
    exact hδ₁ x ⟨hx, by linarith⟩ y ⟨hy, hyr⟩ hxy_δ₁
  · push_neg at hxr
    by_cases hyr : y ≤ R
    · have hxr1 : x ≤ R + 1 := by
        have := (abs_lt.mp hxy_1).2
        linarith
      exact hδ₁ x ⟨hx, hxr1⟩ y ⟨hy, by linarith⟩ hxy_δ₁
    · push_neg at hyr
      calc
        dist (f x) (f y) ≤ dist (f x) L + dist L (f y) := dist_triangle _ _ _
        _ = dist (f x) L + dist (f y) L := by rw [dist_comm L (f y)]
        _ < ε / 2 + ε / 2 := add_lt_add (hR_ge x hxr.le) (hR_ge y hyr.le)
        _ = ε := add_halves ε
