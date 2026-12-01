import Mathlib.Topology.Order.Compact
import Mathlib.Topology.Instances.Real.Lemmas

open Set

theorem ana_ex_5_9 (a b : ℝ) (hab : a ≤ b) (f : ℝ → ℝ)
    (hf : ContinuousOn f (Icc a b)) (hpos : ∀ x ∈ Icc a b, 0 < f x) :
    ∃ m : ℝ, 0 < m ∧ ∀ x ∈ Icc a b, m ≤ f x := by
  have hne : (Icc a b).Nonempty := nonempty_Icc.mpr hab
  obtain ⟨x₀, hx₀_mem, hx₀_min⟩ := isCompact_Icc.exists_isMinOn hne hf
  refine ⟨f x₀, hpos x₀ hx₀_mem, ?_⟩
  intro x hx
  exact hx₀_min hx
