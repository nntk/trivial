import Mathlib.LinearAlgebra.Matrix.NonsingularInverse
import Mathlib.LinearAlgebra.Matrix.ToLin

/-- Guided Proof `la_gp_b_3`:
    If an `m × n` matrix `A` over a commutative ring `R` possesses an `m × m`
    submatrix (selected by `cols : m → n`) whose determinant is a unit in `R`,
    then `A.mulVecLin : (n → R) →ₗ[R] (m → R)` is surjective. -/
theorem la_gp_b_3
    {m n R : Type*} [Fintype m] [Fintype n] [DecidableEq m] [DecidableEq n] [CommRing R]
    (A : Matrix m n R)
    (cols : m → n)
    (hunit : IsUnit (A.submatrix id cols).det) :
    Function.Surjective A.mulVecLin := by
  intro b
  let B : Matrix m m R := A.submatrix id cols
  let u : m → R := B⁻¹.mulVec b
  let x : n → R := fun j => ∑ i : m, if cols i = j then u i else 0
  refine ⟨x, ?_⟩
  have hmul : A.mulVec x = B.mulVec u := by
    ext r
    simp only [Matrix.mulVec, dotProduct, x, B, Matrix.submatrix_apply, id_eq]
    trans ∑ j : n, ∑ i : m, if cols i = j then A r j * u i else 0
    · refine Finset.sum_congr rfl (fun j _ => ?_)
      rw [Finset.mul_sum]
      refine Finset.sum_congr rfl (fun i _ => ?_)
      split_ifs <;> simp
    · rw [Finset.sum_comm]
      refine Finset.sum_congr rfl (fun i _ => ?_)
      rw [Finset.sum_ite_eq Finset.univ (cols i)]
      simp
  rw [Matrix.mulVecLin_apply, hmul]
  change B.mulVec (B⁻¹.mulVec b) = b
  rw [Matrix.mulVec_mulVec, Matrix.mul_nonsing_inv B hunit, Matrix.one_mulVec]
