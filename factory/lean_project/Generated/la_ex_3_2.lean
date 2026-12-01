import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

theorem la_ex_3_2 {n : Type*} [Fintype n] [DecidableEq n] (A : Matrix n n ℤ) :
    IsUnit A ↔ A.det ∈ ({-1, 1} : Set ℤ) := by
  rw [Matrix.isUnit_iff_isUnit_det, Int.isUnit_iff, Set.mem_insert_iff, Set.mem_singleton_iff,
    or_comm]
