import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum

/-- Guided Proof `ana_gp_7_2`:
    The polynomial `p(x) = x⁵ + 3x + 1` has a unique real root, and it lies in `(-1; 0)`. -/
theorem ana_gp_7_2 :
    (∃! x : ℝ, x ^ 5 + 3 * x + 1 = 0) ∧
    (∀ x : ℝ, x ^ 5 + 3 * x + 1 = 0 → x ∈ Set.Ioo (-1 : ℝ) 0) := by
  let p : ℝ → ℝ := fun x => x ^ 5 + 3 * x + 1
  have hcont : ContinuousOn p (Set.Icc (-1 : ℝ) 0) := by
    fun_prop
  have hp_neg : p (-1) < 0 := by simp only [p]; norm_num
  have hp_pos : 0 < p 0 := by simp only [p]; norm_num
  have hmem : (0 : ℝ) ∈ Set.Icc (p (-1)) (p 0) := ⟨le_of_lt hp_neg, le_of_lt hp_pos⟩
  obtain ⟨c, hcIcc, hpc⟩ := intermediate_value_Icc (by norm_num : (-1 : ℝ) ≤ 0) hcont hmem
  have hc_oo : c ∈ Set.Ioo (-1 : ℝ) 0 := by
    refine ⟨lt_of_le_of_ne hcIcc.1 ?_, lt_of_le_of_ne hcIcc.2 ?_⟩
    · intro h; rw [← h] at hpc; linarith
    · intro h; rw [h] at hpc; linarith
  have hstrict : StrictMono p := by
    intro a b hab
    simp only [p]
    have hpow : a ^ 5 < b ^ 5 := Odd.strictMono_pow (by decide : Odd 5) hab
    linarith
  have huniq : ∀ y : ℝ, y ^ 5 + 3 * y + 1 = 0 → y = c := fun y hy =>
    hstrict.injective (hy.trans hpc.symm)
  exact ⟨⟨c, hpc, huniq⟩, fun y hy => huniq y hy ▸ hc_oo⟩
