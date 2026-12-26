import Mathlib.Analysis.Normed.Group.InfiniteSum
import Mathlib.Topology.Instances.Real.Lemmas

/-- Guided Proof `ana_gp_4_1`:
    Absolute convergence implies convergence in `ℝ`. -/
theorem ana_gp_4_1
    (a : ℕ → ℝ)
    (habs : Summable (fun n => |a n|)) :
    Summable a :=
  Summable.of_abs habs
