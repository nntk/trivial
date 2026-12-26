import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.SpecificLimits.Basic
import Mathlib.Tactic.Linarith

/-- Guided Proof `ana_gp_3_2` (Kontraktive Folge):
    If `|a (n + 1) - a n| ≤ C * q ^ n` with `0 ≤ q < 1` and `C ≥ 0`,
    then `a` converges in `ℝ`. -/
theorem ana_gp_3_2
    (a : ℕ → ℝ) (C q : ℝ)
    (hC : 0 ≤ C) (hq0 : 0 ≤ q) (hq1 : q < 1)
    (hstep : ∀ n : ℕ, |a (n + 1) - a n| ≤ C * q ^ n) :
    ∃ L : ℝ, Filter.Tendsto a Filter.atTop (nhds L) := by
  have hcauchy : CauchySeq a := by
    apply cauchySeq_of_le_geometric q C hq1
    intro n
    rw [Real.dist_eq, abs_sub_comm]
    exact hstep n
  have _ := hC
  have _ := hq0
  exact cauchySeq_tendsto_of_complete hcauchy
