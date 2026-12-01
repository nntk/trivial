import Mathlib.LinearAlgebra.Span.Basic
import Mathlib.Algebra.Module.Pi
import Mathlib.Data.Fin.VecNotation
import Mathlib.Data.Real.Basic

/-- Counterexample: the union of the x-axis and y-axis in `ℝ²` is not a subspace. -/
theorem la_ex_2a_1 :
    ¬ (∀ (U W : Submodule ℝ (Fin 2 → ℝ)),
      ∃ S : Submodule ℝ (Fin 2 → ℝ),
        (S : Set (Fin 2 → ℝ)) = (U : Set (Fin 2 → ℝ)) ∪ (W : Set (Fin 2 → ℝ))) := by
  intro h
  let e1 : Fin 2 → ℝ := ![1, 0]
  let e2 : Fin 2 → ℝ := ![0, 1]
  let U : Submodule ℝ (Fin 2 → ℝ) := Submodule.span ℝ {e1}
  let W : Submodule ℝ (Fin 2 → ℝ) := Submodule.span ℝ {e2}
  obtain ⟨S, hS⟩ := h U W
  have he1 : e1 ∈ S := by
    change e1 ∈ (S : Set (Fin 2 → ℝ))
    rw [hS]
    exact Or.inl (Submodule.subset_span rfl)
  have he2 : e2 ∈ S := by
    change e2 ∈ (S : Set (Fin 2 → ℝ))
    rw [hS]
    exact Or.inr (Submodule.subset_span rfl)
  have hsum : e1 + e2 ∈ (S : Set (Fin 2 → ℝ)) := S.add_mem he1 he2
  rw [hS] at hsum
  rcases hsum with hU | hW
  · rw [SetLike.mem_coe, Submodule.mem_span_singleton] at hU
    obtain ⟨c, hc⟩ := hU
    have h1 := congr_fun hc 1
    simp [e1, e2] at h1
  · rw [SetLike.mem_coe, Submodule.mem_span_singleton] at hW
    obtain ⟨c, hc⟩ := hW
    have h0 := congr_fun hc 0
    simp [e1, e2] at h0
