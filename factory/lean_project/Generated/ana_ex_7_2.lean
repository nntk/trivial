import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.Topology.MetricSpace.Basic

/-- Analysis 1 Exercise `ana_ex_7_2`:
    `lim_{x → 0} (e^x - 1 - x) / x^2 = 1 / 2`. -/
theorem ana_ex_7_2 :
    Filter.Tendsto (fun x : ℝ => (Real.exp x - 1 - x) / x ^ 2)
      (nhdsWithin 0 {(0 : ℝ)}ᶜ) (nhds (1 / 2 : ℝ)) := by
  rw [Metric.tendsto_nhdsWithin_nhds]
  intro ε hε
  refine ⟨min 1 ε, lt_min zero_lt_one hε, ?_⟩
  intro x hx hdist
  have hx0 : x ≠ 0 := hx
  rw [Real.dist_eq, sub_zero] at hdist
  have hx1 : |x| ≤ 1 := le_of_lt (lt_of_lt_of_le hdist (min_le_left _ _))
  have hxε : |x| < ε := lt_of_lt_of_le hdist (min_le_right _ _)
  have hbound := Real.exp_bound hx1 (show (0 : ℕ) < 3 by decide)
  simp only [Finset.sum_range_succ, Finset.sum_range_zero, Nat.factorial] at hbound
  norm_num at hbound
  have hdiff : (Real.exp x - 1 - x) / x ^ 2 - 1 / 2 =
      (Real.exp x - (1 + x + x ^ 2 / 2)) / x ^ 2 := by
    field_simp [hx0]
    ring
  rw [Real.dist_eq, hdiff, abs_div, abs_pow]
  have hsq_pos : (0 : ℝ) < |x| ^ 2 := pow_pos (abs_pos.mpr hx0) 2
  rw [div_lt_iff₀ hsq_pos]
  have hbound' : |Real.exp x - (1 + x + x ^ 2 / 2)| ≤ |x| ^ 3 * (4 / 18) := by
    have heq : 0 + 1 + x + x ^ 2 / 2 = 1 + x + x ^ 2 / 2 := by ring
    linarith
  have h1 : |x| ^ 3 * (4 / 18) < ε * |x| ^ 2 := by
    have : |x| ^ 3 * (4 / 18) ≤ |x| ^ 3 := by
      have h3 : (0 : ℝ) ≤ |x| ^ 3 := pow_nonneg (abs_nonneg x) 3
      linarith
    have : |x| ^ 3 < ε * |x| ^ 2 := by
      calc |x| ^ 3 = |x| * |x| ^ 2 := by ring
        _ < ε * |x| ^ 2 := mul_lt_mul_of_pos_right hxε hsq_pos
    linarith
  linarith
