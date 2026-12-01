import Mathlib.LinearAlgebra.Matrix.NonsingularInverse
import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Data.Fin.VecNotation

open Matrix

/-- A `2 × 2` matrix `A = !![a, b; c, d]` over a field `K` is invertible
    if and only if `a * d - b * c ≠ 0`. -/
theorem la_ex_2a_5 {K : Type*} [Field K] (a b c d : K) :
    IsUnit (!![a, b; c, d] : Matrix (Fin 2) (Fin 2) K) ↔ a * d - b * c ≠ 0 := by
  rw [Matrix.isUnit_iff_isUnit_det, Matrix.det_fin_two_of, isUnit_iff_ne_zero]
