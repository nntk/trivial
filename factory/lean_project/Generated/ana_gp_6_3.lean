import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.Topology.Algebra.InfiniteSum.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum

/-- Guided Proof `ana_gp_6_3`:
    The power series `∑ xⁿ / n` converges for `|x| < 1` and diverges for `|x| > 1`. -/
theorem ana_gp_6_3
    (x : ℝ) :
    (|x| < 1 → Summable (fun n : ℕ => x ^ n / (n : ℝ))) ∧
    (1 < |x| → ¬ Summable (fun n : ℕ => x ^ n / (n : ℝ))) := by
  constructor
  · intro hx
    have hgeom : Summable (fun n : ℕ => |x| ^ n) :=
      summable_geometric_of_lt_one (abs_nonneg x) hx
    refine Summable.of_norm_bounded (fun n : ℕ => |x| ^ n) hgeom (fun n => ?_)
    rw [Real.norm_eq_abs, abs_div, abs_pow, Nat.abs_cast]
    by_cases hn : n = 0
    · simp [hn]
    · have h1 : (1 : ℝ) ≤ (n : ℝ) := by
        exact_mod_cast Nat.one_le_iff_ne_zero.mpr hn
      exact div_le_self (pow_nonneg (abs_nonneg x) n) h1
  · intro hx hsum
    have htend : Filter.Tendsto (fun n : ℕ => |x| ^ n / (n : ℝ)) Filter.atTop (nhds 0) := by
      have h0 : Filter.Tendsto (fun n : ℕ => |x ^ n / (n : ℝ)|) Filter.atTop (nhds 0) := by
        simpa [abs_zero] using hsum.tendsto_atTop_zero.abs
      convert h0 using 1
      ext n
      rw [abs_div, abs_pow, Nat.abs_cast]
    have hδ : 0 < |x| - 1 := by linarith
    set δ := |x| - 1
    have hbound : ∀ n : ℕ, 1 + (n : ℝ) * δ + (n : ℝ) * ((n : ℝ) - 1) / 2 * δ ^ 2 ≤ (1 + δ) ^ n := by
      intro n
      induction n with
      | zero => simp
      | succ k ih =>
        have h1 : (1 + δ) ^ (k + 1) = (1 + δ) ^ k * (1 + δ) := pow_succ (1 + δ) k
        rw [h1]
        have hstep : (1 + (k : ℝ) * δ + (k : ℝ) * ((k : ℝ) - 1) / 2 * δ ^ 2) * (1 + δ)
            = 1 + ((k : ℝ) + 1) * δ + ((k : ℝ) + 1) * (k : ℝ) / 2 * δ ^ 2
              + (k : ℝ) * ((k : ℝ) - 1) / 2 * δ ^ 3 := by ring
        have hrem : 0 ≤ (k : ℝ) * ((k : ℝ) - 1) / 2 * δ ^ 3 := by
          by_cases hk : k = 0
          · simp [hk]
          · have hk1 : (1 : ℝ) ≤ (k : ℝ) := by
              exact_mod_cast Nat.one_le_iff_ne_zero.mpr hk
            have hk0 : (0 : ℝ) ≤ (k : ℝ) - 1 := by linarith
            positivity
        have hmul : (1 + (k : ℝ) * δ + (k : ℝ) * ((k : ℝ) - 1) / 2 * δ ^ 2) * (1 + δ)
            ≤ (1 + δ) ^ k * (1 + δ) := mul_le_mul_of_nonneg_right ih (by linarith)
        push_cast
        linarith
    have hev := htend.eventually (gt_mem_nhds (show (0 : ℝ) < δ ^ 2 / 2 by positivity))
    obtain ⟨N, hN⟩ := Filter.eventually_atTop.mp hev
    set n := max N 2
    have hn_ge : n ≥ N := le_max_left N 2
    have hn_pos : (0 : ℝ) < (n : ℝ) := by
      have : 2 ≤ n := le_max_right N 2
      positivity
    have hn_lt : |x| ^ n / (n : ℝ) < δ ^ 2 / 2 := hN n hn_ge
    have hlow := hbound n
    have hxe : 1 + δ = |x| := by ring
    rw [hxe] at hlow
    have hge2 : (2 : ℝ) ≤ (n : ℝ) := by
      exact_mod_cast le_max_right N 2
    have hcalc : (δ ^ 2 / 2) * (n : ℝ) ≤ |x| ^ n := by
      have h1 : (n : ℝ) ≤ (n : ℝ) * ((n : ℝ) - 1) := by nlinarith [hge2]
      have h2 : (δ ^ 2 / 2) * (n : ℝ) ≤ (n : ℝ) * ((n : ℝ) - 1) / 2 * δ ^ 2 := by
        nlinarith [sq_nonneg δ, h1]
      have h3 : (0 : ℝ) ≤ 1 + (n : ℝ) * δ := by positivity
      calc (δ ^ 2 / 2) * (n : ℝ)
          ≤ (n : ℝ) * ((n : ℝ) - 1) / 2 * δ ^ 2 := h2
        _ ≤ (1 + (n : ℝ) * δ) + (n : ℝ) * ((n : ℝ) - 1) / 2 * δ ^ 2 := le_add_of_nonneg_left h3
        _ ≤ |x| ^ n := hlow
    have := (div_lt_iff₀ hn_pos).mp hn_lt
    linarith
