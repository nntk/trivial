/-- Counterexample for Analysis 1 Exercise `ana_ex_1_1`:
    It is FALSE that `f(A ∩ B) = f(A) ∩ f(B)` for all functions `f` and sets `A, B`.
    Witness: `f(x) = x * x` on `Int`, `A = {-1}`, `B = {1}`.
    Then `1 ∈ f(A) ∩ f(B)` since `f(-1) = 1 = f(1)`, while `A ∩ B = ∅`. -/
theorem ana_ex_1_1 :
    ¬ (∀ (f : Int → Int) (A B : Int → Prop) (y : Int),
        ((∃ x, A x ∧ f x = y) ∧ (∃ x, B x ∧ f x = y)) →
        (∃ x, (A x ∧ B x) ∧ f x = y)) := by
  intro h
  have h1 := h (fun x => x * x) (fun x => x = -1) (fun x => x = 1) 1
    ⟨⟨-1, rfl, rfl⟩, ⟨1, rfl, rfl⟩⟩
  rcases h1 with ⟨x, ⟨hx1, hx2⟩, _⟩
  rw [hx1] at hx2
  exact absurd hx2 (by decide)
