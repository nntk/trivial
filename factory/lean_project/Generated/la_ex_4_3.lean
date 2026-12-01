import Mathlib.LinearAlgebra.Matrix.Charpoly.Basic
import Mathlib.LinearAlgebra.Matrix.NonsingularInverse
import Mathlib.Data.Matrix.Notation
import Mathlib.Data.Real.Basic

open Matrix Polynomial

theorem la_ex_4_3 :
    let A : Matrix (Fin 2) (Fin 2) ℝ := !![2, 1; 1, 2]
    let S : Matrix (Fin 2) (Fin 2) ℝ := !![1, 1; 1, -1]
    A.charpoly = (X - C 3) * (X - C 1) ∧
    (∀ v : Fin 2 → ℝ, A.mulVec v = (3 : ℝ) • v ↔ ∃ c : ℝ, v = c • ![1, 1]) ∧
    (∀ v : Fin 2 → ℝ, A.mulVec v = (1 : ℝ) • v ↔ ∃ c : ℝ, v = c • ![1, -1]) ∧
    IsUnit S.det ∧
    S⁻¹ * A * S = diagonal ![3, 1] := by
  intro A S
  have hSdet : S.det = -2 := by
    rw [det_fin_two]
    simp [S]
    norm_num
  have hSunit : IsUnit S.det := by
    rw [hSdet]
    exact Ne.isUnit (by norm_num)
  refine ⟨?_, ?_, ?_, hSunit, ?_⟩
  · rw [charpoly, det_fin_two]
    simp [A, charmatrix, show (C (2 : ℝ) : ℝ[X]) = 2 from map_ofNat C 2,
      show (C (3 : ℝ) : ℝ[X]) = 3 from map_ofNat C 3]
    ring
  · intro v
    constructor
    · intro hv
      refine ⟨v 0, ?_⟩
      have h0 : 2 * v 0 + v 1 = 3 * v 0 := by
        have := congr_fun hv 0
        simpa [A, Matrix.mulVec, dotProduct, Fin.sum_univ_two] using this
      ext i
      fin_cases i
      · simp
      · simp; linarith
    · rintro ⟨c, rfl⟩
      ext i
      fin_cases i <;> simp [A, Matrix.mulVec, dotProduct, Fin.sum_univ_two] <;> ring
  · intro v
    constructor
    · intro hv
      refine ⟨v 0, ?_⟩
      have h0 : 2 * v 0 + v 1 = v 0 := by
        have := congr_fun hv 0
        simpa [A, Matrix.mulVec, dotProduct, Fin.sum_univ_two] using this
      ext i
      fin_cases i
      · simp
      · simp; linarith
    · rintro ⟨c, rfl⟩
      ext i
      fin_cases i <;> simp [A, Matrix.mulVec, dotProduct, Fin.sum_univ_two] <;> ring
  · have hAS : A * S = S * diagonal ![3, 1] := by
      ext i j
      fin_cases i <;> fin_cases j <;>
        simp [A, S, Matrix.mul_apply, Fin.sum_univ_two, diagonal_apply] <;> norm_num
    calc
      S⁻¹ * A * S = S⁻¹ * (A * S) := by rw [Matrix.mul_assoc]
      _ = S⁻¹ * (S * diagonal ![3, 1]) := by rw [hAS]
      _ = (S⁻¹ * S) * diagonal ![3, 1] := by rw [Matrix.mul_assoc]
      _ = diagonal ![3, 1] := by rw [Matrix.nonsing_inv_mul _ hSunit, Matrix.one_mul]
