import Mathlib.LinearAlgebra.Matrix.Block

theorem la_ex_3_6 {K : Type*} [Field K] {n : ℕ}
    (A : Matrix (Fin n) (Fin n) K) (h : A.BlockTriangular id) :
    A.det = ∏ i : Fin n, A i i :=
  Matrix.det_of_upperTriangular h
