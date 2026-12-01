import Mathlib.MeasureTheory.Integral.FundThmCalculus
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.Calculus.Deriv.Pow

/-- Analysis 1 Exercise `ana_ex_8_2`:
    For `F(x) = ∫_0^{x^2} cos(t^2) dt`, `F'(x) = 2x cos(x^4)` for all `x ∈ ℝ`. -/
theorem ana_ex_8_2 :
    ∀ x : ℝ,
      HasDerivAt (fun u : ℝ => ∫ t in (0 : ℝ)..(u ^ 2), Real.cos (t ^ 2))
        (2 * x * Real.cos (x ^ 4)) x := by
  intro x
  let g : ℝ → ℝ := fun t => Real.cos (t ^ 2)
  have hg : Continuous g := Real.continuous_cos.comp (continuous_pow 2)
  have hH : HasDerivAt (fun u : ℝ => ∫ t in (0 : ℝ)..u, g t) (g (x ^ 2)) (x ^ 2) :=
    intervalIntegral.integral_hasDerivAt_right
      (hg.intervalIntegrable 0 (x ^ 2))
      (hg.stronglyMeasurableAtFilter MeasureTheory.volume (nhds (x ^ 2)))
      hg.continuousAt
  have hsq : HasDerivAt (fun u : ℝ => u ^ 2) (2 * x) x := by
    simpa using hasDerivAt_pow 2 x
  have hcomp : HasDerivAt (fun u : ℝ => ∫ t in (0 : ℝ)..(u ^ 2), g t) (g (x ^ 2) * (2 * x)) x :=
    HasDerivAt.comp (h₂ := fun u : ℝ => ∫ t in (0 : ℝ)..u, g t) (h := fun u : ℝ => u ^ 2) x hH hsq
  convert hcomp using 1
  simp only [g]
  have hpow : (x ^ 2) ^ 2 = x ^ 4 := by ring
  rw [hpow]
  ring
