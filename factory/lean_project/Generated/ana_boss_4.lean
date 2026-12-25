import Mathlib.Analysis.NormedSpace.FunctionSeries
import Mathlib.Analysis.SpecificLimits.Basic
import Mathlib.MeasureTheory.Integral.IntervalIntegral
import Mathlib.MeasureTheory.Integral.DominatedConvergence

/-- Proof Boss `ana_boss_4` (Gliedweise Integration einer Funktionenreihe):
    If `f_n : [0; 1] → ℝ` are continuous with `|f_n(x)| ≤ (1/2)^n` on `[0; 1]`,
    then `S(x) = ∑' n, f_n(x)` is continuous on `[0; 1]` and
    `∫ x in 0..1, ∑' n, f_n(x) = ∑' n, ∫ x in 0..1, f_n(x)`. -/
theorem ana_boss_4
    (f : ℕ → ℝ → ℝ)
    (hcont : ∀ n : ℕ, ContinuousOn (f n) (Set.Icc (0 : ℝ) 1))
    (hbound : ∀ n : ℕ, ∀ x ∈ Set.Icc (0 : ℝ) 1, |f n x| ≤ (1 / 2 : ℝ) ^ n) :
    ContinuousOn (fun x => ∑' n, f n x) (Set.Icc (0 : ℝ) 1) ∧
    (∫ x in (0 : ℝ)..1, ∑' n, f n x) = ∑' n, ∫ x in (0 : ℝ)..1, f n x := by
  have hsum_geom : Summable (fun n : ℕ => (1 / 2 : ℝ) ^ n) :=
    summable_geometric_of_lt_one (by norm_num) (by norm_num)
  have hunif :
      TendstoUniformlyOn
        (fun N x => ∑ n ∈ Finset.range N, f n x)
        (fun x => ∑' n, f n x)
        Filter.atTop
        (Set.Icc (0 : ℝ) 1) := by
    refine tendstoUniformlyOn_tsum_nat hsum_geom ?_
    intro n x hx
    simpa [Real.norm_eq_abs] using hbound n x hx
  have hS_cont : ContinuousOn (fun x => ∑' n, f n x) (Set.Icc (0 : ℝ) 1) := by
    refine hunif.continuousOn ?_
    filter_upwards with N
    exact continuousOn_finset_sum _ (fun n _ => hcont n)
  refine ⟨hS_cont, ?_⟩
  have hS_sum : ∀ x ∈ Set.Icc (0 : ℝ) 1, Summable (fun n : ℕ => f n x) := by
    intro x hx
    exact Summable.of_norm_bounded (fun n => (1 / 2 : ℝ) ^ n) hsum_geom
      (fun n => by simpa [Real.norm_eq_abs] using hbound n x hx)
  have hlim_int :
      Filter.Tendsto
        (fun N : ℕ => ∫ x in (0 : ℝ)..1, ∑ n ∈ Finset.range N, f n x)
        Filter.atTop
        (nhds (∫ x in (0 : ℝ)..1, ∑' n, f n x)) := by
    refine intervalIntegral.tendsto_integral_filter_of_dominated_convergence
      (fun _ => (2 : ℝ)) ?_ ?_ intervalIntegrable_const ?_
    · filter_upwards with N
      have hpc : ContinuousOn (fun x => ∑ n ∈ Finset.range N, f n x) (Set.Icc (0 : ℝ) 1) :=
        continuousOn_finset_sum _ (fun n _ => hcont n)
      exact (hpc.aestronglyMeasurable measurableSet_Icc).mono_set
        (by rw [Set.uIoc_of_le (by norm_num : (0 : ℝ) ≤ 1)]; exact Set.Ioc_subset_Icc_self)
    · filter_upwards with N
      filter_upwards with x hx
      rw [Set.uIoc_of_le (by norm_num : (0 : ℝ) ≤ 1)] at hx
      have hxIcc : x ∈ Set.Icc (0 : ℝ) 1 := Set.Ioc_subset_Icc_self hx
      calc
        ‖∑ n ∈ Finset.range N, f n x‖
            ≤ ∑ n ∈ Finset.range N, ‖f n x‖ := norm_sum_le _ _
        _ ≤ ∑ n ∈ Finset.range N, (1 / 2 : ℝ) ^ n :=
            Finset.sum_le_sum (fun n _ => by simpa [Real.norm_eq_abs] using hbound n x hxIcc)
        _ ≤ ∑' n : ℕ, (1 / 2 : ℝ) ^ n :=
            sum_le_tsum (Finset.range N) (fun n _ => by positivity) hsum_geom
        _ = 2 := by
            rw [tsum_geometric_of_lt_one (by norm_num) (by norm_num)]
            norm_num
    · filter_upwards with x hx
      rw [Set.uIoc_of_le (by norm_num : (0 : ℝ) ≤ 1)] at hx
      exact (hS_sum x (Set.Ioc_subset_Icc_self hx)).hasSum.tendsto_sum_nat
  have hsum_eq :
      ∀ N : ℕ,
        (∫ x in (0 : ℝ)..1, ∑ n ∈ Finset.range N, f n x) =
        ∑ n ∈ Finset.range N, ∫ x in (0 : ℝ)..1, f n x := by
    intro N
    exact intervalIntegral.integral_finset_sum
      (fun n _ => (hcont n).intervalIntegrable_of_Icc (by norm_num))
  simp_rw [hsum_eq] at hlim_int
  have hnorm_int : ∀ n : ℕ, ‖∫ x in (0 : ℝ)..1, f n x‖ ≤ (1 / 2 : ℝ) ^ n := by
    intro n
    have hb := intervalIntegral.norm_integral_le_of_norm_le_const
      (f := f n) (a := (0 : ℝ)) (b := 1) (C := (1 / 2 : ℝ) ^ n) (by
        intro x hx
        rw [Set.uIoc_of_le (by norm_num : (0 : ℝ) ≤ 1)] at hx
        simpa [Real.norm_eq_abs] using hbound n x (Set.Ioc_subset_Icc_self hx))
    simpa using hb
  have hint_summable : Summable (fun n : ℕ => ∫ x in (0 : ℝ)..1, f n x) :=
    Summable.of_norm_bounded (fun n => (1 / 2 : ℝ) ^ n) hsum_geom hnorm_int
  exact tendsto_nhds_unique hlim_int hint_summable.hasSum.tendsto_sum_nat
