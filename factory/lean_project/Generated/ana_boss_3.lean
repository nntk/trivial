import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.SpecialFunctions.Log.Deriv

/-- Proof Boss `ana_boss_3` (Logarithmische Tangenten-Schranke):
    For every `x > 0`, `x / (1 + x) < log (1 + x)`.
    Follows from the Mean Value Theorem applied to `g(t) = log (1 + t) - t / (1 + t)`. -/
theorem ana_boss_3
    (x : ℝ)
    (hx : 0 < x) :
    x / (1 + x) < Real.log (1 + x) := by
  let g : ℝ → ℝ := fun t => Real.log (1 + t) - t / (1 + t)
  have hderiv : ∀ t ∈ Set.Icc (0 : ℝ) x, HasDerivAt g (t / (1 + t) ^ 2) t := by
    intro t ht
    have hpos : (0 : ℝ) < 1 + t := by linarith [ht.1]
    have hne : (1 + t : ℝ) ≠ 0 := ne_of_gt hpos
    have hlin : HasDerivAt (fun s : ℝ => 1 + s) 1 t := (hasDerivAt_id t).const_add 1
    have hlog : HasDerivAt (fun s : ℝ => Real.log (1 + s)) (1 / (1 + t)) t := by
      simpa [one_div] using hlin.log hne
    have hfrac : HasDerivAt (fun s : ℝ => s / (1 + s)) (1 / (1 + t) ^ 2) t := by
      have hq := (hasDerivAt_id t).div hlin hne
      convert hq using 1
      field_simp [hne]
    have hsub := hlog.sub hfrac
    convert hsub using 1
    field_simp [hne]
    ring
  have hcont : ContinuousOn g (Set.Icc (0 : ℝ) x) :=
    fun t ht => (hderiv t ht).continuousAt.continuousWithinAt
  have hdiff : DifferentiableOn ℝ g (Set.Ioo (0 : ℝ) x) :=
    fun t ht => (hderiv t ⟨le_of_lt ht.1, le_of_lt ht.2⟩).differentiableAt.differentiableWithinAt
  obtain ⟨ξ, hξ, hmvt⟩ := exists_deriv_eq_slope g hx hcont hdiff
  have hdξ : deriv g ξ = ξ / (1 + ξ) ^ 2 :=
    (hderiv ξ ⟨le_of_lt hξ.1, le_of_lt hξ.2⟩).deriv
  have hg0 : g 0 = 0 := by simp [g]
  rw [hdξ, hg0, sub_zero, sub_zero] at hmvt
  have hpos_slope : 0 < ξ / (1 + ξ) ^ 2 := by
    apply div_pos hξ.1
    exact sq_pos_of_pos (by linarith [hξ.1])
  have hgx_pos : 0 < g x := by
    have h1 : 0 < g x / x := by linarith
    exact (div_pos_iff_of_pos_right hx).mp h1
  simp only [g, sub_pos] at hgx_pos
  exact hgx_pos
