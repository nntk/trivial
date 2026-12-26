import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.Calculus.MeanValue

/-- Guided Proof `ana_gp_7_1`:
    By the Mean Value Theorem, `|sin x - sin y| ≤ |x - y|` for all `x, y ∈ ℝ`. -/
theorem ana_gp_7_1 (x y : ℝ) :
    |Real.sin x - Real.sin y| ≤ |x - y| := by
  have hbound : ∀ z : ℝ, ‖deriv Real.sin z‖ ≤ 1 := by
    intro z
    rw [Real.deriv_sin, Real.norm_eq_abs]
    exact Real.abs_cos_le_one z
  have h := Convex.norm_image_sub_le_of_norm_deriv_le
    (fun z _ => Real.differentiableAt_sin)
    (fun z _ => hbound z)
    convex_univ (Set.mem_univ y) (Set.mem_univ x)
  simpa [Real.norm_eq_abs] using h
