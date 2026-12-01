import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.PSeries
import Mathlib.Topology.UniformSpace.UniformConvergence
import Mathlib.Analysis.Normed.Group.InfiniteSum

open Filter Metric

theorem ana_ex_6_4 :
    TendstoUniformly
      (fun N (x : ℝ) => ∑ k ∈ Finset.range N, Real.cos ((k + 1 : ℕ) * x) / (((k + 1 : ℕ) : ℝ) ^ 2 + x ^ 2))
      (fun x : ℝ => ∑' k : ℕ, Real.cos ((k + 1 : ℕ) * x) / (((k + 1 : ℕ) : ℝ) ^ 2 + x ^ 2))
      atTop ∧
    Continuous (fun x : ℝ => ∑' k : ℕ, Real.cos ((k + 1 : ℕ) * x) / (((k + 1 : ℕ) : ℝ) ^ 2 + x ^ 2)) := by
  let f : ℕ → ℝ → ℝ := fun k x => Real.cos ((k + 1 : ℕ) * x) / (((k + 1 : ℕ) : ℝ) ^ 2 + x ^ 2)
  let u : ℕ → ℝ := fun k => (1 : ℝ) / ((k + 1 : ℕ) : ℝ) ^ 2
  have hu : Summable u := by
    have h2 : Summable (fun n : ℕ => ((n : ℝ) ^ 2)⁻¹) :=
      Real.summable_nat_pow_inv.mpr (by norm_num)
    have hshift := h2.comp_injective Nat.succ_injective
    simpa [u, one_div, Function.comp_def, Nat.cast_succ] using hshift
  have hbound : ∀ (k : ℕ) (x : ℝ), ‖f k x‖ ≤ u k := by
    intro k x
    have hk_pos : (0 : ℝ) < ((k + 1 : ℕ) : ℝ) ^ 2 := by positivity
    have hden_pos : (0 : ℝ) < ((k + 1 : ℕ) : ℝ) ^ 2 + x ^ 2 := by positivity
    simp only [f, u, Real.norm_eq_abs, abs_div, abs_of_pos hden_pos]
    calc
      |Real.cos ((k + 1 : ℕ) * x)| / (((k + 1 : ℕ) : ℝ) ^ 2 + x ^ 2)
          ≤ 1 / (((k + 1 : ℕ) : ℝ) ^ 2 + x ^ 2) :=
            div_le_div_of_nonneg_right (Real.abs_cos_le_one _) hden_pos.le
      _ ≤ 1 / ((k + 1 : ℕ) : ℝ) ^ 2 :=
            div_le_div_of_nonneg_left zero_le_one hk_pos (le_add_of_nonneg_right (sq_nonneg x))
  have hunif :
      TendstoUniformly
        (fun N (x : ℝ) => ∑ k ∈ Finset.range N, f k x)
        (fun x : ℝ => ∑' k : ℕ, f k x)
        atTop := by
    rw [Metric.tendstoUniformly_iff]
    intro ε hε
    have hsum_u := hu.hasSum.tendsto_sum_nat
    rw [Metric.tendsto_atTop] at hsum_u
    obtain ⟨N, hN⟩ := hsum_u ε hε
    filter_upwards [eventually_ge_atTop N] with n hn x
    have hfx_sum : Summable (fun k => f k x) :=
      Summable.of_norm_bounded u hu (fun k => hbound k x)
    have htail_f : (∑' k : ℕ, f k x) - (∑ k ∈ Finset.range n, f k x) = ∑' k : ℕ, f (k + n) x := by
      have := sum_add_tsum_nat_add n hfx_sum
      linarith
    have htail_u : (∑' k : ℕ, u k) - (∑ k ∈ Finset.range n, u k) = ∑' k : ℕ, u (k + n) := by
      have := sum_add_tsum_nat_add n hu
      linarith
    have hu_shift : Summable (fun k : ℕ => u (k + n)) :=
      (summable_nat_add_iff n).mpr hu
    have hf_shift_norm : Summable (fun k : ℕ => ‖f (k + n) x‖) :=
      Summable.of_nonneg_of_le (fun _ => norm_nonneg _) (fun k => hbound (k + n) x) hu_shift
    have hdist_u : dist (∑ k ∈ Finset.range n, u k) (∑' k : ℕ, u k) < ε := hN n hn
    have htail_u_nonneg : 0 ≤ ∑' k : ℕ, u (k + n) :=
      tsum_nonneg (fun k => by simp only [u]; positivity)
    have htail_u_lt : (∑' k : ℕ, u (k + n)) < ε := by
      rw [Real.dist_eq, abs_sub_comm, htail_u, abs_of_nonneg htail_u_nonneg] at hdist_u
      exact hdist_u
    calc
      dist (∑' k : ℕ, f k x) (∑ k ∈ Finset.range n, f k x)
          = ‖(∑' k : ℕ, f k x) - (∑ k ∈ Finset.range n, f k x)‖ := dist_eq_norm _ _
      _ = ‖∑' k : ℕ, f (k + n) x‖ := by rw [htail_f]
      _ ≤ ∑' k : ℕ, ‖f (k + n) x‖ := norm_tsum_le_tsum_norm hf_shift_norm
      _ ≤ ∑' k : ℕ, u (k + n) := tsum_le_tsum (fun k => hbound (k + n) x) hf_shift_norm hu_shift
      _ < ε := htail_u_lt
  have hcont : Continuous (fun x : ℝ => ∑' k : ℕ, f k x) := by
    refine hunif.continuous (Eventually.of_forall (fun N => ?_))
    refine continuous_finset_sum _ (fun k _ => ?_)
    refine (Real.continuous_cos.comp (continuous_const.mul continuous_id)).div
      (continuous_const.add (continuous_id.pow 2)) ?_
    intro x
    positivity
  exact ⟨hunif, hcont⟩
