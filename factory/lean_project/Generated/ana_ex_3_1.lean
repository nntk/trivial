import Mathlib.Data.Real.Basic
import Mathlib.Topology.Instances.Real.Lemmas
import Mathlib.Topology.MetricSpace.Sequences

open Filter Topology

theorem ana_ex_3_1 (u : ℕ → ℝ) (a : ℝ)
    (hb : ∃ M : ℝ, ∀ n, |u n| ≤ M)
    (huniq : ∀ b : ℝ, (∃ φ : ℕ → ℕ, StrictMono φ ∧ Tendsto (u ∘ φ) atTop (nhds b)) ↔ b = a) :
    Tendsto u atTop (nhds a) := by
  by_contra hnot
  rw [Metric.tendsto_atTop] at hnot
  push_neg at hnot
  rcases hnot with ⟨ε, hε, hfreq⟩
  have hfreq' : ∃ᶠ n in atTop, ε ≤ dist (u n) a := by
    rw [Filter.frequently_atTop]
    exact hfreq
  rcases Filter.extraction_of_frequently_atTop hfreq' with ⟨ψ, hψ_mono, hψ_dist⟩
  rcases hb with ⟨M, hM⟩
  have hmem : ∀ k, (u ∘ ψ) k ∈ Set.Icc (-M) M := fun k => abs_le.mp (hM (ψ k))
  rcases isCompact_Icc.tendsto_subseq hmem with ⟨b, _, τ, hτ_mono, hτ_tend⟩
  have hb_eq : b = a := (huniq b).mp ⟨ψ ∘ τ, hψ_mono.comp hτ_mono, hτ_tend⟩
  subst hb_eq
  rw [Metric.tendsto_atTop] at hτ_tend
  rcases hτ_tend ε hε with ⟨K, hK⟩
  have hlt : dist (u (ψ (τ K))) b < ε := hK K le_rfl
  have hge : ε ≤ dist (u (ψ (τ K))) b := hψ_dist (τ K)
  linarith
