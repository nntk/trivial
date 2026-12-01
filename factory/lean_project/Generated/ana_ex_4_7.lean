import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Analysis.Normed.Group.InfiniteSum

open Filter Topology

theorem ana_ex_4_7 (a : ℕ → ℝ) (habs : Summable (fun k => |a k|)) :
    Summable a ∧ |∑' k, a k| ≤ ∑' k, |a k| := by
  have hnorm : Summable (fun k => ‖a k‖) := by
    simpa [Real.norm_eq_abs] using habs
  have hsum : Summable a := Summable.of_norm hnorm
  refine ⟨hsum, ?_⟩
  simpa [Real.norm_eq_abs] using norm_tsum_le_tsum_norm hnorm
