import Mathlib.Topology.UniformSpace.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity

/-- Guided Proof `ana_gp_5_1`:
    Every Lipschitz continuous function `f : ℝ → ℝ` is uniformly continuous. -/
theorem ana_gp_5_1
    (f : ℝ → ℝ) (L : ℝ) (hL : 0 < L)
    (hlip : ∀ x y : ℝ, |f x - f y| ≤ L * |x - y|) :
    ∀ ε > 0, ∃ δ > 0, ∀ x y : ℝ, |x - y| < δ → |f x - f y| < ε := by
  intro ε hε
  refine ⟨ε / L, div_pos hε hL, fun x y hxy => ?_⟩
  calc |f x - f y|
      ≤ L * |x - y| := hlip x y
    _ < L * (ε / L) := mul_lt_mul_of_pos_left hxy hL
    _ = ε := mul_div_cancel₀ ε (ne_of_gt hL)
