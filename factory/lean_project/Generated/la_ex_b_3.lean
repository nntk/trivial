import Mathlib.Logic.Function.Basic

theorem la_ex_b_3 : Function.Surjective (fun p : Int × Int => 2 * p.1 + 3 * p.2) := by
  intro z
  refine ⟨(-z, z), ?_⟩
  dsimp
  omega
