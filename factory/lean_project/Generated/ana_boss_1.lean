import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum

/-- Proof Boss `ana_boss_1` (Fixpunkt auf dem Einheitsintervall):
    Every continuous function `f : [0; 1] → ℝ` with `f(0) > 0` and `f(1) < 1`
    has a fixed point `c ∈ (0; 1)` satisfying `f(c) = c`. -/
theorem ana_boss_1
    (f : ℝ → ℝ)
    (hf : ContinuousOn f (Set.Icc (0 : ℝ) 1))
    (h0 : 0 < f 0)
    (h1 : f 1 < 1) :
    ∃ c ∈ Set.Ioo (0 : ℝ) 1, f c = c := by
  let h : ℝ → ℝ := fun x => f x - x
  have hh : ContinuousOn h (Set.Icc (0 : ℝ) 1) := hf.sub continuousOn_id
  have hh0 : 0 < h 0 := by simp [h, h0]
  have hh1 : h 1 < 0 := by simp [h]; linarith
  have hmem : (0 : ℝ) ∈ Set.Icc (h 1) (h 0) := ⟨le_of_lt hh1, le_of_lt hh0⟩
  obtain ⟨c, hcIcc, hhc⟩ := intermediate_value_Icc' (by norm_num : (0 : ℝ) ≤ 1) hh hmem
  have hne0 : c ≠ 0 := by
    intro heq
    rw [heq] at hhc
    linarith
  have hne1 : c ≠ 1 := by
    intro heq
    rw [heq] at hhc
    linarith
  refine ⟨c, ⟨lt_of_le_of_ne hcIcc.1 (Ne.symm hne0), lt_of_le_of_ne hcIcc.2 hne1⟩, ?_⟩
  simp only [h, sub_eq_zero] at hhc
  exact hhc
