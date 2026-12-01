import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Order.LiminfLimsup

open Filter

private noncomputable def seq_3_2 (n : ℕ) : ℝ := (-1 : ℝ) ^ n * (2 - 3 / ((n : ℝ) + 1))

private lemma seq_3_2_bounds (n : ℕ) : -2 ≤ seq_3_2 n ∧ seq_3_2 n ≤ 2 := by
  unfold seq_3_2
  have hn : (0 : ℝ) < (n : ℝ) + 1 := by positivity
  have h3 : 3 / ((n : ℝ) + 1) ≤ 3 := by
    rw [div_le_iff₀ hn]
    have : (0 : ℝ) ≤ (n : ℝ) := Nat.cast_nonneg n
    linarith
  have h3_pos : (0 : ℝ) < 3 / ((n : ℝ) + 1) := by positivity
  rcases Nat.even_or_odd n with ⟨k, hk⟩ | ⟨k, hk⟩
  · subst hk
    rw [show (-1 : ℝ) ^ (k + k) = 1 by rw [← two_mul, pow_mul]; norm_num]
    constructor <;> linarith
  · subst hk
    rw [show (-1 : ℝ) ^ (2 * k + 1) = -1 by rw [pow_succ, pow_mul]; norm_num]
    constructor <;> linarith

theorem ana_ex_3_2 :
    Filter.liminf (fun n : ℕ => (-1 : ℝ) ^ n * (2 - 3 / ((n : ℝ) + 1))) atTop = -2 ∧
    Filter.limsup (fun n : ℕ => (-1 : ℝ) ^ n * (2 - 3 / ((n : ℝ) + 1))) atTop = 2 := by
  change Filter.liminf seq_3_2 atTop = -2 ∧ Filter.limsup seq_3_2 atTop = 2
  have hbdd_above : IsBoundedUnder (· ≤ ·) atTop seq_3_2 :=
    ⟨2, eventually_map.mpr (Eventually.of_forall fun n => (seq_3_2_bounds n).2)⟩
  have hbdd_below : IsBoundedUnder (· ≥ ·) atTop seq_3_2 :=
    ⟨-2, eventually_map.mpr (Eventually.of_forall fun n => (seq_3_2_bounds n).1)⟩
  constructor
  · apply le_antisymm
    · refine le_of_forall_pos_le_add fun ε hε => ?_
      refine Filter.liminf_le_of_frequently_le ?_ hbdd_below
      rw [Filter.frequently_atTop]
      intro N
      obtain ⟨k, hk⟩ := exists_nat_gt (max (N : ℝ) (3 / ε))
      refine ⟨2 * k + 1, ?_, ?_⟩
      · have hNk : (N : ℝ) < k := lt_of_le_of_lt (le_max_left _ _) hk
        have : N < k := by exact_mod_cast hNk
        omega
      · unfold seq_3_2
        rw [show (-1 : ℝ) ^ (2 * k + 1) = -1 by rw [pow_succ, pow_mul]; norm_num]
        have hεk : 3 / ε < k := lt_of_le_of_lt (le_max_right _ _) hk
        have hpos : (0 : ℝ) < (2 * k + 1 : ℕ) + 1 := by positivity
        have hlt : 3 / (((2 * k + 1 : ℕ) : ℝ) + 1) < ε := by
          rw [div_lt_iff₀ hpos]
          have h3 : 3 < k * ε := (div_lt_iff₀ hε).mp hεk
          push_cast
          nlinarith
        linarith
    · exact Filter.le_liminf_of_le hbdd_above.isCoboundedUnder_ge
        (Eventually.of_forall fun n => (seq_3_2_bounds n).1)
  · apply le_antisymm
    · exact Filter.limsup_le_of_le hbdd_below.isCoboundedUnder_le
        (Eventually.of_forall fun n => (seq_3_2_bounds n).2)
    · refine le_of_forall_pos_le_add fun ε hε => ?_
      have hle : 2 - ε ≤ Filter.limsup seq_3_2 atTop := by
        refine Filter.le_limsup_of_frequently_le ?_ hbdd_above
        rw [Filter.frequently_atTop]
        intro N
        obtain ⟨k, hk⟩ := exists_nat_gt (max (N : ℝ) (3 / ε))
        refine ⟨2 * k, ?_, ?_⟩
        · have hNk : (N : ℝ) < k := lt_of_le_of_lt (le_max_left _ _) hk
          have : N < k := by exact_mod_cast hNk
          omega
        · unfold seq_3_2
          rw [show (-1 : ℝ) ^ (2 * k) = 1 by rw [pow_mul]; norm_num]
          have hεk : 3 / ε < k := lt_of_le_of_lt (le_max_right _ _) hk
          have hpos : (0 : ℝ) < ((2 * k : ℕ) : ℝ) + 1 := by positivity
          have hlt : 3 / (((2 * k : ℕ) : ℝ) + 1) < ε := by
            rw [div_lt_iff₀ hpos]
            have h3 : 3 < k * ε := (div_lt_iff₀ hε).mp hεk
            push_cast
            nlinarith
          linarith
      linarith
