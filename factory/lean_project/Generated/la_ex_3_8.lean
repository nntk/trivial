import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

theorem la_ex_3_8 {K : Type*} [Field K] {n : Type*} [Fintype n] [DecidableEq n]
    (A : Matrix n n K) (hA : IsUnit A) :
    A⁻¹.det = A.det⁻¹ := by
  have hmul : A * A⁻¹ = 1 := Matrix.mul_nonsing_inv A ((Matrix.isUnit_iff_isUnit_det A).mp hA)
  have h : A.det * A⁻¹.det = 1 := by
    rw [← Matrix.det_mul, hmul, Matrix.det_one]
  exact eq_inv_of_mul_eq_one_right h
