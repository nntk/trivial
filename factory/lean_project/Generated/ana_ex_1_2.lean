import Mathlib.Logic.Function.Defs

/-- Analysis 1 Exercise `ana_ex_1_2` (Composition and Injectivity):
    If `g ∘ f` is injective, then `f` must be injective,
    whereas `g` need not be injective. -/
theorem ana_ex_1_2 :
    (∀ {X Y Z : Type} (f : X → Y) (g : Y → Z),
      Function.Injective (g ∘ f) → Function.Injective f) ∧
    ¬ (∀ (X Y Z : Type) (f : X → Y) (g : Y → Z),
      Function.Injective (g ∘ f) → Function.Injective g) := by
  constructor
  · intro X Y Z f g hgf x₁ x₂ hfx
    apply hgf
    exact congrArg g hfx
  · intro h
    have hg : Function.Injective (fun _ : Bool => ()) :=
      h Unit Bool Unit (fun _ => true) (fun _ => ()) (fun a b _ => Subsingleton.elim a b)
    have htf : true = false := hg rfl
    exact Bool.noConfusion htf
