import Mathlib.Analysis.Calculus.MeanValue

/-- Guided Proof `ana_gp_7_3`:
    If `f : ℝ → ℝ` is differentiable on `(a; b)` with `f'(x) > 0` for all `x ∈ (a; b)`,
    then `f` is strictly increasing on `(a; b)`. -/
theorem ana_gp_7_3
    (f : ℝ → ℝ) (a b : ℝ)
    (hdiff : ∀ x ∈ Set.Ioo a b, DifferentiableAt ℝ f x)
    (hpos : ∀ x ∈ Set.Ioo a b, 0 < deriv f x) :
    StrictMonoOn f (Set.Ioo a b) := by
  exact strictMonoOn_of_deriv_pos (convex_Ioo a b)
    (fun x hx => (hdiff x hx).continuousAt.continuousWithinAt)
    (fun x hx => by
      rw [interior_Ioo] at hx
      exact hpos x hx)
