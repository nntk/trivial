import Mathlib.Data.Set.Basic

/-- Analysis 1 Exercise `ana_ex_1_5` (Preimage of an Intersection):
    For every function `f : M → N` and all subsets `A, B ⊆ N`,
    `f ⁻¹' (A ∩ B) = f ⁻¹' A ∩ f ⁻¹' B`. -/
theorem ana_ex_1_5 {M N : Type*} (f : M → N) (A B : Set N) :
    f ⁻¹' (A ∩ B) = f ⁻¹' A ∩ f ⁻¹' B := by
  ext x
  rfl
