import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.Analysis.Complex.Basic

open Filter

theorem ana_ex_6_6 :
    Summable (fun k : ℕ => ((k.factorial : ℕ) : ℂ) * (0 : ℂ) ^ k) ∧
    (∀ z : ℂ, z ≠ 0 → ¬ Summable (fun k : ℕ => ((k.factorial : ℕ) : ℂ) * z ^ k)) := by
  constructor
  · refine summable_of_ne_finset_zero (s := {0}) ?_
    intro k hk
    simp only [Finset.mem_singleton] at hk
    rw [zero_pow hk, mul_zero]
  · intro z hz hsum
    have hr_pos : 0 < ‖z‖ := norm_pos_iff.mpr hz
    obtain ⟨N, hN⟩ := exists_nat_gt (1 / ‖z‖)
    have hNr : (1 : ℝ) ≤ ((N + 1 : ℕ) : ℝ) * ‖z‖ := by
      have h1 : 1 < (N : ℝ) * ‖z‖ := (div_lt_iff₀ hr_pos).mp hN
      have h2 : (N : ℝ) * ‖z‖ ≤ ((N + 1 : ℕ) : ℝ) * ‖z‖ := by
        apply mul_le_mul_of_nonneg_right _ hr_pos.le
        exact_mod_cast Nat.le_succ N
      linarith
    have hmono : ∀ m : ℕ, (N.factorial : ℝ) * ‖z‖ ^ N ≤
        ((N + m).factorial : ℝ) * ‖z‖ ^ (N + m) := by
      intro m
      induction m with
      | zero => simp
      | succ m ih =>
        have hstep : (1 : ℝ) ≤ ((N + m + 1 : ℕ) : ℝ) * ‖z‖ := by
          have : ((N + 1 : ℕ) : ℝ) ≤ ((N + m + 1 : ℕ) : ℝ) := by
            exact_mod_cast (by omega : N + 1 ≤ N + m + 1)
          have := mul_le_mul_of_nonneg_right this hr_pos.le
          linarith
        have hpos_ih : 0 ≤ ((N + m).factorial : ℝ) * ‖z‖ ^ (N + m) := by positivity
        have hfac : ((N + (m + 1)).factorial : ℝ) * ‖z‖ ^ (N + (m + 1)) =
            (((N + m + 1 : ℕ) : ℝ) * ‖z‖) * (((N + m).factorial : ℝ) * ‖z‖ ^ (N + m)) := by
          have h1 : N + (m + 1) = (N + m) + 1 := by omega
          rw [h1, Nat.factorial_succ, pow_succ]
          push_cast
          ring
        rw [hfac]
        calc
          (N.factorial : ℝ) * ‖z‖ ^ N
              ≤ 1 * (((N + m).factorial : ℝ) * ‖z‖ ^ (N + m)) := by linarith
          _ ≤ (((N + m + 1 : ℕ) : ℝ) * ‖z‖) * (((N + m).factorial : ℝ) * ‖z‖ ^ (N + m)) :=
                mul_le_mul_of_nonneg_right hstep hpos_ih
    have hc_pos : 0 < (N.factorial : ℝ) * ‖z‖ ^ N := by
      have hfac_pos : (0 : ℝ) < N.factorial := Nat.cast_pos.mpr (Nat.factorial_pos N)
      positivity
    have htend : Tendsto (fun k : ℕ => ‖((k.factorial : ℕ) : ℂ) * z ^ k‖) atTop (nhds 0) := by
      simpa using hsum.tendsto_atTop_zero.norm
    have hev : ∀ᶠ k : ℕ in atTop, ‖((k.factorial : ℕ) : ℂ) * z ^ k‖ < (N.factorial : ℝ) * ‖z‖ ^ N :=
      htend.eventually (gt_mem_nhds hc_pos)
    obtain ⟨k, hk_ge, hk_lt⟩ := (eventually_ge_atTop N |>.and hev).exists
    obtain ⟨m, rfl⟩ := Nat.exists_eq_add_of_le hk_ge
    have hnorm : ‖(((N + m).factorial : ℕ) : ℂ) * z ^ (N + m)‖ =
        ((N + m).factorial : ℝ) * ‖z‖ ^ (N + m) := by
      rw [norm_mul, norm_pow, Complex.norm_natCast]
    rw [hnorm] at hk_lt
    linarith [hmono m]
