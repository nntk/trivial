import Mathlib.Data.Set.Image

/-- Guided Proof `ana_gp_1_2`:
    For `f : X → Y`, `A ⊆ f⁻¹(f(A))` always holds, and `f⁻¹(f(A)) = A` for all `A ⊆ X` iff `f` is injective. -/
theorem ana_gp_1_2
    {X Y : Type*}
    (f : X → Y) :
    (∀ A : Set X, A ⊆ f ⁻¹' (f '' A)) ∧
    ((∀ A : Set X, f ⁻¹' (f '' A) = A) ↔ Function.Injective f) := by
  refine ⟨fun A x hx => ⟨x, hx, rfl⟩, ?_⟩
  constructor
  · intro h x₁ x₂ hfx
    have hmem : x₁ ∈ f ⁻¹' (f '' ({x₂} : Set X)) := by
      simp only [Set.mem_preimage, Set.mem_image, Set.mem_singleton_iff, exists_eq_left]
      exact hfx.symm
    rw [h {x₂}, Set.mem_singleton_iff] at hmem
    exact hmem
  · intro hinj A
    ext x
    simp only [Set.mem_preimage, Set.mem_image]
    constructor
    · rintro ⟨a, ha, hfa⟩
      rwa [hinj hfa] at ha
    · intro hx
      exact ⟨x, hx, rfl⟩
