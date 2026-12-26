import Mathlib.LinearAlgebra.Matrix.Determinant.Basic

/-- Guided Proof `la_gp_3_2`:
    An odd-dimensional skew-symmetric matrix over a field with `char(K) ≠ 2`
    has determinant `0`. -/
theorem la_gp_3_2
    {n K : Type*} [Fintype n] [DecidableEq n] [Field K]
    (A : Matrix n n K)
    (hodd : Odd (Fintype.card n))
    (hskew : A.transpose = -A)
    (hchar : (2 : K) ≠ 0) :
    A.det = 0 := by
  have hdet : A.det = -A.det := by
    calc A.det = A.transpose.det := (Matrix.det_transpose A).symm
      _ = (-A).det := by rw [hskew]
      _ = (-1 : K) ^ Fintype.card n * A.det := Matrix.det_neg A
      _ = (-1 : K) * A.det := by rw [Odd.neg_one_pow hodd]
      _ = -A.det := neg_one_mul A.det
  have htwo : (2 : K) * A.det = 0 := by
    calc (2 : K) * A.det = A.det + A.det := two_mul A.det
      _ = A.det + (-A.det) := by conv_rhs => rw [← hdet]
      _ = 0 := add_neg_cancel A.det
  exact (mul_eq_zero.mp htwo).resolve_left hchar
