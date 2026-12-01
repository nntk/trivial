import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic
import Mathlib.Analysis.PSeries

open Filter Topology

private noncomputable def counter_b (k : ℕ) : ℝ :=
  if Even k then 1 / ((k / 2 : ℕ) + 1 : ℝ) else (1 / 2 : ℝ) ^ (k / 2 + 1)

private lemma nat_add_one_le_two_pow (m : ℕ) : m + 1 ≤ 2 ^ (m + 1) := by
  induction m with
  | zero => norm_num
  | succ m ih =>
    calc m + 1 + 1 ≤ 2 ^ (m + 1) + 1 := Nat.add_le_add_right ih 1
      _ ≤ 2 ^ (m + 1) + 2 ^ (m + 1) := Nat.add_le_add_left (Nat.one_le_two_pow) _
      _ = 2 ^ (m + 2) := by ring

private lemma sum_half_pow_le_one (N : ℕ) :
    ∑ m ∈ Finset.range N, (1 / 2 : ℝ) ^ (m + 1) = 1 - (1 / 2 : ℝ) ^ N := by
  induction N with
  | zero => simp
  | succ n ih =>
    rw [Finset.sum_range_succ, ih, pow_succ]
    ring

private lemma counter_sum_even (N : ℕ) :
    ∑ k ∈ Finset.range (2 * N), (-1 : ℝ) ^ (k + 1) * counter_b (k + 1) =
      (∑ m ∈ Finset.range N, (1 : ℝ) / ((m : ℝ) + 2)) -
      (∑ m ∈ Finset.range N, (1 / 2 : ℝ) ^ (m + 1)) := by
  induction N with
  | zero => simp
  | succ n ih =>
    rw [show 2 * (n + 1) = 2 * n + 1 + 1 by omega]
    rw [Finset.sum_range_succ, Finset.sum_range_succ, ih]
    rw [Finset.sum_range_succ, Finset.sum_range_succ]
    have hodd : ¬ Even (2 * n + 1) := by
      intro ⟨r, hr⟩; omega
    have heven : Even (2 * n + 1 + 1) := ⟨n + 1, by omega⟩
    have hb1 : counter_b (2 * n + 1) = (1 / 2 : ℝ) ^ (n + 1) := by
      unfold counter_b
      rw [if_neg hodd]
      have : (2 * n + 1) / 2 = n := by omega
      rw [this]
    have hb2 : counter_b (2 * n + 1 + 1) = 1 / ((n : ℝ) + 2) := by
      unfold counter_b
      rw [if_pos heven]
      have : (2 * n + 1 + 1) / 2 = n + 1 := by omega
      rw [this]
      push_cast
      ring
    have hp1 : (-1 : ℝ) ^ (2 * n + 1) = -1 := by rw [pow_succ, pow_mul]; norm_num
    have hp2 : (-1 : ℝ) ^ (2 * n + 1 + 1) = 1 := by
      rw [show 2 * n + 1 + 1 = 2 * (n + 1) by omega, pow_mul]; norm_num
    rw [hb1, hb2, hp1, hp2]
    ring

theorem ana_ex_4_2 :
    ¬ (∀ b : ℕ → ℝ, (∀ k, 0 < b k) → Tendsto b atTop (nhds 0) →
      ∃ S : ℝ, Tendsto (fun N => ∑ k ∈ Finset.range N, (-1 : ℝ) ^ (k + 1) * b (k + 1))
        atTop (nhds S)) := by
  intro h
  have hpos : ∀ k, 0 < counter_b k := by
    intro k
    unfold counter_b
    split_ifs <;> positivity
  have hzero : Tendsto counter_b atTop (nhds 0) := by
    refine squeeze_zero (fun k => le_of_lt (hpos k)) (g := fun k => 1 / ((k / 2 : ℕ) + 1 : ℝ)) ?_ ?_
    · intro k
      unfold counter_b
      split_ifs
      · exact le_rfl
      · rw [one_div_pow]
        have hle : ((k / 2 : ℕ) + 1 : ℝ) ≤ (2 : ℝ) ^ (k / 2 + 1) := by
          exact_mod_cast nat_add_one_le_two_pow (k / 2)
        exact one_div_le_one_div_of_le (by positivity) hle
    · rw [Metric.tendsto_atTop]
      intro ε hε
      obtain ⟨M, hM⟩ := exists_nat_gt (1 / ε)
      refine ⟨2 * M, fun k hk => ?_⟩
      rw [Real.dist_eq, sub_zero, abs_of_pos (by positivity)]
      have hkm : M ≤ k / 2 := by omega
      have hpos' : (0 : ℝ) < ((k / 2 : ℕ) : ℝ) + 1 := by positivity
      rw [div_lt_iff₀ hpos']
      have h1 : 1 < ε * (M : ℝ) := by
        have := (div_lt_iff₀ hε).mp hM
        linarith
      have hMle : (M : ℝ) ≤ ((k / 2 : ℕ) : ℝ) := by exact_mod_cast hkm
      nlinarith
  rcases h counter_b hpos hzero with ⟨S, hS⟩
  have heven_tend : Tendsto (fun N => ∑ k ∈ Finset.range (2 * N), (-1 : ℝ) ^ (k + 1) * counter_b (k + 1))
      atTop (nhds S) :=
    hS.comp (Filter.tendsto_atTop_mono (fun n => by dsimp; omega) tendsto_id)
  rw [Metric.tendsto_atTop] at heven_tend
  rcases heven_tend 1 zero_lt_one with ⟨N₀, hN₀⟩
  have hbdd : ∀ N, ∑ m ∈ Finset.range N, (1 : ℝ) / ((m : ℝ) + 2) ≤
      max (∑ m ∈ Finset.range N₀, (1 : ℝ) / ((m : ℝ) + 2)) (S + 2) := by
    intro N
    by_cases hN : N₀ ≤ N
    · refine le_trans ?_ (le_max_right _ _)
      have hdist := hN₀ N hN
      rw [Real.dist_eq, counter_sum_even, sum_half_pow_le_one] at hdist
      have h1 : (∑ m ∈ Finset.range N, (1 : ℝ) / ((m : ℝ) + 2)) - (1 - (1 / 2 : ℝ) ^ N) - S < 1 :=
        (abs_lt.mp hdist).2
      have hpow : (0 : ℝ) ≤ (1 / 2 : ℝ) ^ N := by positivity
      linarith
    · refine le_trans ?_ (le_max_left _ _)
      have hle : N ≤ N₀ := by omega
      exact Finset.sum_le_sum_of_subset_of_nonneg (Finset.range_mono hle) fun _ _ _ => by positivity
  have hsum : Summable (fun m : ℕ => (1 : ℝ) / ((m : ℝ) + 2)) :=
    summable_of_sum_range_le (fun m => by positivity) hbdd
  have hharm : Summable (fun m : ℕ => (1 : ℝ) / (m : ℝ)) := by
    rw [← summable_nat_add_iff 2]
    simpa [Nat.cast_add] using hsum
  exact Real.not_summable_one_div_natCast hharm
