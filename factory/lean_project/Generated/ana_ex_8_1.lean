import Mathlib.MeasureTheory.Integral.IntervalIntegral
import Mathlib.MeasureTheory.Measure.Lebesgue.Basic

/-- Analysis 1 Exercise `ana_ex_8_1`:
    A bounded function `f : ℝ → ℝ` on `[a, b]` that is continuous outside a finite set
    `S` of 5 points is integrable on `[a, b]` (Prop. 8.7). -/
theorem ana_ex_8_1 (a b : ℝ) (f : ℝ → ℝ) (S : Finset ℝ)
    (hab : a ≤ b)
    (_hcard : S.card = 5)
    (hcont : ∀ x ∈ Set.Icc a b, x ∉ S → ContinuousAt f x)
    (hbdd : ∃ M : ℝ, ∀ x ∈ Set.Icc a b, |f x| ≤ M) :
    IntervalIntegrable f MeasureTheory.volume a b := by
  rcases hbdd with ⟨M, hM⟩
  have hIoc_sub : ∀ c d : ℝ, Set.Icc c d ⊆ Set.Icc a b →
      MeasureTheory.IntegrableOn f (Set.Ioc c d) MeasureTheory.volume := by
    intro c d hsub
    have hfin : MeasureTheory.volume (S : Set ℝ) = 0 := S.finite_toSet.measure_zero _
    have hcontOn : ContinuousOn f (Set.Icc c d \ (S : Set ℝ)) := fun x hx =>
      (hcont x (hsub hx.1) hx.2).continuousWithinAt
    have hmeas : MeasureTheory.AEStronglyMeasurable f
        (MeasureTheory.volume.restrict (Set.Icc c d)) := by
      have hae : (Set.Icc c d \ (S : Set ℝ)) =ᵐ[MeasureTheory.volume] Set.Icc c d :=
        Filter.eventuallyEq_set.mpr <|
          MeasureTheory.measure_mono_null
            (fun x hx => by
              simp only [Set.mem_setOf_eq, Set.mem_diff, Finset.mem_coe] at hx
              by_contra hnotS
              exact hx ⟨fun h => h.1, fun h => ⟨h, hnotS⟩⟩)
            hfin
      rw [← MeasureTheory.Measure.restrict_congr_set hae]
      exact hcontOn.aestronglyMeasurable (measurableSet_Icc.diff S.measurableSet)
    exact MeasureTheory.IntegrableOn.mono_set
      ⟨hmeas, MeasureTheory.hasFiniteIntegral_of_bounded (C := max M 0) <|
        (MeasureTheory.ae_restrict_mem measurableSet_Icc).mono fun x hx => by
          rw [Real.norm_eq_abs]
          exact le_trans (hM x (hsub hx)) (le_max_left M 0)⟩
      Set.Ioc_subset_Icc_self
  exact ⟨hIoc_sub a b Set.Subset.rfl, by simp [Set.Ioc_eq_empty (not_lt.mpr hab)]⟩
