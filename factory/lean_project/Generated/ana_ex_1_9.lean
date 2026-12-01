import Mathlib.Data.Set.Image

/-- Analysis 1 Exercise `ana_ex_1_9` (Image-Preimage Adjunction and Injectivity):
    For any function `f : X → Y`, every subset `A ⊆ X` satisfies `A ⊆ f ⁻¹' (f '' A)`,
    and equality `f ⁻¹' (f '' A) = A` holds for all `A ⊆ X` if and only if `f` is injective. -/
theorem ana_ex_1_9 {X Y : Type*} (f : X → Y) :
    (∀ A : Set X, A ⊆ f ⁻¹' (f '' A)) ∧
    ((∀ A : Set X, f ⁻¹' (f '' A) = A) ↔ Function.Injective f) := by
  have hsub : ∀ A : Set X, A ⊆ f ⁻¹' (f '' A) := fun _ x hx => ⟨x, hx, rfl⟩
  refine ⟨hsub, ?_, ?_⟩
  · intro heq x₁ x₂ hfx
    have hx₂ : x₂ ∈ f ⁻¹' (f '' ({x₁} : Set X)) := ⟨x₁, rfl, hfx⟩
    rw [heq {x₁}] at hx₂
    exact hx₂.symm
  · intro hinj A
    apply Set.Subset.antisymm _ (hsub A)
    rintro x ⟨a, ha, hfa⟩
    rwa [← hinj hfa]
