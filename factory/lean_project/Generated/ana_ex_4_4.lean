import Mathlib.Data.Real.Sqrt
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Order.LiminfLimsup
import Mathlib.Analysis.SpecialFunctions.Pow.Real
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Topology

private noncomputable def seq_4_4 (k : ℕ) : ℝ :=
  if Even k then (1 / 2 : ℝ) ^ (k / 2) else (1 / 3 : ℝ) ^ (k / 2)

private lemma seq_4_4_even (m : ℕ) : seq_4_4 (2 * m) = (1 / 2 : ℝ) ^ m := by
  unfold seq_4_4
  rw [if_pos ⟨m, by omega⟩]
  have : 2 * m / 2 = m := by omega
  rw [this]

private lemma seq_4_4_odd (m : ℕ) : seq_4_4 (2 * m + 1) = (1 / 3 : ℝ) ^ m := by
  unfold seq_4_4
  rw [if_neg (fun ⟨r, hr⟩ => by omega)]
  have : (2 * m + 1) / 2 = m := by omega
  rw [this]

private lemma seq_4_4_pos (k : ℕ) : 0 < seq_4_4 k := by
  unfold seq_4_4
  split_ifs <;> positivity

private lemma rpow_even_eq (m : ℕ) (hm : 1 ≤ m) :
    (seq_4_4 (2 * m)) ^ ((1 : ℝ) / ((2 * m : ℕ) : ℝ)) = 1 / Real.sqrt 2 := by
  rw [seq_4_4_even, ← Real.rpow_natCast, ← Real.rpow_mul (by norm_num : (0 : ℝ) ≤ 1 / 2)]
  have hm0 : (m : ℝ) ≠ 0 := by positivity
  have hexp : (m : ℝ) * (1 / ((2 * m : ℕ) : ℝ)) = 1 / 2 := by
    push_cast
    field_simp
    ring
  rw [hexp, Real.div_rpow (by norm_num) (by norm_num), Real.one_rpow, Real.sqrt_eq_rpow]

private lemma rpow_odd_le (m : ℕ) (hm : 1 ≤ m) :
    (seq_4_4 (2 * m + 1)) ^ ((1 : ℝ) / ((2 * m + 1 : ℕ) : ℝ)) ≤ 1 / Real.sqrt 2 := by
  rw [seq_4_4_odd, ← Real.rpow_natCast, ← Real.rpow_mul (by norm_num : (0 : ℝ) ≤ 1 / 3)]
  have hexp : (1 / 3 : ℝ) ≤ (m : ℝ) * (1 / ((2 * m + 1 : ℕ) : ℝ)) := by
    rw [mul_one_div, div_le_div_iff₀ (by norm_num) (by positivity)]
    have hm1 : (1 : ℝ) ≤ (m : ℝ) := by exact_mod_cast hm
    push_cast
    linarith
  have h1 : (1 / 3 : ℝ) ^ ((m : ℝ) * (1 / ((2 * m + 1 : ℕ) : ℝ))) ≤ (1 / 3 : ℝ) ^ (1 / 3 : ℝ) :=
    Real.rpow_le_rpow_of_exponent_ge (by norm_num) (by norm_num) hexp
  have h2 : (1 / 3 : ℝ) ^ (1 / 3 : ℝ) ≤ 1 / Real.sqrt 2 := by
    have hpow : ((1 / 3 : ℝ) ^ (1 / 3 : ℝ)) ^ (6 : ℝ) ≤ (1 / Real.sqrt 2) ^ (6 : ℝ) := by
      rw [← Real.rpow_mul (by norm_num), show (1 / 3 : ℝ) * 6 = (2 : ℕ) by norm_num,
        Real.rpow_natCast]
      have h6 : (1 / Real.sqrt 2) ^ (6 : ℝ) = ((1 / Real.sqrt 2) ^ (2 : ℕ)) ^ (3 : ℕ) := by
        rw [show (6 : ℝ) = (6 : ℕ) by norm_num, Real.rpow_natCast, ← pow_mul]
      have hsq2 : (1 / Real.sqrt 2) ^ (2 : ℕ) = 1 / 2 := by
        rw [div_pow, one_pow, Real.sq_sqrt (by norm_num)]
      rw [h6, hsq2]
      norm_num
    have h6 : (0 : ℝ) < 6 := by norm_num
    exact le_of_not_lt fun hlt => not_lt_of_ge hpow
      (Real.rpow_lt_rpow (by positivity) hlt h6)
  exact le_trans h1 h2

theorem ana_ex_4_4 :
    Filter.limsup (fun k : ℕ => (seq_4_4 k) ^ ((1 : ℝ) / (k : ℝ))) atTop = 1 / Real.sqrt 2 ∧
    Summable seq_4_4 ∧
    Tendsto (fun m : ℕ => seq_4_4 (2 * m + 1) / seq_4_4 (2 * m)) atTop (nhds 0) ∧
    Tendsto (fun m : ℕ => seq_4_4 (2 * m + 2) / seq_4_4 (2 * m + 1)) atTop atTop := by
  have hev_le : ∀ᶠ k : ℕ in atTop, (seq_4_4 k) ^ ((1 : ℝ) / (k : ℝ)) ≤ 1 / Real.sqrt 2 := by
    filter_upwards [eventually_ge_atTop 2] with k hk
    rcases Nat.even_or_odd k with ⟨m, hm⟩ | ⟨m, hm⟩
    · subst hm
      rw [← two_mul]
      exact le_of_eq (rpow_even_eq m (by omega))
    · subst hm
      exact rpow_odd_le m (by omega)
  have hbdd_above : IsBoundedUnder (· ≤ ·) atTop (fun k : ℕ => (seq_4_4 k) ^ ((1 : ℝ) / (k : ℝ))) :=
    ⟨1 / Real.sqrt 2, eventually_map.mpr hev_le⟩
  have hbdd_below : IsBoundedUnder (· ≥ ·) atTop (fun k : ℕ => (seq_4_4 k) ^ ((1 : ℝ) / (k : ℝ))) :=
    ⟨0, eventually_map.mpr (Eventually.of_forall fun k => Real.rpow_nonneg (le_of_lt (seq_4_4_pos k)) _)⟩
  refine ⟨?_, ?_, ?_, ?_⟩
  · apply le_antisymm
    · exact Filter.limsup_le_of_le hbdd_below.isCoboundedUnder_le hev_le
    · refine Filter.le_limsup_of_frequently_le ?_ hbdd_above
      rw [Filter.frequently_atTop]
      intro N
      refine ⟨2 * max N 1, by omega, ?_⟩
      exact ge_of_eq (rpow_even_eq (max N 1) (le_max_right _ _))
  · have hgeom : Summable (fun k : ℕ => Real.sqrt 2 * (1 / Real.sqrt 2) ^ k) :=
      (summable_geometric_of_lt_one (by positivity) (by
        rw [div_lt_one (Real.sqrt_pos.mpr (by norm_num))]
        rw [Real.lt_sqrt (by norm_num)]
        norm_num)).mul_left _
    refine Summable.of_nonneg_of_le (fun k => le_of_lt (seq_4_4_pos k)) (fun k => ?_) hgeom
    have hle_half : seq_4_4 k ≤ (1 / 2 : ℝ) ^ (k / 2) := by
      unfold seq_4_4
      split_ifs
      · exact le_rfl
      · exact pow_le_pow_left₀ (by norm_num) (by norm_num) _
    refine le_trans hle_half ?_
    have hsq : (1 / Real.sqrt 2) ^ 2 = (1 / 2 : ℝ) := by
      rw [div_pow, one_pow, Real.sq_sqrt (by norm_num)]
    rcases Nat.even_or_odd k with ⟨m, hm⟩ | ⟨m, hm⟩
    · subst hm
      have hdiv : (m + m) / 2 = m := by omega
      rw [hdiv, ← two_mul, pow_mul, hsq]
      have h1 : (1 : ℝ) ≤ Real.sqrt 2 := by rw [Real.le_sqrt (by norm_num) (by norm_num)]; norm_num
      have hpos : (0 : ℝ) ≤ (1 / 2 : ℝ) ^ m := by positivity
      nlinarith
    · subst hm
      have hdiv : (2 * m + 1) / 2 = m := by omega
      rw [hdiv, pow_succ, pow_mul, hsq]
      have hne : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
      have heq : Real.sqrt 2 * ((1 / 2 : ℝ) ^ m * (1 / Real.sqrt 2)) = (1 / 2 : ℝ) ^ m := by
        field_simp [hne]
        ring
      linarith
  · have heq : (fun m : ℕ => seq_4_4 (2 * m + 1) / seq_4_4 (2 * m)) = (fun m : ℕ => (2 / 3 : ℝ) ^ m) := by
      ext m
      rw [seq_4_4_odd, seq_4_4_even, ← div_pow]
      norm_num
    rw [heq]
    exact tendsto_pow_atTop_nhds_zero_of_lt_one (by norm_num) (by norm_num)
  · have heq : (fun m : ℕ => seq_4_4 (2 * m + 2) / seq_4_4 (2 * m + 1)) =
        (fun m : ℕ => (1 / 2 : ℝ) * (3 / 2 : ℝ) ^ m) := by
      ext m
      rw [show 2 * m + 2 = 2 * (m + 1) by omega, seq_4_4_even, seq_4_4_odd, pow_succ,
        mul_div_right_comm, ← div_pow]
      norm_num
      ring
    rw [heq]
    exact (tendsto_pow_atTop_atTop_of_one_lt (by norm_num : (1 : ℝ) < 3 / 2)).const_mul_atTop
      (by norm_num)
