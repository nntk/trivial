import Mathlib.Data.Set.Image

/-- Guided Proof `ana_gp_1_3`:
    For `f : X → Y`, `f(f⁻¹(B)) ⊆ B` always holds, and `f(f⁻¹(B)) = B` for all `B ⊆ Y` iff `f` is surjective. -/
theorem ana_gp_1_3
    {X Y : Type*}
    (f : X → Y) :
    (∀ B : Set Y, f '' (f ⁻¹' B) ⊆ B) ∧
    ((∀ B : Set Y, f '' (f ⁻¹' B) = B) ↔ Function.Surjective f) := by
  refine ⟨fun B _ hy => by rcases hy with ⟨x, hx, rfl⟩; exact hx, ?_⟩
  constructor
  · intro h y
    have hmem : y ∈ f '' (f ⁻¹' ({y} : Set Y)) := by
      rw [h {y}]
      exact Set.mem_singleton y
    obtain ⟨x, _, hfx⟩ := hmem
    exact ⟨x, hfx⟩
  · intro hsurj B
    ext y
    simp only [Set.mem_image, Set.mem_preimage]
    constructor
    · rintro ⟨x, hx, rfl⟩
      exact hx
    · intro hy
      obtain ⟨x, rfl⟩ := hsurj y
      exact ⟨x, hy, rfl⟩
