import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.PSeries
import Mathlib.Analysis.NormedSpace.FunctionSeries
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity

/-- Guided Proof `ana_gp_6_1`:
    The function `x ↦ ∑' k : ℕ, cos((k + 1) x) / ((k + 1)² + x²)` is well-defined
    (pointwise summable, uniformly convergent) and continuous on `ℝ` by the Weierstrass M-test. -/
theorem ana_gp_6_1 :
    (∀ x : ℝ, Summable (fun k : ℕ => Real.cos (((k : ℝ) + 1) * x) / (((k : ℝ) + 1) ^ 2 + x ^ 2))) ∧
    Continuous (fun x : ℝ => ∑' k : ℕ, Real.cos (((k : ℝ) + 1) * x) / (((k : ℝ) + 1) ^ 2 + x ^ 2)) := by
  let u : ℕ → ℝ := fun k => 1 / ((k : ℝ) + 1) ^ 2
  have hu : Summable u := by
    have hp : Summable (fun n : ℕ => 1 / (n : ℝ) ^ 2) :=
      Real.summable_one_div_nat_pow.mpr (by norm_num : 1 < 2)
    simpa [u, Nat.cast_add, Nat.cast_one] using (summable_nat_add_iff 1).mpr hp
  have hbound : ∀ (k : ℕ) (x : ℝ),
      ‖Real.cos (((k : ℝ) + 1) * x) / (((k : ℝ) + 1) ^ 2 + x ^ 2)‖ ≤ u k := by
    intro k x
    rw [Real.norm_eq_abs, abs_div]
    have hnum : |Real.cos (((k : ℝ) + 1) * x)| ≤ 1 := Real.abs_cos_le_one _
    have hden_pos : (0 : ℝ) < ((k : ℝ) + 1) ^ 2 := by positivity
    have hden_le : ((k : ℝ) + 1) ^ 2 ≤ ((k : ℝ) + 1) ^ 2 + x ^ 2 := by
      linarith [sq_nonneg x]
    have habs_den : |((k : ℝ) + 1) ^ 2 + x ^ 2| = ((k : ℝ) + 1) ^ 2 + x ^ 2 :=
      abs_of_pos (lt_of_lt_of_le hden_pos hden_le)
    rw [habs_den]
    exact div_le_div₀ (by norm_num) hnum hden_pos hden_le
  refine ⟨fun x => Summable.of_norm_bounded u hu (fun k => hbound k x), ?_⟩
  refine continuous_tsum (fun k => ?_) hu hbound
  apply Continuous.div
  · exact Real.continuous_cos.comp (continuous_const.mul continuous_id)
  · exact continuous_const.add (continuous_pow 2)
  · intro x
    have hk : (0 : ℝ) < (k : ℝ) + 1 := by positivity
    positivity
