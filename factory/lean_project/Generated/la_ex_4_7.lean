import Mathlib.LinearAlgebra.Matrix.Charpoly.Basic

open Matrix Polynomial

theorem la_ex_4_7 {K : Type*} [Field K] {n : ℕ}
    (A : Matrix (Fin n) (Fin n) K) (S : (Matrix (Fin n) (Fin n) K)ˣ) :
    (S.val * A * S.inv).charpoly = A.charpoly := by
  let f : Matrix (Fin n) (Fin n) K →+* Matrix (Fin n) (Fin n) K[X] :=
    RingHom.mapMatrix (Polynomial.C : K →+* K[X])
  have hmul : f S.val * f S.inv = 1 := by
    rw [← _root_.map_mul, S.val_inv, _root_.map_one]
  have hsc : f S.val * scalar (Fin n) (X : K[X]) * f S.inv = scalar (Fin n) (X : K[X]) := by
    have hX : scalar (Fin n) (X : K[X]) = (X : K[X]) • (1 : Matrix (Fin n) (Fin n) K[X]) := by
      ext i j
      by_cases hij : i = j <;> simp [Matrix.scalar_apply, Matrix.one_apply, hij]
    rw [hX, Matrix.mul_smul, Matrix.mul_one, Matrix.smul_mul, hmul]
  have hchar : (S.val * A * S.inv).charmatrix = f S.val * A.charmatrix * f S.inv := by
    change scalar (Fin n) X - f (S.val * A * S.inv) =
      f S.val * (scalar (Fin n) X - f A) * f S.inv
    rw [Matrix.mul_sub, Matrix.sub_mul, hsc, _root_.map_mul, _root_.map_mul]
  change (S.val * A * S.inv).charmatrix.det = A.charmatrix.det
  rw [hchar, Matrix.det_mul, Matrix.det_mul, mul_right_comm, ← Matrix.det_mul, hmul,
    Matrix.det_one, one_mul]
