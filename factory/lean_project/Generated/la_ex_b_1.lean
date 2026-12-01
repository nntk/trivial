import Mathlib.Logic.Function.Basic

theorem la_ex_b_1 : ¬ Function.Surjective (fun p : Int × Int => 6 * p.1 + 10 * p.2) := by
  intro h
  obtain ⟨⟨x, y⟩, hxy⟩ := h 1
  dsimp at hxy
  omega
