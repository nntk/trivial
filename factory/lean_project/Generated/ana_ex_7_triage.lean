import Mathlib.Analysis.Calculus.ContDiff.Basic
import Mathlib.Analysis.Calculus.Deriv.Pow
import Mathlib.Analysis.Calculus.LocalExtr.Basic
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Positivity

/-- Analysis 1 Exercise `ana_ex_7_triage`:
    Counterexample showing `f'(x₀) = 0` and `f''(x₀) = 0` for a twice continuously
    differentiable function `f` does NOT rule out a local extremum.
    Witness: `f(x) = x^4` at `x₀ = 0`, which is `C²` and has a global (hence local) minimum. -/
theorem ana_ex_7_triage :
    ¬ (∀ (f : ℝ → ℝ) (x₀ : ℝ),
        ContDiff ℝ 2 f →
        deriv f x₀ = 0 →
        deriv (deriv f) x₀ = 0 →
        ¬ IsLocalMin f x₀ ∧ ¬ IsLocalMax f x₀) := by
  intro h
  let f : ℝ → ℝ := fun x => x ^ 4
  have hc2 : ContDiff ℝ 2 f := contDiff_id.pow 4
  have hderiv_fn : deriv f = fun x => 4 * x ^ 3 := by
    ext x
    rw [(hasDerivAt_pow 4 x).deriv]
    ring
  have hderiv0 : deriv f 0 = 0 := by
    rw [hderiv_fn]
    norm_num
  have hderiv2 : deriv (deriv f) 0 = 0 := by
    rw [hderiv_fn, ((hasDerivAt_pow 3 (0 : ℝ)).const_mul 4).deriv]
    norm_num
  have hmin : IsLocalMin f 0 := by
    refine Filter.Eventually.of_forall (fun x => ?_)
    simp only [f]
    norm_num
    positivity
  exact (h f 0 hc2 hderiv0 hderiv2).1 hmin
