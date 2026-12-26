import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum

/-- Guided Proof `ana_gp_5_2` (Sehnen-Satz):
    If `f : [0; 1] → ℝ` is continuous with `f(0) = f(1)`, then there exists
    `c ∈ [0; 1/2]` such that `f(c + 1/2) = f(c)`. -/
theorem ana_gp_5_2
    (f : ℝ → ℝ)
    (hf : ContinuousOn f (Set.Icc (0 : ℝ) 1))
    (heq : f 0 = f 1) :
    ∃ c ∈ Set.Icc (0 : ℝ) (1 / 2), f (c + 1 / 2) = f c := by
  let g : ℝ → ℝ := fun x => f (x + 1 / 2) - f x
  have hshift : ContinuousOn (fun x : ℝ => f (x + 1 / 2)) (Set.Icc (0 : ℝ) (1 / 2)) := by
    apply hf.comp (continuous_id.add continuous_const).continuousOn
    intro x hx
    change x + 1 / 2 ∈ Set.Icc (0 : ℝ) 1
    exact ⟨by linarith [hx.1], by linarith [hx.2]⟩
  have hsub : ContinuousOn f (Set.Icc (0 : ℝ) (1 / 2)) :=
    hf.mono (fun x hx => ⟨hx.1, by linarith [hx.2]⟩)
  have hg : ContinuousOn g (Set.Icc (0 : ℝ) (1 / 2)) := hshift.sub hsub
  have hg_opp : g (1 / 2) = -g 0 := by
    show f (1 / 2 + 1 / 2) - f (1 / 2) = -(f (0 + 1 / 2) - f 0)
    have h1 : (1 / 2 : ℝ) + 1 / 2 = 1 := by norm_num
    have h0 : (0 : ℝ) + 1 / 2 = 1 / 2 := by norm_num
    rw [h1, h0, heq]
    ring
  have h0_mem : ∃ c ∈ Set.Icc (0 : ℝ) (1 / 2), g c = 0 := by
    by_cases hsign : g 0 ≤ 0
    · have hge0 : 0 ≤ g (1 / 2) := by
        rw [hg_opp]
        exact neg_nonneg.mpr hsign
      exact intermediate_value_Icc (by norm_num : (0 : ℝ) ≤ 1 / 2) hg ⟨hsign, hge0⟩
    · have hpos : 0 < g 0 := lt_of_not_ge hsign
      have hle0 : g (1 / 2) ≤ 0 := by
        rw [hg_opp]
        exact le_of_lt (neg_lt_zero.mpr hpos)
      exact intermediate_value_Icc' (by norm_num : (0 : ℝ) ≤ 1 / 2) hg ⟨hle0, le_of_lt hpos⟩
  obtain ⟨c, hc, hgc⟩ := h0_mem
  exact ⟨c, hc, sub_eq_zero.mp hgc⟩
