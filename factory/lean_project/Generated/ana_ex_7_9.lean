import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.Calculus.Deriv.Pow

/-- Analysis 1 Exercise `ana_ex_7_9`:
    Second-order Taylor / MVT lower bound: for all `x ≥ 0`,
    `exp(x) ≥ 1 + x + x^2 / 2`. -/
theorem ana_ex_7_9 :
    ∀ x : ℝ, 0 ≤ x → 1 + x + x ^ 2 / 2 ≤ Real.exp x := by
  intro x hx
  let g : ℝ → ℝ := fun t => Real.exp t - (1 + t + t ^ 2 / 2)
  have hg_deriv : ∀ t : ℝ, HasDerivAt g (Real.exp t - (1 + t)) t := by
    intro t
    have h1 : HasDerivAt (fun u : ℝ => Real.exp u) (Real.exp t) t := Real.hasDerivAt_exp t
    have h2 : HasDerivAt (fun u : ℝ => 1 + u + u ^ 2 / 2) (1 + t) t := by
      have hsq : HasDerivAt (fun u : ℝ => u ^ 2 / 2) t t := by
        convert (hasDerivAt_pow 2 t).div_const (2 : ℝ) using 1
        ring
      simpa using ((hasDerivAt_const t (1 : ℝ)).add (hasDerivAt_id t)).add hsq
    exact h1.sub h2
  have hg_cont : ContinuousOn g (Set.Ici 0) :=
    (continuous_iff_continuousAt.mpr fun t => (hg_deriv t).continuousAt).continuousOn
  have hg_mono : MonotoneOn g (Set.Ici 0) := by
    apply monotoneOn_of_deriv_nonneg (convex_Ici (0 : ℝ)) hg_cont
    · intro t _
      exact (hg_deriv t).differentiableAt.differentiableWithinAt
    · intro t _
      rw [(hg_deriv t).deriv]
      linarith [Real.add_one_le_exp t]
  have hle := hg_mono Set.left_mem_Ici hx hx
  simp only [g, Real.exp_zero, zero_pow (by decide : 2 ≠ 0), zero_div, add_zero, sub_self] at hle
  linarith
