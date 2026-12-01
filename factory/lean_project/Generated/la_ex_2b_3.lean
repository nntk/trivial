import Mathlib.Data.Matrix.Rank

theorem la_ex_2b_3 {K : Type*} [Field K] {m n p : Type*}
    [Fintype m] [Fintype n] [Fintype p]
    (A : Matrix m n K) (B : Matrix n p K) :
    (A * B).rank ≤ min A.rank B.rank :=
  le_min (Matrix.rank_mul_le_left A B) (Matrix.rank_mul_le_right A B)
