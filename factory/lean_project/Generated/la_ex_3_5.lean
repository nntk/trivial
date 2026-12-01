import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Data.Real.Basic
import Mathlib.Tactic.NormNum

theorem la_ex_3_5 :
    ¬ (∀ A B : Matrix (Fin 2) (Fin 2) ℝ, (A + B).det = A.det + B.det) := by
  intro h
  have h1 := h 1 1
  have h2 : ((1 : Matrix (Fin 2) (Fin 2) ℝ) + 1).det = 4 := by
    rw [← two_smul ℝ (1 : Matrix (Fin 2) (Fin 2) ℝ), Matrix.det_smul, Matrix.det_one,
      Fintype.card_fin]
    norm_num
  rw [h2, Matrix.det_one] at h1
  norm_num at h1
