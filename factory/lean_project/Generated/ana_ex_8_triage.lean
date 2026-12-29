import Mathlib.Analysis.SpecialFunctions.Pow.Continuity

/-- Analysis 1 Exercise `ana_ex_8_triage`:
    For every `p < 1`, the antiderivative evaluation `(1 - ε^(1 - p)) / (1 - p)` converges
    to `1 / (1 - p)` as `ε → 0+`. -/
theorem ana_ex_8_triage (p : ℝ) (hp : p < 1) :
    Filter.Tendsto (fun ε : ℝ => (1 - ε ^ (1 - p)) / (1 - p))
      (nhdsWithin 0 (Set.Ioi 0)) (nhds (1 / (1 - p))) := by
  have hpos : 0 < 1 - p := sub_pos.mpr hp
  have hrpow : Filter.Tendsto (fun ε : ℝ => ε ^ (1 - p))
      (nhdsWithin 0 (Set.Ioi 0)) (nhds ((0 : ℝ) ^ (1 - p))) :=
    (Real.continuousAt_rpow_const 0 (1 - p) (Or.inr hpos.le)).tendsto.mono_left
      nhdsWithin_le_nhds
  rw [Real.zero_rpow hpos.ne'] at hrpow
  have hsub : Filter.Tendsto (fun ε : ℝ => 1 - ε ^ (1 - p))
      (nhdsWithin 0 (Set.Ioi 0)) (nhds (1 - 0)) :=
    tendsto_const_nhds.sub hrpow
  simpa using hsub.div_const (1 - p)
