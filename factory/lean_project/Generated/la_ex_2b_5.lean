import Mathlib.Data.Matrix.Mul

theorem la_ex_2b_5 {K : Type*} [Field K] {m n p : Type*} [Fintype n]
    (A : Matrix m n K) (B : Matrix n p K) :
    (A * B).transpose = B.transpose * A.transpose :=
  Matrix.transpose_mul A B
