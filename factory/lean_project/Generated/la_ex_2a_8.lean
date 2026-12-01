import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

open Matrix

/-- In `GL_n(K)` (invertible `n × n` matrices over a field `K`),
    `(A * B)⁻¹ = B⁻¹ * A⁻¹` and `(Aᵀ)⁻¹ = (A⁻¹)ᵀ` (and both `A * B` and `Aᵀ` are invertible). -/
theorem la_ex_2a_8 {K : Type*} [Field K] {n : ℕ}
    (A B : Matrix (Fin n) (Fin n) K) (hA : IsUnit A) (hB : IsUnit B) :
    IsUnit (A * B) ∧
    (A * B)⁻¹ = B⁻¹ * A⁻¹ ∧
    IsUnit Aᵀ ∧
    (Aᵀ)⁻¹ = (A⁻¹)ᵀ := by
  have hAdet : IsUnit A.det := (Matrix.isUnit_iff_isUnit_det A).mp hA
  refine ⟨hA.mul hB, ?_, ?_, ?_⟩
  · exact Matrix.mul_inv_rev A B
  · rw [Matrix.isUnit_iff_isUnit_det, Matrix.det_transpose]
    exact hAdet
  · exact (Matrix.transpose_nonsing_inv A).symm
