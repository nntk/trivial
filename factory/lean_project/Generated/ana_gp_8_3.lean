import Mathlib.MeasureTheory.Integral.IntervalIntegral
import Mathlib.Topology.Order.IntermediateValue
import Mathlib.Topology.Instances.Real.Lemmas

/-- Guided Proof `ana_gp_8_3` (Mittelwertsatz der Integralrechnung):
    For a continuous function `f` on `[a; b]` (`a ≤ b`), there exists `c ∈ [a; b]`
    with `∫ x in a..b, f x = f(c) * (b - a)`. -/
theorem ana_gp_8_3
    (f : ℝ → ℝ) (a b : ℝ)
    (hab : a ≤ b)
    (hf : ContinuousOn f (Set.Icc a b)) :
    ∃ c ∈ Set.Icc a b, ∫ x in a..b, f x = f c * (b - a) := by
  by_cases heq : a = b
  · subst heq
    exact ⟨a, ⟨le_refl a, le_refl a⟩, by simp⟩
  have hlt : a < b := lt_of_le_of_ne hab heq
  have hba_pos : 0 < b - a := sub_pos.mpr hlt
  have hne : (Set.Icc a b).Nonempty := Set.nonempty_Icc.mpr hab
  obtain ⟨xMin, hxMin, hMin⟩ := isCompact_Icc.exists_isMinOn hne hf
  obtain ⟨xMax, hxMax, hMax⟩ := isCompact_Icc.exists_isMaxOn hne hf
  have hint : IntervalIntegrable f MeasureTheory.volume a b :=
    (by rwa [Set.uIcc_of_le hab] : ContinuousOn f (Set.uIcc a b)).intervalIntegrable
  have hlo : f xMin * (b - a) ≤ ∫ x in a..b, f x := by
    have h := intervalIntegral.integral_mono_on hab intervalIntegrable_const hint hMin
    simpa [intervalIntegral.integral_const, smul_eq_mul, mul_comm] using h
  have hhi : ∫ x in a..b, f x ≤ f xMax * (b - a) := by
    have h := intervalIntegral.integral_mono_on hab hint intervalIntegrable_const hMax
    simpa [intervalIntegral.integral_const, smul_eq_mul, mul_comm] using h
  let avg := (∫ x in a..b, f x) / (b - a)
  have havg_mem : avg ∈ Set.Icc (f xMin) (f xMax) := by
    constructor
    · exact (le_div_iff₀ hba_pos).mpr hlo
    · exact (div_le_iff₀ hba_pos).mpr hhi
  have hsub_u : Set.uIcc xMin xMax ⊆ Set.Icc a b :=
    Set.uIcc_subset_Icc hxMin hxMax
  have hivt := intermediate_value_uIcc (hf.mono hsub_u)
  have havg_u : avg ∈ Set.uIcc (f xMin) (f xMax) := by
    rw [Set.uIcc_of_le (hMin hxMax)]
    exact havg_mem
  obtain ⟨c, hc_u, hfc⟩ := hivt havg_u
  refine ⟨c, hsub_u hc_u, ?_⟩
  rw [hfc]
  exact (div_mul_cancel₀ _ (ne_of_gt hba_pos)).symm
