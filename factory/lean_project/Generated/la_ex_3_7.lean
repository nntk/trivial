import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

theorem la_ex_3_7 {K : Type*} [Field K] {n : Type*} [Fintype n] [DecidableEq n]
    (A B : Matrix n n K) (hB : IsUnit B) :
    (B * A * B⁻¹).det = A.det := by
  have hdet : B.det ≠ 0 := isUnit_iff_ne_zero.mp ((Matrix.isUnit_iff_isUnit_det B).mp hB)
  rw [Matrix.det_mul, Matrix.det_mul, Matrix.det_nonsing_inv, Ring.inverse_eq_inv',
    mul_assoc, mul_comm A.det, ← mul_assoc, mul_inv_cancel₀ hdet, one_mul]
