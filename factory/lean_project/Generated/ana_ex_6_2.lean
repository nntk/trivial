import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.Analysis.Complex.Basic
import Mathlib.Topology.UniformSpace.UniformConvergence

open Filter Set Metric

theorem ana_ex_6_2 :
    ¬ (∀ a : ℕ → ℂ,
        ((∀ z : ℂ, ‖z‖ < 1 → Summable (fun k => a k * z ^ k)) ∧
         (∀ z : ℂ, 1 < ‖z‖ → ¬ Summable (fun k => a k * z ^ k))) →
        TendstoUniformlyOn
          (fun N (z : ℂ) => ∑ k ∈ Finset.range N, a k * z ^ k)
          (fun z : ℂ => ∑' k, a k * z ^ k)
          atTop {z : ℂ | ‖z‖ < 1}) := by
  intro h
  have ha_rad :
      (∀ z : ℂ, ‖z‖ < 1 → Summable (fun k => (1 : ℂ) * z ^ k)) ∧
      (∀ z : ℂ, 1 < ‖z‖ → ¬ Summable (fun k => (1 : ℂ) * z ^ k)) := by
    constructor
    · intro z hz
      simpa using summable_geometric_of_norm_lt_one hz
    · intro z hz hsum
      have htend : Tendsto (fun k : ℕ => ‖(1 : ℂ) * z ^ k‖) atTop (nhds 0) := by
        simpa using hsum.tendsto_atTop_zero.norm
      have hge1 : ∀ k : ℕ, (1 : ℝ) ≤ ‖(1 : ℂ) * z ^ k‖ := fun k => by
        rw [one_mul, norm_pow]
        exact one_le_pow₀ hz.le
      have hlt1 : ∀ᶠ k : ℕ in atTop, ‖(1 : ℂ) * z ^ k‖ < 1 :=
        htend.eventually (gt_mem_nhds zero_lt_one)
      obtain ⟨k, hk⟩ := hlt1.exists
      linarith [hge1 k]
  have hunif := h (fun _ => 1) ha_rad
  rw [Metric.tendstoUniformlyOn_iff] at hunif
  obtain ⟨N, hN⟩ := (hunif 1 zero_lt_one).exists_forall_of_atTop
  let r : ℝ := 1 - 1 / (2 * (N + 1 : ℝ))
  have hr_pos : 0 < r := by
    dsimp only [r]
    have : 1 / (2 * (N + 1 : ℝ)) ≤ 1 / 2 := by
      rw [div_le_div_iff₀ (by positivity) (by norm_num)]
      linarith
    linarith
  have hr_lt1 : r < 1 := by
    dsimp only [r]
    have : (0 : ℝ) < 1 / (2 * (N + 1 : ℝ)) := by positivity
    linarith
  let z : ℂ := (r : ℂ)
  have hz_mem : z ∈ {w : ℂ | ‖w‖ < 1} := by
    simp only [mem_setOf_eq, z, Complex.norm_real, Real.norm_eq_abs, abs_of_pos hr_pos]
    exact hr_lt1
  have hz_ne1 : z ≠ 1 := by
    intro heq
    have : r = 1 := Complex.ofReal_injective (by simpa [z] using heq)
    linarith
  have h1z : (1 : ℂ) - z ≠ 0 := sub_ne_zero.mpr hz_ne1.symm
  have hcontra := hN N le_rfl z hz_mem
  have htsum : (∑' k : ℕ, (1 : ℂ) * z ^ k) = (1 - z)⁻¹ := by
    simpa using tsum_geometric_of_norm_lt_one hz_mem
  have hpart : (∑ k ∈ Finset.range N, (1 : ℂ) * z ^ k) = (z ^ N - 1) / (z - 1) := by
    simpa using geom_sum_eq hz_ne1 N
  have hdiff : (∑' k : ℕ, (1 : ℂ) * z ^ k) - (∑ k ∈ Finset.range N, (1 : ℂ) * z ^ k) =
      z ^ N / (1 - z) := by
    rw [htsum, hpart]
    have hz1 : z - 1 ≠ 0 := sub_ne_zero.mpr hz_ne1
    field_simp [h1z, hz1]
    ring
  rw [dist_eq_norm, hdiff] at hcontra
  have hnorm_eq : ‖z ^ N / (1 - z)‖ = r ^ N / (1 - r) := by
    have h1r_pos : 0 < 1 - r := sub_pos.mpr hr_lt1
    have h1z_cast : (1 : ℂ) - z = ((1 - r : ℝ) : ℂ) := by simp [z]
    rw [norm_div, norm_pow, h1z_cast, Complex.norm_real, Complex.norm_real,
      Real.norm_eq_abs, Real.norm_eq_abs, abs_of_pos hr_pos, abs_of_pos h1r_pos]
  rw [hnorm_eq] at hcontra
  have hbern : 1 - (N : ℝ) / (2 * (N + 1 : ℝ)) ≤ r ^ N := by
    have hneg : (-2 : ℝ) ≤ -(1 / (2 * (N + 1 : ℝ))) := by
      have : 1 / (2 * (N + 1 : ℝ)) ≤ 1 := by
        rw [div_le_one (by positivity)]
        linarith
      linarith
    have h0 := one_add_mul_le_pow hneg N
    have hsub : 1 + -(1 / (2 * (N + 1 : ℝ))) = r := by dsimp only [r]; ring
    rw [hsub] at h0
    have hmul : 1 + (N : ℝ) * -(1 / (2 * (N + 1 : ℝ))) = 1 - (N : ℝ) / (2 * (N + 1 : ℝ)) := by ring
    linarith
  have hrN_ge : (1 / 2 : ℝ) ≤ r ^ N := by
    have : (N : ℝ) / (2 * (N + 1 : ℝ)) ≤ 1 / 2 := by
      rw [div_le_div_iff₀ (by positivity) (by norm_num)]
      linarith
    linarith
  have h1r_eq : 1 - r = 1 / (2 * (N + 1 : ℝ)) := by dsimp only [r]; ring
  have hge1 : (1 : ℝ) ≤ r ^ N / (1 - r) := by
    rw [h1r_eq, le_div_iff₀ (by positivity)]
    have : 1 / (2 * (N + 1 : ℝ)) ≤ 1 / 2 := by
      rw [div_le_div_iff₀ (by positivity) (by norm_num)]
      linarith
    linarith
  linarith
