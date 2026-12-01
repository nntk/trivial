import Mathlib.Analysis.PSeries
import Mathlib.Analysis.SpecialFunctions.Log.Basic

/-- Analysis 1 Exercise `ana_ex_8_4`:
    For `α > 0`, the series `∑_{n=2}^∞ 1 / (n (log n)^α)` converges iff `α > 1`. -/
theorem ana_ex_8_4 :
    ∀ α : ℝ, 0 < α →
      (Summable (fun n : ℕ => 1 / (((n + 2 : ℕ) : ℝ) * (Real.log (n + 2 : ℕ)) ^ α)) ↔ 1 < α) := by
  intro α hα
  have hlog2_pos : 0 < Real.log 2 := Real.log_pos (by norm_num)
  let g : ℕ → ℝ := fun n =>
    if n < 2 then 1 / (2 * (Real.log 2) ^ α)
    else 1 / ((n : ℝ) * (Real.log n) ^ α)
  have hshift :
      Summable (fun n : ℕ => 1 / (((n + 2 : ℕ) : ℝ) * (Real.log (n + 2 : ℕ)) ^ α)) ↔
        Summable g := by
    rw [← summable_nat_add_iff (f := g) 2]
    refine summable_congr (fun n => ?_)
    have hge : ¬ (n + 2 < 2) := by omega
    simp only [g, if_neg hge]
  have hg_nonneg : ∀ n : ℕ, 0 ≤ g n := by
    intro n
    simp only [g]
    split_ifs with h
    · positivity
    · have hn2 : (2 : ℝ) ≤ (n : ℝ) := by exact_mod_cast (show 2 ≤ n by omega)
      have hlogn : 0 < Real.log (n : ℝ) := Real.log_pos (by linarith)
      positivity
  have hg_anti : Antitone g := by
    intro m n hmn
    simp only [g]
    split_ifs with hn hm hm
    · exact le_rfl
    · omega
    · have hn2 : (2 : ℝ) ≤ (n : ℝ) := by exact_mod_cast (show 2 ≤ n by omega)
      have hlog_le : Real.log 2 ≤ Real.log (n : ℝ) :=
        Real.log_le_log (by norm_num) hn2
      have hrpow : (Real.log 2) ^ α ≤ (Real.log (n : ℝ)) ^ α :=
        Real.rpow_le_rpow (le_of_lt hlog2_pos) hlog_le (le_of_lt hα)
      have hden_pos : 0 < 2 * (Real.log 2) ^ α := by positivity
      have hden_le : 2 * (Real.log 2) ^ α ≤ (n : ℝ) * (Real.log (n : ℝ)) ^ α :=
        mul_le_mul hn2 hrpow (by positivity) (by linarith)
      exact one_div_le_one_div_of_le hden_pos hden_le
    · have hm2 : (2 : ℝ) ≤ (m : ℝ) := by exact_mod_cast (show 2 ≤ m by omega)
      have hmnR : (m : ℝ) ≤ (n : ℝ) := by exact_mod_cast hmn
      have hlogm_pos : 0 < Real.log (m : ℝ) := Real.log_pos (by linarith)
      have hlog_le : Real.log (m : ℝ) ≤ Real.log (n : ℝ) :=
        Real.log_le_log (by linarith) hmnR
      have hrpow : (Real.log (m : ℝ)) ^ α ≤ (Real.log (n : ℝ)) ^ α :=
        Real.rpow_le_rpow (le_of_lt hlogm_pos) hlog_le (le_of_lt hα)
      have hden_pos : 0 < (m : ℝ) * (Real.log (m : ℝ)) ^ α := by positivity
      have hden_le : (m : ℝ) * (Real.log (m : ℝ)) ^ α ≤ (n : ℝ) * (Real.log (n : ℝ)) ^ α :=
        mul_le_mul hmnR hrpow (by positivity) (by linarith)
      exact one_div_le_one_div_of_le hden_pos hden_le
  rw [hshift, ← summable_condensed_iff_of_nonneg hg_nonneg (fun _ _ _ h => hg_anti h)]
  rw [← summable_nat_add_iff 1]
  have hcond_eq :
      (fun k : ℕ => (2 : ℝ) ^ (k + 1) * g (2 ^ (k + 1))) =
        (fun k : ℕ => ((Real.log 2) ^ α)⁻¹ * (1 / (((k + 1 : ℕ) : ℝ) ^ α))) := by
    funext k
    have h2k : ¬ (2 ^ (k + 1) < 2) := by
      have : 2 ≤ 2 ^ (k + 1) := Nat.le_self_pow (Nat.succ_ne_zero k) 2
      omega
    simp only [g, if_neg h2k]
    have hcast : ((2 ^ (k + 1) : ℕ) : ℝ) = (2 : ℝ) ^ (k + 1) := by push_cast; rfl
    rw [hcast, Real.log_pow]
    have hmul_rpow : (((k + 1 : ℕ) : ℝ) * Real.log 2) ^ α =
        ((k + 1 : ℕ) : ℝ) ^ α * (Real.log 2) ^ α :=
      Real.mul_rpow (by positivity) (le_of_lt hlog2_pos)
    have h2ne : (2 : ℝ) ^ (k + 1) ≠ 0 := by positivity
    rw [show ((k + 1 : ℕ) : ℝ) * Real.log 2 = (↑(k + 1) : ℝ) * Real.log 2 by rfl]
    rw [hmul_rpow]
    field_simp [h2ne]
    ring
  rw [hcond_eq]
  have hc_ne : ((Real.log 2) ^ α)⁻¹ ≠ 0 := by positivity
  rw [summable_mul_left_iff hc_ne]
  rw [summable_nat_add_iff (f := fun n : ℕ => 1 / (n : ℝ) ^ α) 1]
  exact Real.summable_one_div_nat_rpow
