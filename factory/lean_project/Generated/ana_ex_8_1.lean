import Mathlib.MeasureTheory.Integral.IntervalIntegral
import Mathlib.MeasureTheory.Measure.Lebesgue.Basic

/-- Analysis 1 Exercise `ana_ex_8_1`:
    Every bounded function `f : [a, b] → ℝ` that is discontinuous at only 5 points
    in `[a, b]` is integrable on `[a, b]`. -/
theorem ana_ex_8_1 :
    ∀ (a b : ℝ) (f : ℝ → ℝ), a ≤ b →
      (∃ M : ℝ, ∀ x ∈ Set.Icc a b, |f x| ≤ M) →
      (∃ S : Finset ℝ, S.card = 5 ∧ (∀ x ∈ S, x ∈ Set.Icc a b) ∧
        ∀ x ∈ Set.Icc a b, x ∉ S → ContinuousWithinAt f (Set.Icc a b) x) →
      IntervalIntegrable f MeasureTheory.volume a b := by
  intro a b f hab ⟨M, hM⟩ ⟨S, _hScard, _hSsub, hcont⟩
  rw [intervalIntegrable_iff_integrableOn_Ioc_of_le hab]
  let U : Set ℝ := Set.Icc a b \ (S : Set ℝ)
  have hS0 : MeasureTheory.volume (S : Set ℝ) = 0 :=
    S.countable_toSet.measure_zero MeasureTheory.volume
  have hae : U =ᵐ[MeasureTheory.volume] Set.Icc a b :=
    MeasureTheory.diff_null_ae_eq_self hS0
  have hU_meas : MeasurableSet U :=
    measurableSet_Icc.diff S.measurableSet
  have hcontU : ContinuousOn f U := by
    intro x hx
    exact (hcont x hx.1 hx.2).mono Set.diff_subset
  have haesm : MeasureTheory.AEStronglyMeasurable f (MeasureTheory.volume.restrict U) :=
    hcontU.aestronglyMeasurable hU_meas
  have hfin : MeasureTheory.volume U < ⊤ :=
    lt_of_le_of_lt (MeasureTheory.measure_mono Set.diff_subset)
      (by rw [Real.volume_Icc]; exact ENNReal.ofReal_lt_top)
  haveI : MeasureTheory.IsFiniteMeasure (MeasureTheory.volume.restrict U) :=
    ⟨by rw [MeasureTheory.Measure.restrict_apply_univ]; exact hfin⟩
  have hbound : ∀ᵐ x ∂(MeasureTheory.volume.restrict U), ‖f x‖ ≤ M := by
    rw [MeasureTheory.ae_restrict_iff' hU_meas]
    filter_upwards with x hx
    rw [Real.norm_eq_abs]
    exact hM x hx.1
  have hintU : MeasureTheory.IntegrableOn f U MeasureTheory.volume :=
    ⟨haesm, MeasureTheory.hasFiniteIntegral_of_bounded hbound⟩
  have hintIcc : MeasureTheory.IntegrableOn f (Set.Icc a b) MeasureTheory.volume :=
    hintU.congr_set_ae hae.symm
  exact hintIcc.mono_set Set.Ioc_subset_Icc_self
