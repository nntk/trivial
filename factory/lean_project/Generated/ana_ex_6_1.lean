import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.Analysis.Complex.Basic

open Filter

theorem ana_ex_6_1 :
    (∀ z : ℂ, ‖z‖ < 1 / 2 →
      Summable (fun k : ℕ => ((2 : ℂ) ^ (k + 1) / (((k + 1 : ℕ) : ℂ) ^ 3)) * z ^ (k + 1))) ∧
    (∀ z : ℂ, 1 / 2 < ‖z‖ →
      ¬ Summable (fun k : ℕ => ((2 : ℂ) ^ (k + 1) / (((k + 1 : ℕ) : ℂ) ^ 3)) * z ^ (k + 1))) := by
  have hnorm_term : ∀ (z : ℂ) (k : ℕ),
      ‖((2 : ℂ) ^ (k + 1) / (((k + 1 : ℕ) : ℂ) ^ 3)) * z ^ (k + 1)‖ =
        (2 * ‖z‖) ^ (k + 1) / ((k + 1 : ℕ) : ℝ) ^ 3 := by
    intro z k
    rw [norm_mul, norm_div, norm_pow, norm_pow, norm_pow, Complex.norm_ofNat, Complex.norm_natCast,
      mul_pow, div_mul_eq_mul_div]
  constructor
  · intro z hz
    have hr_nonneg : 0 ≤ 2 * ‖z‖ := by positivity
    have hr_lt : 2 * ‖z‖ < 1 := by linarith
    have hgeom : Summable (fun k : ℕ => (2 * ‖z‖) ^ (k + 1)) :=
      (summable_geometric_of_lt_one hr_nonneg hr_lt).comp_injective Nat.succ_injective
    refine Summable.of_norm_bounded (fun k : ℕ => (2 * ‖z‖) ^ (k + 1)) hgeom ?_
    intro k
    have hk_ge1 : (1 : ℝ) ≤ (k + 1 : ℕ) := by exact_mod_cast Nat.succ_pos k
    have hk3_ge1 : (1 : ℝ) ≤ ((k + 1 : ℕ) : ℝ) ^ 3 := one_le_pow₀ hk_ge1
    rw [hnorm_term]
    calc
      (2 * ‖z‖) ^ (k + 1) / ((k + 1 : ℕ) : ℝ) ^ 3
          ≤ (2 * ‖z‖) ^ (k + 1) / 1 :=
            div_le_div_of_nonneg_left (pow_nonneg hr_nonneg _) zero_lt_one hk3_ge1
      _ = (2 * ‖z‖) ^ (k + 1) := div_one _
  · intro z hz hsum
    have hr_gt1 : 1 < 2 * ‖z‖ := by linarith
    have htend0 :
        Tendsto (fun k : ℕ => ‖((2 : ℂ) ^ (k + 1) / (((k + 1 : ℕ) : ℂ) ^ 3)) * z ^ (k + 1)‖)
          atTop (nhds 0) := by
      simpa using hsum.tendsto_atTop_zero.norm
    have htend0_eq :
        Tendsto (fun k : ℕ => (2 * ‖z‖) ^ (k + 1) / ((k + 1 : ℕ) : ℝ) ^ 3) atTop (nhds 0) :=
      htend0.congr (fun k => hnorm_term z k)
    have h0 : Tendsto (fun n : ℕ => (n : ℝ) ^ 3 / (2 * ‖z‖) ^ n) atTop (nhds 0) :=
      tendsto_pow_const_div_const_pow_of_one_lt 3 hr_gt1
    have h0_succ : Tendsto (fun k : ℕ => ((k + 1 : ℕ) : ℝ) ^ 3 / (2 * ‖z‖) ^ (k + 1)) atTop (nhds 0) :=
      h0.comp (tendsto_add_atTop_nat 1)
    have hle1 : ∀ᶠ k : ℕ in atTop, ((k + 1 : ℕ) : ℝ) ^ 3 / (2 * ‖z‖) ^ (k + 1) < 1 :=
      h0_succ.eventually (gt_mem_nhds zero_lt_one)
    have hlt1 : ∀ᶠ k : ℕ in atTop, (2 * ‖z‖) ^ (k + 1) / ((k + 1 : ℕ) : ℝ) ^ 3 < 1 :=
      htend0_eq.eventually (gt_mem_nhds zero_lt_one)
    obtain ⟨k, hk1, hk2⟩ := (hle1.and hlt1).exists
    have hpos1 : (0 : ℝ) < (2 * ‖z‖) ^ (k + 1) := by positivity
    have hpos2 : (0 : ℝ) < ((k + 1 : ℕ) : ℝ) ^ 3 := by positivity
    rw [div_lt_one hpos1] at hk1
    rw [div_lt_one hpos2] at hk2
    linarith
