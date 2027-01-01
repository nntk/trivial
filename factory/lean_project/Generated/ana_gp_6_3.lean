import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.Analysis.PSeries
import Mathlib.Topology.Order.MonotoneConvergence
import Mathlib.Topology.Algebra.InfiniteSum.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum

/-- Guided Proof `ana_gp_6_3`:
    The power series `∑_{m=1}^∞ x^m / m` (indexed by `n : ℕ` via `m = n + 1`)
    has radius of convergence `ρ = 1`:
    it converges for `|x| < 1`, diverges for `|x| > 1`, diverges at `x = 1`
    (harmonic series), and converges conditionally at `x = -1`
    (alternating harmonic series `∑_{m=1}^∞ (-1)^m / m`). -/
theorem ana_gp_6_3
    (x : ℝ) :
    (|x| < 1 → Summable (fun n : ℕ => x ^ (n + 1) / ((n : ℝ) + 1))) ∧
    (1 < |x| → ¬ Summable (fun n : ℕ => x ^ (n + 1) / ((n : ℝ) + 1))) ∧
    (¬ Summable (fun n : ℕ => (1 : ℝ) ^ (n + 1) / ((n : ℝ) + 1))) ∧
    (∃ L : ℝ, Filter.Tendsto
      (fun N : ℕ => ∑ n ∈ Finset.range N, (-1 : ℝ) ^ (n + 1) / ((n : ℝ) + 1))
      Filter.atTop (nhds L)) := by
  refine ⟨?_, ?_, ?_, ?_⟩
  · intro hx
    have hgeom : Summable (fun n : ℕ => |x| ^ (n + 1)) := by
      simpa [pow_succ] using (summable_geometric_of_lt_one (abs_nonneg x) hx).mul_right |x|
    refine Summable.of_norm_bounded (fun n : ℕ => |x| ^ (n + 1)) hgeom (fun n => ?_)
    rw [Real.norm_eq_abs, abs_div, abs_pow, abs_of_pos (by positivity : (0 : ℝ) < (n : ℝ) + 1)]
    exact div_le_self (pow_nonneg (abs_nonneg x) (n + 1)) (by linarith [Nat.cast_nonneg (α := ℝ) n])
  · intro hx hsum
    have htend : Filter.Tendsto (fun n : ℕ => |x| ^ (n + 1) / ((n : ℝ) + 1))
        Filter.atTop (nhds 0) := by
      have h0 : Filter.Tendsto (fun n : ℕ => |x ^ (n + 1) / ((n : ℝ) + 1)|)
          Filter.atTop (nhds 0) := by
        simpa [abs_zero] using hsum.tendsto_atTop_zero.abs
      convert h0 using 1
      ext n
      rw [abs_div, abs_pow, abs_of_pos (by positivity : (0 : ℝ) < (n : ℝ) + 1)]
    have hδ : 0 < |x| - 1 := by linarith
    set δ := |x| - 1
    have hbound : ∀ m : ℕ, 1 + (m : ℝ) * δ + (m : ℝ) * ((m : ℝ) - 1) / 2 * δ ^ 2 ≤ (1 + δ) ^ m := by
      intro m
      induction m with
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
    set n := max N 1
    have hn_ge : n ≥ N := le_max_left N 1
    have hm_pos : (0 : ℝ) < (n : ℝ) + 1 := by positivity
    have hn_lt : |x| ^ (n + 1) / ((n : ℝ) + 1) < δ ^ 2 / 2 := hN n hn_ge
    have hlow := hbound (n + 1)
    have hxe : 1 + δ = |x| := by ring
    rw [hxe] at hlow
    have hge2 : (2 : ℝ) ≤ (n : ℝ) + 1 := by
      have : (1 : ℝ) ≤ (n : ℝ) := by exact_mod_cast le_max_right N 1
      linarith
    have hcalc : (δ ^ 2 / 2) * ((n : ℝ) + 1) ≤ |x| ^ (n + 1) := by
      have h1 : ((n : ℝ) + 1) ≤ ((n : ℝ) + 1) * (((n : ℝ) + 1) - 1) := by nlinarith [hge2]
      have h2 : (δ ^ 2 / 2) * ((n : ℝ) + 1) ≤ ((n : ℝ) + 1) * (((n : ℝ) + 1) - 1) / 2 * δ ^ 2 := by
        nlinarith [sq_nonneg δ, h1]
      have h3 : (0 : ℝ) ≤ 1 + ((n : ℝ) + 1) * δ := by positivity
      calc (δ ^ 2 / 2) * ((n : ℝ) + 1)
          ≤ ((n : ℝ) + 1) * (((n : ℝ) + 1) - 1) / 2 * δ ^ 2 := h2
        _ ≤ (1 + ((n : ℝ) + 1) * δ) + ((n : ℝ) + 1) * (((n : ℝ) + 1) - 1) / 2 * δ ^ 2 :=
            le_add_of_nonneg_left h3
        _ ≤ |x| ^ (n + 1) := by simpa [Nat.cast_add, Nat.cast_one] using hlow
    have := (div_lt_iff₀ hm_pos).mp hn_lt
    linarith
  · have hshift : ¬ Summable (fun n : ℕ => (((n + 1 : ℕ) : ℝ))⁻¹) :=
      (summable_nat_add_iff 1).not.mpr Real.not_summable_natCast_inv
    simpa [one_div, Nat.cast_add, Nat.cast_one] using hshift
  · let S : ℕ → ℝ := fun N => ∑ n ∈ Finset.range N, (-1 : ℝ) ^ n / ((n : ℝ) + 1)
    have hS_succ : ∀ N, S (N + 1) = S N + (-1 : ℝ) ^ N / ((N : ℝ) + 1) :=
      fun N => Finset.sum_range_succ _ N
    have h_even_step : ∀ k : ℕ, S (2 * (k + 1)) =
        S (2 * k) + 1 / ((2 * k : ℝ) + 1) - 1 / ((2 * k : ℝ) + 2) := by
      intro k
      have h1 : 2 * (k + 1) = (2 * k + 1) + 1 := by omega
      rw [h1, hS_succ, hS_succ]
      have he : (-1 : ℝ) ^ (2 * k) = 1 := by simp [pow_mul]
      have ho : (-1 : ℝ) ^ (2 * k + 1) = -1 := by simp [pow_succ, pow_mul]
      rw [he, ho]
      push_cast
      ring
    have h_odd_step : ∀ k : ℕ, S (2 * (k + 1) + 1) =
        S (2 * k + 1) - 1 / ((2 * k : ℝ) + 2) + 1 / ((2 * k : ℝ) + 3) := by
      intro k
      have h1 : 2 * (k + 1) + 1 = (2 * (k + 1)) + 1 := rfl
      rw [h1, hS_succ, h_even_step]
      have h2 : S (2 * k + 1) = S (2 * k) + 1 / ((2 * k : ℝ) + 1) := by
        rw [hS_succ]
        have he : (-1 : ℝ) ^ (2 * k) = 1 := by simp [pow_mul]
        rw [he]
        push_cast
        ring
      have he2 : (-1 : ℝ) ^ (2 * (k + 1)) = 1 := by simp [pow_mul]
      rw [he2, h2]
      push_cast
      ring
    have h_even_mono : Monotone (fun k : ℕ => S (2 * k)) := by
      refine monotone_nat_of_le_succ (fun k => ?_)
      rw [h_even_step]
      have hpos1 : (0 : ℝ) < (2 * k : ℝ) + 1 := by positivity
      have hle : (2 * k : ℝ) + 1 ≤ (2 * k : ℝ) + 2 := by linarith
      have hdiv : 1 / ((2 * k : ℝ) + 2) ≤ 1 / ((2 * k : ℝ) + 1) :=
        one_div_le_one_div_of_le hpos1 hle
      linarith
    have h_odd_le_one : ∀ k : ℕ, S (2 * k + 1) ≤ 1 := by
      intro k
      induction k with
      | zero =>
        simp [S]
      | succ m ih =>
        rw [h_odd_step]
        have hpos : (0 : ℝ) < (2 * m : ℝ) + 2 := by positivity
        have hle : (2 * m : ℝ) + 2 ≤ (2 * m : ℝ) + 3 := by linarith
        have hdiv : 1 / ((2 * m : ℝ) + 3) ≤ 1 / ((2 * m : ℝ) + 2) :=
          one_div_le_one_div_of_le hpos hle
        linarith
    have h_even_bdd : BddAbove (Set.range (fun k : ℕ => S (2 * k))) := by
      refine ⟨1, ?_⟩
      rintro _ ⟨k, rfl⟩
      have hstep : S (2 * k + 1) = S (2 * k) + 1 / ((2 * k : ℝ) + 1) := by
        rw [hS_succ]
        have he : (-1 : ℝ) ^ (2 * k) = 1 := by simp [pow_mul]
        rw [he]
        push_cast
        ring
      have hpos : (0 : ℝ) ≤ 1 / ((2 * k : ℝ) + 1) := by positivity
      linarith [h_odd_le_one k]
    let L := ⨆ k : ℕ, S (2 * k)
    have h_even_tendsto : Filter.Tendsto (fun k : ℕ => S (2 * k)) Filter.atTop (nhds L) :=
      tendsto_atTop_ciSup h_even_mono h_even_bdd
    have h_term_zero : Filter.Tendsto (fun k : ℕ => 1 / ((2 * k : ℝ) + 1)) Filter.atTop (nhds 0) := by
      refine squeeze_zero (fun k => by positivity) (fun k => ?_) tendsto_one_div_add_atTop_nhds_zero_nat
      have hpos : (0 : ℝ) < (k : ℝ) + 1 := by positivity
      have hle : (k : ℝ) + 1 ≤ (2 * k : ℝ) + 1 := by linarith
      exact one_div_le_one_div_of_le hpos hle
    have h_odd_tendsto : Filter.Tendsto (fun k : ℕ => S (2 * k + 1)) Filter.atTop (nhds L) := by
      have hadd := h_even_tendsto.add h_term_zero
      rw [add_zero] at hadd
      refine hadd.congr (fun k => ?_)
      rw [hS_succ]
      have he : (-1 : ℝ) ^ (2 * k) = 1 := by simp [pow_mul]
      rw [he]
      push_cast
      ring
    have hS_tendsto : Filter.Tendsto S Filter.atTop (nhds L) := by
      refine Metric.tendsto_atTop.mpr (fun ε hε => ?_)
      obtain ⟨K1, hK1⟩ := Metric.tendsto_atTop.mp h_even_tendsto ε hε
      obtain ⟨K2, hK2⟩ := Metric.tendsto_atTop.mp h_odd_tendsto ε hε
      refine ⟨2 * max K1 K2, fun N hN => ?_⟩
      rcases Nat.even_or_odd N with ⟨k, hk⟩ | ⟨k, hk⟩
      · have hk' : N = 2 * k := by omega
        rw [hk']
        exact hK1 k (by omega)
      · rw [hk]
        exact hK2 k (by omega)
    refine ⟨-L, hS_tendsto.neg.congr (fun N => ?_)⟩
    simp only [S, ← Finset.sum_neg_distrib]
    refine Finset.sum_congr rfl fun n _ => ?_
    rw [pow_succ, mul_neg_one, neg_div]
