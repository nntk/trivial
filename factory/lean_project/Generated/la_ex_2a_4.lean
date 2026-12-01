import Mathlib.Data.Matrix.Notation
import Mathlib.Data.Real.Basic

open Matrix

/-- Counterexample: matrix multiplication in `M_2(ℝ)` is not commutative. -/
theorem la_ex_2a_4 :
    ¬ (∀ A B : Matrix (Fin 2) (Fin 2) ℝ, A * B = B * A) := by
  intro h
  let A : Matrix (Fin 2) (Fin 2) ℝ := !![1, 1; 0, 1]
  let B : Matrix (Fin 2) (Fin 2) ℝ := !![1, 0; 1, 1]
  have hAB := congr_fun (congr_fun (h A B) 0) 0
  simp [A, B, Matrix.mul_apply, Fin.sum_univ_two] at hAB
