import Mathlib.Data.Set.Image

/-- Guided Proof `ana_gp_1_1`:
    If `g ∘ f` is injective, then `f` is injective. -/
theorem ana_gp_1_1
    {X Y Z : Type*}
    (f : X → Y) (g : Y → Z)
    (hinj : Function.Injective (g ∘ f)) :
    Function.Injective f := by
  intro x₁ x₂ hfx
  apply hinj
  simp only [Function.comp_apply, hfx]
