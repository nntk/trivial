import Mathlib.Logic.Function.Defs

/-- Analysis 1 Exercise `ana_ex_1_8` (Composition of Bijections and Its Inverse):
    If `f : X → Y` and `g : Y → Z` are bijective with two-sided inverses
    `f_inv : Y → X` and `g_inv : Z → Y`, then `g ∘ f` is bijective and
    `f_inv ∘ g_inv` is its two-sided inverse. -/
theorem ana_ex_1_8 {X Y Z : Type*} (f : X → Y) (g : Y → Z)
    (f_inv : Y → X) (g_inv : Z → Y)
    (hf : Function.Bijective f) (hg : Function.Bijective g)
    (hf_left : ∀ x : X, f_inv (f x) = x) (hf_right : ∀ y : Y, f (f_inv y) = y)
    (hg_left : ∀ y : Y, g_inv (g y) = y) (hg_right : ∀ z : Z, g (g_inv z) = z) :
    Function.Bijective (g ∘ f) ∧
      (∀ x : X, (f_inv ∘ g_inv) ((g ∘ f) x) = x) ∧
      (∀ z : Z, (g ∘ f) ((f_inv ∘ g_inv) z) = z) := by
  refine ⟨⟨fun _ _ h => hf.1 (hg.1 h), fun z => ?_⟩, ?_, ?_⟩
  · obtain ⟨y, hy⟩ := hg.2 z
    obtain ⟨x, hx⟩ := hf.2 y
    exact ⟨x, by simp [Function.comp, hx, hy]⟩
  · intro x
    calc
      (f_inv ∘ g_inv) ((g ∘ f) x) = f_inv (g_inv (g (f x))) := rfl
      _ = f_inv (f x) := by rw [hg_left (f x)]
      _ = x := hf_left x
  · intro z
    calc
      (g ∘ f) ((f_inv ∘ g_inv) z) = g (f (f_inv (g_inv z))) := rfl
      _ = g (g_inv z) := by rw [hf_right (g_inv z)]
      _ = z := hg_right z
