import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Topology.Instances.Real.Lemmas

open Set

theorem ana_ex_5_3 (f : ℝ → ℝ) (hf : ContinuousOn f (Icc 0 1)) (h01 : f 0 = f 1) :
    ∃ c ∈ Icc (0 : ℝ) (1 / 2), f (c + 1 / 2) = f c := by
  let g : ℝ → ℝ := fun x => f (x + 1 / 2) - f x
  have hg_cont : ContinuousOn g (Icc 0 (1 / 2)) := by
    have h1 : ContinuousOn (fun x => f (x + 1 / 2)) (Icc 0 (1 / 2)) := by
      refine hf.comp (continuousOn_id.add continuousOn_const) ?_
      intro x hx
      exact ⟨by linarith [hx.1], by linarith [hx.2]⟩
    have h2 : ContinuousOn f (Icc 0 (1 / 2)) :=
      hf.mono (fun x hx => ⟨hx.1, by linarith [hx.2]⟩)
    exact h1.sub h2
  have hg_opp : g (1 / 2) = -g 0 := by
    simp only [g]
    have h12 : (1 / 2 : ℝ) + 1 / 2 = 1 := by norm_num
    rw [h12, zero_add, h01]
    ring
  rcases le_total (g 0) 0 with hle | hge
  · have hmem : (0 : ℝ) ∈ Icc (g 0) (g (1 / 2)) := ⟨hle, by rw [hg_opp]; linarith⟩
    obtain ⟨c, hc, hgc⟩ := intermediate_value_Icc (by norm_num : (0 : ℝ) ≤ 1 / 2) hg_cont hmem
    exact ⟨c, hc, sub_eq_zero.mp hgc⟩
  · have hmem : (0 : ℝ) ∈ Icc (g (1 / 2)) (g 0) := ⟨by rw [hg_opp]; linarith, hge⟩
    obtain ⟨c, hc, hgc⟩ := intermediate_value_Icc' (by norm_num : (0 : ℝ) ≤ 1 / 2) hg_cont hmem
    exact ⟨c, hc, sub_eq_zero.mp hgc⟩
