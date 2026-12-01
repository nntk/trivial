import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.Analysis.Calculus.MeanValue

/-- Analysis 1 Exercise `ana_ex_7_8`:
    For `f(x) = x + exp(x)`, we have `f'(x) = 1 + exp(x) > 0` for all `x ∈ ℝ`,
    `f` is strictly increasing on `ℝ`, and hence `f` is injective. -/
theorem ana_ex_7_8 :
    let f : ℝ → ℝ := fun x => x + Real.exp x
    (∀ x : ℝ, HasDerivAt f (1 + Real.exp x) x ∧ 0 < 1 + Real.exp x) ∧
    StrictMono f ∧ Function.Injective f := by
  intro f
  have hderiv : ∀ x : ℝ, HasDerivAt f (1 + Real.exp x) x := fun x =>
    (hasDerivAt_id x).add (Real.hasDerivAt_exp x)
  have hpos : ∀ x : ℝ, 0 < 1 + Real.exp x := fun x => by
    linarith [Real.exp_pos x]
  have hmono : StrictMono f := by
    apply strictMono_of_deriv_pos
    intro x
    rw [(hderiv x).deriv]
    exact hpos x
  exact ⟨fun x => ⟨hderiv x, hpos x⟩, hmono, hmono.injective⟩
