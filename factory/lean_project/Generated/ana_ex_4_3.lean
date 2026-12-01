import Mathlib.Data.Real.Sqrt
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Topology.Order.MonotoneConvergence
import Mathlib.Analysis.PSeries

open Filter Topology

private noncomputable def alt_term (k : ℕ) : ℝ := (-1 : ℝ) ^ k / Real.sqrt ((k : ℝ) + 1)

private noncomputable def alt_sum (N : ℕ) : ℝ := ∑ k ∈ Finset.range N, alt_term k

private lemma alt_u_anti : Antitone (fun k : ℕ => 1 / Real.sqrt ((k : ℝ) + 1)) := by
  intro a b hab
  apply one_div_le_one_div_of_le (Real.sqrt_pos.mpr (by positivity))
  apply Real.sqrt_le_sqrt
  have : (a : ℝ) ≤ (b : ℝ) := by exact_mod_cast hab
  linarith

private lemma alt_sum_even_mono : Monotone (fun n => alt_sum (2 * n)) := by
  refine monotone_nat_of_le_succ fun n => ?_
  unfold alt_sum
  rw [show 2 * (n + 1) = 2 * n + 1 + 1 by omega, Finset.sum_range_succ, Finset.sum_range_succ]
  unfold alt_term
  have hp1 : (-1 : ℝ) ^ (2 * n) = 1 := by rw [pow_mul]; norm_num
  have hp2 : (-1 : ℝ) ^ (2 * n + 1) = -1 := by rw [pow_succ, pow_mul]; norm_num
  rw [hp1, hp2, neg_div]
  have hanti : 1 / Real.sqrt (((2 * n + 1 : ℕ) : ℝ) + 1) ≤ 1 / Real.sqrt (((2 * n : ℕ) : ℝ) + 1) :=
    alt_u_anti (by omega)
  linarith

private lemma alt_sum_odd_anti : Antitone (fun n => alt_sum (2 * n + 1)) := by
  refine antitone_nat_of_succ_le fun n => ?_
  unfold alt_sum
  rw [show 2 * (n + 1) + 1 = (2 * n + 1) + 1 + 1 by omega, Finset.sum_range_succ, Finset.sum_range_succ]
  unfold alt_term
  have hp1 : (-1 : ℝ) ^ (2 * n + 1) = -1 := by rw [pow_succ, pow_mul]; norm_num
  have hp2 : (-1 : ℝ) ^ (2 * n + 1 + 1) = 1 := by
    rw [show 2 * n + 1 + 1 = 2 * (n + 1) by omega, pow_mul]; norm_num
  rw [hp1, hp2, neg_div]
  have hanti : 1 / Real.sqrt (((2 * n + 1 + 1 : ℕ) : ℝ) + 1) ≤ 1 / Real.sqrt (((2 * n + 1 : ℕ) : ℝ) + 1) :=
    alt_u_anti (by omega)
  have hcast : ((2 * n + 1 + 1 : ℕ) : ℝ) = ((2 * n + 2 : ℕ) : ℝ) := by push_cast; ring
  rw [hcast] at hanti
  linarith

private lemma alt_sum_even_le_one (n : ℕ) : alt_sum (2 * n) ≤ 1 := by
  have h1 : alt_sum (2 * n) ≤ alt_sum (2 * n + 1) := by
    unfold alt_sum
    rw [Finset.sum_range_succ]
    unfold alt_term
    rw [show (-1 : ℝ) ^ (2 * n) = 1 by rw [pow_mul]; norm_num]
    have : 0 ≤ 1 / Real.sqrt (((2 * n : ℕ) : ℝ) + 1) := by positivity
    linarith
  have h2 : alt_sum (2 * n + 1) ≤ alt_sum (2 * 0 + 1) := alt_sum_odd_anti (Nat.zero_le n)
  have h3 : alt_sum (2 * 0 + 1) = 1 := by
    unfold alt_sum alt_term
    simp
  linarith

private lemma inv_sqrt_tendsto_zero :
    Tendsto (fun k : ℕ => 1 / Real.sqrt ((k : ℝ) + 1)) atTop (nhds 0) := by
  rw [Metric.tendsto_atTop]
  intro ε hε
  obtain ⟨N, hN⟩ := exists_nat_gt (1 / ε ^ 2)
  refine ⟨N, fun k hk => ?_⟩
  rw [Real.dist_eq, sub_zero, abs_of_pos (by positivity)]
  have hpos : 0 < Real.sqrt ((k : ℝ) + 1) := Real.sqrt_pos.mpr (by positivity)
  rw [div_lt_iff₀ hpos]
  have h1 : 1 / ε ^ 2 < (k : ℝ) + 1 := by
    have : (N : ℝ) ≤ (k : ℝ) := by exact_mod_cast hk
    linarith
  have h2 : (1 / ε) ^ 2 < Real.sqrt ((k : ℝ) + 1) ^ 2 := by
    rw [Real.sq_sqrt (by positivity), div_pow, one_pow]
    exact h1
  have h3 : 1 / ε < Real.sqrt ((k : ℝ) + 1) := by nlinarith [div_pos one_pos hε]
  have := (div_lt_iff₀ hε).mp h3
  linarith

theorem ana_ex_4_3 :
    (∀ a : ℕ → ℝ, (∀ k, 0 ≤ a k) → Summable a → Summable (fun k => (a k) ^ 2)) ∧
    ¬ (∀ a : ℕ → ℝ,
      (∃ S : ℝ, Tendsto (fun N => ∑ k ∈ Finset.range N, a k) atTop (nhds S)) →
      Summable (fun k => (a k) ^ 2)) := by
  constructor
  · intro a hnonneg hsum
    have hzero : Tendsto a atTop (nhds 0) := hsum.tendsto_atTop_zero
    rw [Metric.tendsto_atTop] at hzero
    rcases hzero 1 zero_lt_one with ⟨N, hN⟩
    rw [← summable_nat_add_iff N]
    refine Summable.of_nonneg_of_le (fun k => sq_nonneg _) (fun k => ?_)
      ((summable_nat_add_iff N).mpr hsum)
    have hle1 : a (k + N) ≤ 1 := by
      have hd := hN (k + N) (Nat.le_add_left N k)
      rw [Real.dist_eq, sub_zero, abs_of_nonneg (hnonneg (k + N))] at hd
      exact le_of_lt hd
    nlinarith [hnonneg (k + N)]
  · intro hfalse
    have hconv : ∃ S : ℝ, Tendsto alt_sum atTop (nhds S) := by
      have hbdd : BddAbove (Set.range (fun n => alt_sum (2 * n))) := by
        refine ⟨1, ?_⟩
        rintro _ ⟨n, rfl⟩
        exact alt_sum_even_le_one n
      set L : ℝ := ⨆ n, alt_sum (2 * n)
      have heven : Tendsto (fun n => alt_sum (2 * n)) atTop (nhds L) :=
        tendsto_atTop_ciSup alt_sum_even_mono hbdd
      have hodd : Tendsto (fun n => alt_sum (2 * n + 1)) atTop (nhds L) := by
        have hsum_eq : (fun n => alt_sum (2 * n + 1)) =
            (fun n => alt_sum (2 * n) + 1 / Real.sqrt (((2 * n : ℕ) : ℝ) + 1)) := by
          ext n
          unfold alt_sum alt_term
          rw [Finset.sum_range_succ, show (-1 : ℝ) ^ (2 * n) = 1 by rw [pow_mul]; norm_num]
        rw [hsum_eq]
        have hu : Tendsto (fun n => 1 / Real.sqrt (((2 * n : ℕ) : ℝ) + 1)) atTop (nhds 0) :=
          inv_sqrt_tendsto_zero.comp (Filter.tendsto_atTop_mono (fun n => by dsimp; omega) tendsto_id)
        simpa using heven.add hu
      refine ⟨L, ?_⟩
      rw [Metric.tendsto_atTop] at heven hodd ⊢
      intro ε hε
      rcases heven ε hε with ⟨N₁, hN₁⟩
      rcases hodd ε hε with ⟨N₂, hN₂⟩
      refine ⟨2 * max N₁ N₂, fun N hN => ?_⟩
      rcases Nat.even_or_odd N with ⟨m, hm⟩ | ⟨m, hm⟩
      · subst hm
        rw [← two_mul]
        exact hN₁ m (by omega)
      · subst hm
        exact hN₂ m (by omega)
    have hsq_sum : Summable (fun k => (alt_term k) ^ 2) := hfalse alt_term hconv
    have hsq_eq : (fun k => (alt_term k) ^ 2) = (fun k : ℕ => (1 : ℝ) / ((k : ℝ) + 1)) := by
      ext k
      unfold alt_term
      rw [div_pow, ← pow_mul, mul_comm, pow_mul]
      norm_num
      rw [Real.sq_sqrt (by positivity)]
    rw [hsq_eq] at hsq_sum
    have hharm : Summable (fun k : ℕ => (1 : ℝ) / (k : ℝ)) := by
      rw [← summable_nat_add_iff 1]
      simpa [Nat.cast_add] using hsq_sum
    exact Real.not_summable_one_div_natCast hharm
