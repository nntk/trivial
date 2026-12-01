import Mathlib.LinearAlgebra.Matrix.Block

theorem la_ex_3_10 {K : Type*} [Field K] {m n : Type*}
    [Fintype m] [Fintype n] [DecidableEq m] [DecidableEq n]
    (A : Matrix m m K) (B : Matrix m n K) (D : Matrix n n K) :
    (Matrix.fromBlocks A B 0 D).det = A.det * D.det :=
  Matrix.det_fromBlocks_zero₂₁ A B D
