import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Data.Real.Basic
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Linarith

/-- Linear Algebra I Exercise `la_ex_3_triage`:
    Every skew-symmetric `5 × 5` real matrix (`Aᵀ = -A`) has determinant `0`. -/
theorem la_ex_3_triage (A : Matrix (Fin 5) (Fin 5) ℝ) (hskew : A.transpose = -A) :
    A.det = 0 := by
  have h : A.det = -A.det := by
    calc A.det = A.transpose.det := (Matrix.det_transpose A).symm
      _ = (-A).det := by rw [hskew]
      _ = (-1 : ℝ) ^ Fintype.card (Fin 5) * A.det := by
            rw [show -A = (-1 : ℝ) • A by simp, Matrix.det_smul]
      _ = -A.det := by rw [Fintype.card_fin]; norm_num
  linarith
