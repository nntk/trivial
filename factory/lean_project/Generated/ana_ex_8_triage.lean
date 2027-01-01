import Mathlib.Analysis.SpecialFunctions.Integrals
import Mathlib.Analysis.SpecialFunctions.Pow.Continuity
import Mathlib.Analysis.SpecialFunctions.Log.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring

/-- Analysis 1 Exercise `ana_ex_8_triage`:
    The improper integral `∫_0^1 x^(-p) dx` converges to `1 / (1 - p)` as `ε → 0⁺` for `p < 1`,
    and diverges to `+∞` as `ε → 0⁺` for all `p ≥ 1` (both `p = 1` via `-log ε` and `p > 1`). -/
theorem ana_ex_8_triage (p : ℝ) :
    (p < 1 → Filter.Tendsto (fun ε : ℝ => ∫ x in ε..1, x ^ (-p))
      (nhdsWithin 0 (Set.Ioi 0)) (nhds (1 / (1 - p)))) ∧
    (1 ≤ p → Filter.Tendsto (fun ε : ℝ => ∫ x in ε..1, x ^ (-p))
      (nhdsWithin 0 (Set.Ioi 0)) Filter.atTop) := by
  constructor
  · intro hp
    have hpos : 0 < 1 - p := sub_pos.mpr hp
    have hrpow : Filter.Tendsto (fun ε : ℝ => ε ^ (1 - p))
        (nhdsWithin 0 (Set.Ioi 0)) (nhds ((0 : ℝ) ^ (1 - p))) :=
      (Real.continuousAt_rpow_const 0 (1 - p) (Or.inr hpos.le)).tendsto.mono_left
        nhdsWithin_le_nhds
    rw [Real.zero_rpow hpos.ne'] at hrpow
    have hsub : Filter.Tendsto (fun ε : ℝ => 1 - ε ^ (1 - p))
        (nhdsWithin 0 (Set.Ioi 0)) (nhds (1 - 0)) :=
      tendsto_const_nhds.sub hrpow
    have hlim : Filter.Tendsto (fun ε : ℝ => (1 - ε ^ (1 - p)) / (1 - p))
        (nhdsWithin 0 (Set.Ioi 0)) (nhds (1 / (1 - p))) := by
      simpa using hsub.div_const (1 - p)
    refine hlim.congr (fun ε => ?_)
    rw [integral_rpow (Or.inl (by linarith))]
    have h1p : -p + 1 = 1 - p := by ring
    rw [h1p, Real.one_rpow]
  · intro hp
    rcases hp.eq_or_lt with rfl | hgt
    · have hlog : Filter.Tendsto (fun ε : ℝ => -Real.log ε)
          (nhdsWithin 0 (Set.Ioi 0)) Filter.atTop := by
        have h1 : Filter.Tendsto Real.log (nhdsWithin 0 (Set.Ioi 0)) Filter.atBot :=
          Real.tendsto_log_nhdsWithin_zero.mono_left
            (nhdsWithin_mono 0 (fun _ hx => ne_of_gt hx))
        exact Filter.tendsto_neg_atBot_atTop.comp h1
      refine hlog.congr' (Filter.eventually_of_mem self_mem_nhdsWithin (fun ε hε => ?_))
      dsimp only
      have hfun : (fun x : ℝ => x ^ (-(1 : ℝ))) = (fun x : ℝ => x⁻¹) := by
        ext x
        exact Real.rpow_neg_one x
      rw [hfun, integral_inv_of_pos hε zero_lt_one, one_div, Real.log_inv]
    · have hq : 0 < p - 1 := sub_pos.mpr hgt
      have hrpow0 : Filter.Tendsto (fun ε : ℝ => ε ^ (p - 1))
          (nhdsWithin 0 (Set.Ioi 0)) (nhds ((0 : ℝ) ^ (p - 1))) :=
        (Real.continuousAt_rpow_const 0 (p - 1) (Or.inr hq.le)).tendsto.mono_left
          nhdsWithin_le_nhds
      rw [Real.zero_rpow hq.ne'] at hrpow0
      have hrpow_pos : Filter.Tendsto (fun ε : ℝ => ε ^ (p - 1))
          (nhdsWithin 0 (Set.Ioi 0)) (nhdsWithin 0 (Set.Ioi 0)) :=
        tendsto_nhdsWithin_of_tendsto_nhds_of_eventually_within _ hrpow0
          (Filter.eventually_of_mem self_mem_nhdsWithin (fun ε hε => Real.rpow_pos_of_pos hε _))
      have hinv : Filter.Tendsto (fun ε : ℝ => (ε ^ (p - 1))⁻¹)
          (nhdsWithin 0 (Set.Ioi 0)) Filter.atTop :=
        tendsto_inv_nhdsGT_zero.comp hrpow_pos
      have hsub : Filter.Tendsto (fun ε : ℝ => (ε ^ (p - 1))⁻¹ - 1)
          (nhdsWithin 0 (Set.Ioi 0)) Filter.atTop := by
        simpa [sub_eq_add_neg] using hinv.atTop_add tendsto_const_nhds
      have hdiv : Filter.Tendsto (fun ε : ℝ => ((ε ^ (p - 1))⁻¹ - 1) / (p - 1))
          (nhdsWithin 0 (Set.Ioi 0)) Filter.atTop :=
        hsub.atTop_div_const hq
      refine hdiv.congr' (Filter.eventually_of_mem self_mem_nhdsWithin (fun ε hε => ?_))
      dsimp only
      have hε' : 0 < ε := hε
      have h0 : (0 : ℝ) ∉ Set.uIcc ε 1 := by
        intro hm
        rcases Set.mem_uIcc.mp hm with ⟨h1, _⟩ | ⟨h1, _⟩ <;> linarith
      rw [integral_rpow (Or.inr ⟨by linarith, h0⟩)]
      have h1p : -p + 1 = -(p - 1) := by ring
      rw [h1p, Real.one_rpow, Real.rpow_neg hε'.le, div_neg]
      ring
