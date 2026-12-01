import Mathlib.Logic.Function.Defs

/-- Analysis 1 Exercise `ana_ex_1_6` (Composition and Surjectivity):
    If `g ∘ f` is surjective, then `g` must be surjective,
    whereas `f` need not be surjective. -/
theorem ana_ex_1_6 :
    (∀ {X Y Z : Type} (f : X → Y) (g : Y → Z),
      Function.Surjective (g ∘ f) → Function.Surjective g) ∧
    ¬ (∀ (X Y Z : Type) (f : X → Y) (g : Y → Z),
      Function.Surjective (g ∘ f) → Function.Surjective f) := by
  constructor
  · intro X Y Z f g hgf z
    obtain ⟨x, hx⟩ := hgf z
    exact ⟨f x, hx⟩
  · intro h
    have hf : Function.Surjective (fun _ : Unit => true) :=
      h Unit Bool Unit (fun _ => true) (fun _ => ()) (fun z => ⟨(), Subsingleton.elim () z⟩)
    obtain ⟨_, hfalse⟩ := hf false
    exact Bool.noConfusion hfalse
