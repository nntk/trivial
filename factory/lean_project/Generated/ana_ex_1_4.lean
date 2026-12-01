import Mathlib.Logic.Function.Defs

/-- Analysis 1 Exercise `ana_ex_1_4` (Quotient Set of a Fiber Relation):
    For any function `f : M → N`, the fiber relation `x ~ y ↔ f x = f y` is an
    equivalence relation on `M`, and the induced map `[x] ↦ f x` is a bijection
    between the quotient `M / ~` and the range `{y : N // ∃ x : M, f x = y}`. -/
theorem ana_ex_1_4 {M N : Type} (f : M → N) :
    let rel : M → M → Prop := fun x y => f x = f y
    ∃ hEq : Equivalence rel,
      ∃ g : Quotient (Setoid.mk rel hEq) → {y : N // ∃ x : M, f x = y},
        Function.Bijective g := by
  intro rel
  have hEq : Equivalence rel :=
    ⟨fun _ => rfl, fun h => h.symm, fun h1 h2 => h1.trans h2⟩
  refine ⟨hEq, ?_⟩
  let s : Setoid M := ⟨rel, hEq⟩
  refine ⟨Quotient.lift (fun x => ⟨f x, x, rfl⟩) (fun _ _ h => Subtype.ext h), ?_, ?_⟩
  · intro q₁ q₂ hq
    refine Quotient.inductionOn₂ q₁ q₂ ?_ hq
    intro x y hxy
    exact Quotient.sound (congrArg Subtype.val hxy)
  · rintro ⟨y, x, rfl⟩
    exact ⟨Quotient.mk s x, rfl⟩
