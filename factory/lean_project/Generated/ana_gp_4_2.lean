import Mathlib.Analysis.Normed.Group.InfiniteSum
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum

/-- Guided Proof `ana_gp_4_2`:
    If `a_k ≥ 0` and `∑ a_k < ∞`, then `∑ a_k² < ∞`. -/
theorem ana_gp_4_2
    (a : ℕ → ℝ)
    (hnn : ∀ k : ℕ, 0 ≤ a k)
    (hsum : Summable a) :
    Summable (fun k => (a k) ^ 2) := by
  have htend : Filter.Tendsto a Filter.atTop (nhds 0) := hsum.tendsto_atTop_zero
  have hev : ∀ᶠ k in Filter.atTop, a k < 1 :=
    htend.eventually (gt_mem_nhds (by norm_num : (0 : ℝ) < 1))
  have hle : ∀ᶠ k in Filter.atTop, (a k) ^ 2 ≤ a k :=
    hev.mono (fun k hk => by
      have h0 : 0 ≤ a k := hnn k
      nlinarith)
  obtain ⟨N, hN⟩ := Filter.eventually_atTop.mp hle
  rw [← summable_nat_add_iff N]
  have htail : Summable (fun k => a (k + N)) := (summable_nat_add_iff N).mpr hsum
  exact Summable.of_norm_bounded (fun k => a (k + N)) htail (fun k => by
    rw [Real.norm_eq_abs, abs_of_nonneg (sq_nonneg _)]
    exact hN (k + N) (Nat.le_add_left N k))
