import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum

/-- Guided Proof `ana_gp_5_3` (Fixpunktsatz auf `[0; 1]`):
    Every continuous self-map `f : [0; 1] → [0; 1]` has a fixed point `c ∈ [0; 1]`. -/
theorem ana_gp_5_3
    (f : ℝ → ℝ)
    (hf : ContinuousOn f (Set.Icc (0 : ℝ) 1))
    (hmaps : Set.MapsTo f (Set.Icc (0 : ℝ) 1) (Set.Icc (0 : ℝ) 1)) :
    ∃ c ∈ Set.Icc (0 : ℝ) 1, f c = c := by
  let g : ℝ → ℝ := fun x => f x - x
  have hg : ContinuousOn g (Set.Icc (0 : ℝ) 1) := hf.sub continuousOn_id
  have hf0 : 0 ≤ f 0 := (hmaps ⟨le_refl 0, by norm_num⟩).1
  have hf1 : f 1 ≤ 1 := (hmaps ⟨by norm_num, le_refl 1⟩).2
  have hmem : (0 : ℝ) ∈ Set.Icc (g 1) (g 0) := ⟨by simp [g]; linarith, by simp [g, hf0]⟩
  obtain ⟨c, hc, hgc⟩ := intermediate_value_Icc' (by norm_num : (0 : ℝ) ≤ 1) hg hmem
  exact ⟨c, hc, sub_eq_zero.mp hgc⟩
