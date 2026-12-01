import Mathlib.Topology.MetricSpace.Basic

theorem ana_ex_5_6 (f g : ℝ → ℝ) (a : ℝ)
    (hf : ContinuousAt f a) (hg : ContinuousAt g (f a)) :
    ContinuousAt (fun x => g (f x)) a := by
  rw [Metric.continuousAt_iff] at hf hg ⊢
  intro ε hε
  obtain ⟨η, hη, hgη⟩ := hg ε hε
  obtain ⟨δ, hδ, hfδ⟩ := hf η hη
  refine ⟨δ, hδ, ?_⟩
  intro x hx
  exact hgη (hfδ hx)
