import Mathlib.LinearAlgebra.Matrix.Charpoly.Basic
import Mathlib.Data.Matrix.Notation
import Mathlib.Algebra.Polynomial.Splits

open Matrix Polynomial

theorem la_ex_4_1 :
    ∀ (K : Type) [Field K],
      ¬ (∀ A : Matrix (Fin 2) (Fin 2) K,
          A.charpoly.Splits (RingHom.id K) →
          ∃ (S : (Matrix (Fin 2) (Fin 2) K)ˣ) (d : Fin 2 → K),
            S.inv * A * S.val = diagonal d) := by
  intro K _ h
  let A : Matrix (Fin 2) (Fin 2) K := !![0, 1; 0, 0]
  have hchar : A.charpoly = X ^ 2 := by
    rw [charpoly, det_fin_two]
    simp [A, charmatrix, sq]
  have hsplits : A.charpoly.Splits (RingHom.id K) := by
    rw [hchar, sq]
    exact splits_mul (RingHom.id K) (splits_X _) (splits_X _)
  obtain ⟨S, d, hdiag⟩ := h A hsplits
  have hA2 : A * A = 0 := by
    ext i j
    fin_cases i <;> fin_cases j <;> simp [A, Matrix.mul_apply]
  have hd2 : diagonal d * diagonal d = 0 := by
    calc
      diagonal d * diagonal d
          = (S.inv * A * S.val) * (S.inv * A * S.val) := by rw [hdiag]
      _ = S.inv * A * (S.val * S.inv) * A * S.val := by simp only [Matrix.mul_assoc]
      _ = S.inv * (A * A) * S.val := by rw [S.val_inv]; simp only [Matrix.mul_one, Matrix.mul_assoc]
      _ = 0 := by simp [hA2]
  have hd0 : d = 0 := by
    funext i
    have hEntry : (diagonal d * diagonal d) i i = 0 := by rw [hd2]; rfl
    rw [diagonal_mul_diagonal, diagonal_apply_eq] at hEntry
    exact mul_self_eq_zero.mp hEntry
  have hA0 : A = 0 := by
    have hdiag0 : S.inv * A * S.val = 0 := by
      rw [hdiag, hd0]
      ext i j
      simp [diagonal_apply]
    calc
      A = S.val * (S.inv * A * S.val) * S.inv := by
        rw [← Matrix.mul_assoc, ← Matrix.mul_assoc, S.val_inv, Matrix.one_mul,
          Matrix.mul_assoc, S.val_inv, Matrix.mul_one]
      _ = 0 := by rw [hdiag0]; simp
  have h10 : (1 : K) = 0 := by
    have hEntry := congr_fun (congr_fun hA0 0) 1
    simp [A] at hEntry
  exact one_ne_zero h10
