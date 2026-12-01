import Mathlib.Analysis.SpecialFunctions.Log.Deriv
import Mathlib.Analysis.Calculus.MeanValue

/-- Analysis 1 Exercise `ana_ex_7_4`:
    For all `x > 0`, `x - x^2 / 2 < log(1 + x) < x - x^2 / 2 + x^3 / 3`. -/
theorem ana_ex_7_4 :
    ∀ x : ℝ, 0 < x →
      x - x ^ 2 / 2 < Real.log (1 + x) ∧
      Real.log (1 + x) < x - x ^ 2 / 2 + x ^ 3 / 3 := by
  intro x hx
  have hlog_deriv : ∀ t : ℝ, 0 < t → HasDerivAt (fun u : ℝ => Real.log (1 + u)) (1 / (1 + t)) t := by
    intro t ht
    have h1 : HasDerivAt (fun u : ℝ => 1 + u) 1 t := by
      simpa using (hasDerivAt_const t (1 : ℝ)).add (hasDerivAt_id t)
    have hne : 1 + t ≠ 0 := by linarith
    simpa using h1.log hne
  have hlog_cont : ContinuousOn (fun u : ℝ => Real.log (1 + u)) (Set.Ici 0) := by
    intro t ht
    have hne : 1 + t ≠ 0 := by
      have : (0 : ℝ) ≤ t := ht
      linarith
    exact ((continuousAt_const.add continuousAt_id).log hne).continuousWithinAt
  constructor
  · let g₁ : ℝ → ℝ := fun t => Real.log (1 + t) - (t - t ^ 2 / 2)
    have hg₁_cont : ContinuousOn g₁ (Set.Ici 0) := by
      refine hlog_cont.sub ?_
      exact (continuous_id.sub ((continuous_pow 2).div_const 2)).continuousOn
    have hg₁_mono : StrictMonoOn g₁ (Set.Ici 0) := by
      apply strictMonoOn_of_deriv_pos (convex_Ici (0 : ℝ)) hg₁_cont
      intro t ht
      rw [interior_Ici] at ht
      have htpos : 0 < t := ht
      have hp : HasDerivAt (fun u : ℝ => u - u ^ 2 / 2) (1 - t) t := by
        have h2 : HasDerivAt (fun u : ℝ => u ^ 2 / 2) t t := by
          have := (hasDerivAt_pow 2 t).div_const (2 : ℝ)
          convert this using 1
          ring
        exact (hasDerivAt_id t).sub h2
      have hdg : HasDerivAt g₁ (1 / (1 + t) - (1 - t)) t := (hlog_deriv t htpos).sub hp
      rw [hdg.deriv]
      have h1t : (0 : ℝ) < 1 + t := by linarith
      have heq : 1 / (1 + t) - (1 - t) = t ^ 2 / (1 + t) := by
        field_simp [ne_of_gt h1t]
        ring
      rw [heq]
      positivity
    have hlt := hg₁_mono (Set.left_mem_Ici) (le_of_lt hx) hx
    simp only [g₁, add_zero, Real.log_one, sub_zero, zero_pow (by decide : 2 ≠ 0), zero_div] at hlt
    linarith
  · let g₂ : ℝ → ℝ := fun t => (t - t ^ 2 / 2 + t ^ 3 / 3) - Real.log (1 + t)
    have hg₂_cont : ContinuousOn g₂ (Set.Ici 0) := by
      refine ContinuousOn.sub ?_ hlog_cont
      exact ((continuous_id.sub ((continuous_pow 2).div_const 2)).add
        ((continuous_pow 3).div_const 3)).continuousOn
    have hg₂_mono : StrictMonoOn g₂ (Set.Ici 0) := by
      apply strictMonoOn_of_deriv_pos (convex_Ici (0 : ℝ)) hg₂_cont
      intro t ht
      rw [interior_Ici] at ht
      have htpos : 0 < t := ht
      have hp : HasDerivAt (fun u : ℝ => u - u ^ 2 / 2 + u ^ 3 / 3) (1 - t + t ^ 2) t := by
        have h2 : HasDerivAt (fun u : ℝ => u ^ 2 / 2) t t := by
          have := (hasDerivAt_pow 2 t).div_const (2 : ℝ)
          convert this using 1
          ring
        have h3 : HasDerivAt (fun u : ℝ => u ^ 3 / 3) (t ^ 2) t := by
          have := (hasDerivAt_pow 3 t).div_const (3 : ℝ)
          convert this using 1
          ring
        exact ((hasDerivAt_id t).sub h2).add h3
      have hdg : HasDerivAt g₂ ((1 - t + t ^ 2) - 1 / (1 + t)) t := hp.sub (hlog_deriv t htpos)
      rw [hdg.deriv]
      have h1t : (0 : ℝ) < 1 + t := by linarith
      have heq : (1 - t + t ^ 2) - 1 / (1 + t) = t ^ 3 / (1 + t) := by
        field_simp [ne_of_gt h1t]
        ring
      rw [heq]
      positivity
    have hlt := hg₂_mono (Set.left_mem_Ici) (le_of_lt hx) hx
    simp only [g₂, add_zero, Real.log_one, sub_zero, zero_pow (by decide : 2 ≠ 0),
      zero_pow (by decide : 3 ≠ 0), zero_div] at hlt
    linarith
