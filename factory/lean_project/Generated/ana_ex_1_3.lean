import Mathlib.Order.Defs.PartialOrder

/-- Counterexample for Analysis 1 Exercise `ana_ex_1_3` (Maximal Element vs. Maximum):
    It is FALSE that in every partially ordered set `(M, ≤)`, every maximal element
    is automatically the maximum of `M`.
    Witness: a two-element antichain (isomorphic to `{{1}, {2}}` under inclusion `⊆`),
    modeled on `Bool` with the discrete partial order `a ≤ b ↔ a = b`.
    `true` is maximal, yet `false` is not `≤ true`, so `true` is not the maximum. -/
theorem ana_ex_1_3 :
    ¬ (∀ (M : Type) [PartialOrder M] (m : M),
        (∀ x : M, m ≤ x → x = m) → (∀ x : M, x ≤ m)) := by
  intro h
  let po : PartialOrder Bool :=
    { le := Eq
      lt := fun _ _ => False
      le_refl := fun _ => rfl
      le_trans := fun _ _ _ h1 h2 => h1.trans h2
      lt_iff_le_not_le := fun _ _ => ⟨False.elim, fun ⟨h1, h2⟩ => h2 h1.symm⟩
      le_antisymm := fun _ _ h1 _ => h1 }
  have hmax : ∀ x : Bool, po.le true x → x = true := fun _ hx => hx.symm
  have hft : po.le false true := @h Bool po true hmax false
  exact Bool.noConfusion hft
