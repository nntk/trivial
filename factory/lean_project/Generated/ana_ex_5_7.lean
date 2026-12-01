import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Topology.Instances.Real.Lemmas

open Set

theorem ana_ex_5_7 (a b c : ℝ) :
    ∃ x : ℝ, x ^ 3 + a * x ^ 2 + b * x + c = 0 := by
  let p : ℝ → ℝ := fun x => x ^ 3 + a * x ^ 2 + b * x + c
  have hp_cont : Continuous p := by
    refine (((continuous_id.pow 3).add (continuous_const.mul (continuous_id.pow 2))).add
      (continuous_const.mul continuous_id)).add continuous_const
  let M : ℝ := |a| + |b| + |c| + 1
  have hM_ge1 : 1 ≤ M := by
    dsimp only [M]
    linarith [abs_nonneg a, abs_nonneg b, abs_nonneg c]
  have hM_nonneg : 0 ≤ M := by linarith
  have hM_le_sq : M ≤ M ^ 2 := by
    nlinarith
  have h1_le_sq : 1 ≤ M ^ 2 := by linarith
  have hbound : ∀ s : ℝ, |s| = M → |a * s ^ 2 + b * s + c| ≤ (|a| + |b| + |c|) * M ^ 2 := by
    intro s hs
    have hs2 : |s ^ 2| = M ^ 2 := by rw [abs_pow, hs]
    have h_tri : |a * s ^ 2 + b * s + c| ≤ |a| * M ^ 2 + |b| * M + |c| := by
      calc
        |a * s ^ 2 + b * s + c|
            ≤ |a * s ^ 2 + b * s| + |c| := abs_add_le _ _
        _ ≤ (|a * s ^ 2| + |b * s|) + |c| := by linarith [abs_add_le (a * s ^ 2) (b * s)]
        _ = |a| * M ^ 2 + |b| * M + |c| := by rw [abs_mul, abs_mul, hs2, hs]
    have hb_le : |b| * M ≤ |b| * M ^ 2 := mul_le_mul_of_nonneg_left hM_le_sq (abs_nonneg b)
    have hc_le : |c| ≤ |c| * M ^ 2 := by
      calc |c| = |c| * 1 := (mul_one _).symm
        _ ≤ |c| * M ^ 2 := mul_le_mul_of_nonneg_left h1_le_sq (abs_nonneg c)
    linarith
  have hpos : 0 ≤ p M := by
    have hb := hbound M (abs_of_nonneg hM_nonneg)
    have hle := (abs_le.mp hb).1
    have hM3 : M ^ 3 = (|a| + |b| + |c|) * M ^ 2 + M ^ 2 := by dsimp only [M]; ring
    dsimp only [p]
    linarith
  have hneg : p (-M) ≤ 0 := by
    have hb := hbound (-M) (by rw [abs_neg, abs_of_nonneg hM_nonneg])
    have hle := (abs_le.mp hb).2
    have hM3 : (-M) ^ 3 = -((|a| + |b| + |c|) * M ^ 2 + M ^ 2) := by dsimp only [M]; ring
    dsimp only [p]
    linarith
  have hmem : (0 : ℝ) ∈ Icc (p (-M)) (p M) := ⟨hneg, hpos⟩
  obtain ⟨x, _, hx⟩ := intermediate_value_Icc (by linarith : -M ≤ M) hp_cont.continuousOn hmem
  exact ⟨x, hx⟩
