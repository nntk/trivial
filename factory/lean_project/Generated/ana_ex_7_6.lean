import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.Calculus.MeanValue

/-- Analysis 1 Exercise `ana_ex_7_6`:
    By the Mean Value Theorem, `|sin x - sin y| ≤ |x - y|` for all `x, y ∈ ℝ`. -/
theorem ana_ex_7_6 :
    ∀ x y : ℝ, |Real.sin x - Real.sin y| ≤ |x - y| := by
  intro x y
  have h := Convex.norm_image_sub_le_of_norm_deriv_le (f := Real.sin) (s := Set.univ) (C := 1)
    (fun _ _ => Real.differentiableAt_sin)
    (fun z _ => by rw [Real.deriv_sin, Real.norm_eq_abs]; exact Real.abs_cos_le_one z)
    convex_univ (Set.mem_univ y) (Set.mem_univ x)
  simpa only [Real.norm_eq_abs, one_mul] using h
