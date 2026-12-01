import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Data.Real.Basic
import Mathlib.Tactic.NormNum

theorem la_ex_3_1 (A : Matrix (Fin 4) (Fin 4) ℝ) (h : A.det = 3) :
    ((-2 : ℝ) • A.transpose).det = 48 := by
  rw [Matrix.det_smul, Matrix.det_transpose, Fintype.card_fin, h]
  norm_num
