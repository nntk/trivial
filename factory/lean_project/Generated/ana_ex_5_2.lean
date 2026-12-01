import Mathlib.Topology.UniformSpace.UniformConvergence
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic

open Filter Set Metric

theorem ana_ex_5_2 :
    (∀ x ∈ Icc (0 : ℝ) 1,
      Tendsto (fun n : ℕ => (n : ℝ) * x / (1 + ((n : ℝ) * x) ^ 2)) atTop (nhds 0)) ∧
    ¬ TendstoUniformlyOn
        (fun (n : ℕ) (x : ℝ) => (n : ℝ) * x / (1 + ((n : ℝ) * x) ^ 2))
        (fun _ => 0) atTop (Icc 0 1) := by
  constructor
  · intro x hx
    rcases eq_or_lt_of_le hx.1 with rfl | hx_pos
    · simp
    · have hinv : Tendsto (fun n : ℕ => (n : ℝ)⁻¹) atTop (nhds 0) :=
        tendsto_inv_atTop_zero.comp tendsto_natCast_atTop_atTop
      have h_upper : Tendsto (fun n : ℕ => (1 / x) * (n : ℝ)⁻¹) atTop (nhds 0) := by
        have h := hinv.const_mul (1 / x)
        rwa [mul_zero] at h
      refine tendsto_of_tendsto_of_tendsto_of_le_of_le' tendsto_const_nhds h_upper ?_ ?_
      · filter_upwards with n
        positivity
      · filter_upwards [eventually_ge_atTop 1] with n hn
        have hn_pos : (0 : ℝ) < n := Nat.cast_pos.mpr (Nat.succ_le_iff.mp hn)
        have hnx_pos : 0 < (n : ℝ) * x := mul_pos hn_pos hx_pos
        have hnx2_pos : 0 < ((n : ℝ) * x) ^ 2 := sq_pos_of_pos hnx_pos
        calc
          (n : ℝ) * x / (1 + ((n : ℝ) * x) ^ 2)
              ≤ (n : ℝ) * x / ((n : ℝ) * x) ^ 2 :=
                div_le_div_of_nonneg_left hnx_pos.le hnx2_pos (by linarith)
          _ = (1 / x) * (n : ℝ)⁻¹ := by
                have hne_n : (n : ℝ) ≠ 0 := ne_of_gt hn_pos
                have hne_x : x ≠ 0 := ne_of_gt hx_pos
                field_simp [hne_n, hne_x]
                ring
  · intro hunif
    rw [Metric.tendstoUniformlyOn_iff] at hunif
    obtain ⟨N, hN⟩ := (hunif (1 / 4) (by norm_num)).exists_forall_of_atTop
    let n : ℕ := max N 1
    have hn_ge : N ≤ n := le_max_left N 1
    have hn_pos : (0 : ℝ) < n := Nat.cast_pos.mpr (lt_of_lt_of_le Nat.zero_lt_one (le_max_right N 1))
    have hn_ge1 : (1 : ℝ) ≤ n := Nat.one_le_cast.mpr (le_max_right N 1)
    let x : ℝ := 1 / (n : ℝ)
    have hx_mem : x ∈ Icc (0 : ℝ) 1 := ⟨by positivity, (div_le_one hn_pos).mpr hn_ge1⟩
    have hcontra := hN n hn_ge x hx_mem
    have hval : (n : ℝ) * x / (1 + ((n : ℝ) * x) ^ 2) = 1 / 2 := by
      simp only [x]
      have hne : (n : ℝ) ≠ 0 := ne_of_gt hn_pos
      field_simp [hne]
      norm_num
    rw [hval, Real.dist_eq, zero_sub, abs_neg, abs_of_pos (by norm_num : (0 : ℝ) < 1 / 2)] at hcontra
    norm_num at hcontra
