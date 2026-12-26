import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

/-- Guided Proof `la_gp_3_1`:
    Similarity invariance of the determinant: `det(B * A * B⁻¹) = det(A)`. -/
theorem la_gp_3_1
    {n K : Type*} [Fintype n] [DecidableEq n] [Field K]
    (A B : Matrix n n K)
    (hB : B.det ≠ 0) :
    (B * A * B⁻¹).det = A.det := by
  have hinv : B.det * B⁻¹.det = 1 := by
    rw [← Matrix.det_mul, Matrix.mul_nonsing_inv B (isUnit_iff_ne_zero.mpr hB), Matrix.det_one]
  calc (B * A * B⁻¹).det
      = B.det * A.det * B⁻¹.det := by rw [Matrix.det_mul, Matrix.det_mul]
    _ = (B.det * B⁻¹.det) * A.det := by ring
    _ = 1 * A.det := by rw [hinv]
    _ = A.det := one_mul A.det
