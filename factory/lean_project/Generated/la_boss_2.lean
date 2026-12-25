import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

open Matrix

/-- Proof Boss `la_boss_2` (Schiefsymmetrische Singularität):
    Over a field `K` with `char(K) ≠ 2`, every skew-symmetric `n × n` matrix (`Aᵀ = -A`)
    of odd size `n` satisfies `det(A) = 0` and is therefore not invertible. -/
theorem la_boss_2
    {K : Type*} [Field K] (h2 : (2 : K) ≠ 0)
    {n : ℕ} (hn : Odd n)
    (A : Matrix (Fin n) (Fin n) K)
    (hskew : A.transpose = -A) :
    ¬ IsUnit A := by
  have hdet : A.det = -A.det := by
    calc
      A.det = A.transpose.det := (det_transpose A).symm
      _ = (-A).det := by rw [hskew]
      _ = (-1 : K) ^ n * A.det := by rw [det_neg, Fintype.card_fin]
      _ = (-1 : K) * A.det := by rw [hn.neg_one_pow]
      _ = -A.det := by ring
  have h2det : (2 : K) * A.det = 0 := by
    have : A.det + A.det = 0 := by
      calc
        A.det + A.det = -A.det + A.det := by nth_rw 1 [hdet]
        _ = 0 := neg_add_cancel A.det
    rwa [← two_mul] at this
  have hdet0 : A.det = 0 := (mul_eq_zero.mp h2det).resolve_left h2
  intro hunit
  have hdetUnit : IsUnit A.det := (isUnit_iff_isUnit_det A).mp hunit
  rw [hdet0] at hdetUnit
  exact not_isUnit_zero hdetUnit
