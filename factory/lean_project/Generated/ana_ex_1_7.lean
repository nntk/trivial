import Mathlib.Logic.Function.Defs

/-- Analysis 1 Exercise `ana_ex_1_7` (Unique Two-Sided Inverse of a Bijection):
    Every bijective function `f : M → N` admits a unique two-sided inverse `g : N → M`
    satisfying `∀ x, g (f x) = x` and `∀ y, f (g y) = y`. -/
theorem ana_ex_1_7 {M N : Type*} (f : M → N) (hf : Function.Bijective f) :
    ∃ g : N → M,
      ((∀ x : M, g (f x) = x) ∧ (∀ y : N, f (g y) = y)) ∧
      ∀ g' : N → M,
        ((∀ x : M, g' (f x) = x) ∧ (∀ y : N, f (g' y) = y)) → g' = g := by
  let g : N → M := fun y => Classical.choose (hf.2 y)
  have hg : ∀ y : N, f (g y) = y := fun y => Classical.choose_spec (hf.2 y)
  refine ⟨g, ⟨fun x => hf.1 (hg (f x)), hg⟩, ?_⟩
  rintro g' ⟨hleft, _⟩
  funext y
  calc
    g' y = g' (f (g y)) := by rw [hg y]
    _ = g y := hleft (g y)
