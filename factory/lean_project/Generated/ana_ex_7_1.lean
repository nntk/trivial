import Mathlib.Analysis.Calculus.Deriv.Pow
import Mathlib.Analysis.Calculus.LocalExtr.Basic

/-- Counterexample for Analysis 1 Exercise `ana_ex_7_1`:
    It is FALSE that a differentiable function `f : ℝ → ℝ` with `f'(x₀) = 0`
    always has a local minimum or local maximum at `x₀`.
    Witness: `f(x) = x^3` at `x₀ = 0`. -/
theorem ana_ex_7_1 :
    ¬ (∀ (f : ℝ → ℝ) (x₀ : ℝ),
        Differentiable ℝ f → deriv f x₀ = 0 → IsLocalMin f x₀ ∨ IsLocalMax f x₀) := by
  intro h
  let f : ℝ → ℝ := fun x => x ^ 3
  have hdiff : Differentiable ℝ f := differentiable_pow 3
  have hderiv : deriv f 0 = 0 := by
    rw [(hasDerivAt_pow 3 (0 : ℝ)).deriv]
    norm_num
  rcases h f 0 hdiff hderiv with hmin | hmax
  · rw [IsLocalMin, IsMinFilter, Filter.Eventually, Metric.mem_nhds_iff] at hmin
    rcases hmin with ⟨ε, hε, hball⟩
    have hmem : -(ε / 2) ∈ Metric.ball (0 : ℝ) ε := by
      rw [Metric.mem_ball, Real.dist_eq, sub_zero, abs_neg, abs_of_pos (half_pos hε)]
      linarith
    have hle : f 0 ≤ f (-(ε / 2)) := hball hmem
    simp only [f] at hle
    have hpos : (0 : ℝ) < (ε / 2) ^ 3 := pow_pos (half_pos hε) 3
    linarith [show (-(ε / 2)) ^ 3 = -((ε / 2) ^ 3) by ring]
  · rw [IsLocalMax, IsMaxFilter, Filter.Eventually, Metric.mem_nhds_iff] at hmax
    rcases hmax with ⟨ε, hε, hball⟩
    have hmem : ε / 2 ∈ Metric.ball (0 : ℝ) ε := by
      rw [Metric.mem_ball, Real.dist_eq, sub_zero, abs_of_pos (half_pos hε)]
      linarith
    have hle : f (ε / 2) ≤ f 0 := hball hmem
    simp only [f] at hle
    have hpos : (0 : ℝ) < (ε / 2) ^ 3 := pow_pos (half_pos hε) 3
    linarith
