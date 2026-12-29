import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Data.Real.Basic
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.FinCases

/-- Linear Algebra I Exercise `la_ex_2a_triage`:
    Ordinary row echelon form is NOT unique: `A = ![![1, 1], ![0, 1]]` and
    `B = ![![1, 0], ![0, 1]]` are both upper-triangular with nonzero pivots,
    row-equivalent via an elementary row operation, yet `A ≠ B`. -/
theorem la_ex_2a_triage :
    ∃ (A B E : Matrix (Fin 2) (Fin 2) ℝ),
      A ≠ B ∧
      A 1 0 = 0 ∧ B 1 0 = 0 ∧
      A 0 0 ≠ 0 ∧ A 1 1 ≠ 0 ∧
      B 0 0 ≠ 0 ∧ B 1 1 ≠ 0 ∧
      E * A = B ∧ IsUnit E.det := by
  refine ⟨![![1, 1], ![0, 1]], ![![1, 0], ![0, 1]], ![![1, -1], ![0, 1]], ?_⟩
  refine ⟨?_, by simp, by simp, by norm_num, by norm_num, by norm_num, by norm_num, ?_, ?_⟩
  · intro h
    have h01 : (![![1, 1], ![0, 1]] : Matrix (Fin 2) (Fin 2) ℝ) 0 1 =
        (![![1, 0], ![0, 1]] : Matrix (Fin 2) (Fin 2) ℝ) 0 1 := by rw [h]
    norm_num at h01
  · ext i j
    fin_cases i <;> fin_cases j <;> simp [Matrix.mul_apply, Fin.sum_univ_two]
  · simp [Matrix.det_fin_two]
