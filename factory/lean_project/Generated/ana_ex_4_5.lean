import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.PSeries

open Filter Topology

theorem ana_ex_4_5 :
    ¬ (∀ a : ℕ → ℝ, Tendsto a atTop (nhds 0) →
      ∃ S : ℝ, Tendsto (fun N => ∑ k ∈ Finset.range N, a k) atTop (nhds S)) := by
  intro h
  have hzero : Tendsto (fun k : ℕ => (1 : ℝ) / ((k : ℝ) + 1)) atTop (nhds 0) :=
    tendsto_one_div_add_atTop_nhds_zero_nat
  rcases h (fun k : ℕ => (1 : ℝ) / ((k : ℝ) + 1)) hzero with ⟨S, hS⟩
  have hsum : Summable (fun k : ℕ => (1 : ℝ) / ((k : ℝ) + 1)) :=
    ⟨S, (hasSum_iff_tendsto_nat_of_nonneg (fun k => by positivity) S).mpr hS⟩
  have hharm : Summable (fun k : ℕ => (1 : ℝ) / (k : ℝ)) := by
    rw [← summable_nat_add_iff 1]
    simpa [Nat.cast_add] using hsum
  exact Real.not_summable_one_div_natCast hharm
