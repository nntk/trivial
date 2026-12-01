import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas

open Filter Topology

theorem ana_ex_3_8 (a b : ℕ → ℝ) (L₁ L₂ L₁' : ℝ)
    (ha : Tendsto a atTop (nhds L₁))
    (hb : Tendsto b atTop (nhds L₂))
    (ha' : Tendsto a atTop (nhds L₁')) :
    Tendsto (fun n => a n * b n) atTop (nhds (L₁ * L₂)) ∧ L₁ = L₁' := by
  exact ⟨ha.mul hb, tendsto_nhds_unique ha ha'⟩
