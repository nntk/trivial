import Mathlib.Analysis.Calculus.MeanValue

/-- Analysis 1 Exercise `ana_ex_7_5`:
    If `f : ℝ → ℝ` is differentiable everywhere with `f'(x) = 0` for all `x ∈ ℝ`,
    then `f` is constant on `ℝ`. -/
theorem ana_ex_7_5 :
    ∀ (f : ℝ → ℝ), Differentiable ℝ f → (∀ x : ℝ, deriv f x = 0) →
      ∀ x y : ℝ, f x = f y := by
  intro f hdiff hderiv x y
  exact is_const_of_deriv_eq_zero hdiff hderiv x y
