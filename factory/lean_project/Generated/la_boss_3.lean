import Mathlib.LinearAlgebra.Matrix.Charpoly.Basic
import Mathlib.LinearAlgebra.Matrix.Charpoly.Coeff
import Mathlib.LinearAlgebra.Matrix.NonsingularInverse
import Mathlib.Algebra.Polynomial.Div

open Matrix Polynomial

/-- Proof Boss `la_boss_3` (Matrix-Inverse als Polynom `q(A)`):
    For every invertible `n × n` matrix `A` over a field `K` (`n ≥ 1`),
    there exists a polynomial `q ∈ K[T]` with `deg(q) < n` such that `A⁻¹ = q(A)`. -/
theorem la_boss_3
    {K : Type*} [Field K]
    {n : ℕ} (hn : 1 ≤ n)
    (A : Matrix (Fin n) (Fin n) K)
    (hunit : IsUnit A) :
    ∃ q : K[X], q.natDegree < n ∧ aeval A q = A⁻¹ := by
  let p : K[X] := A.charpoly
  have hpdeg : p.natDegree = n := by
    simp [p]
  have hc0_eq : p.coeff 0 = (-1 : K) ^ n * A.det := by
    rw [coeff_zero_eq_eval_zero]
    change evalRingHom (0 : K) (charmatrix A).det = (-1 : K) ^ n * A.det
    rw [RingHom.map_det]
    have hmap : (evalRingHom (0 : K)).mapMatrix (charmatrix A) = -A := by
      ext i j
      by_cases hij : i = j <;> simp [charmatrix, hij]
    rw [hmap, det_neg, Fintype.card_fin]
  have hdet_ne : A.det ≠ 0 := ((isUnit_iff_isUnit_det A).mp hunit).ne_zero
  have hc0_ne : p.coeff 0 ≠ 0 := by
    rw [hc0_eq]
    exact mul_ne_zero (pow_ne_zero n (by norm_num)) hdet_ne
  let qtilde : K[X] := p.divX
  let q : K[X] := C (-(p.coeff 0)⁻¹) * qtilde
  have hqtilde_deg : qtilde.natDegree < n := by
    have hdeg := natDegree_divX_eq_natDegree_tsub_one (p := p)
    rw [hdeg, hpdeg]
    omega
  have hq_deg : q.natDegree < n := by
    calc
      q.natDegree ≤ (C (-(p.coeff 0)⁻¹)).natDegree + qtilde.natDegree := natDegree_mul_le
      _ = 0 + qtilde.natDegree := by simp [natDegree_C]
      _ = qtilde.natDegree := zero_add _
      _ < n := hqtilde_deg
  have hsplit : X * qtilde + C (p.coeff 0) = p := X_mul_divX_add p
  have hch : aeval A p = 0 := aeval_self_charpoly A
  have hAqtilde : A * aeval A qtilde = -(p.coeff 0) • (1 : Matrix (Fin n) (Fin n) K) := by
    have heval : aeval A (X * qtilde + C (p.coeff 0)) = 0 := by rwa [hsplit]
    rw [_root_.map_add, _root_.map_mul, aeval_X, aeval_C, Algebra.algebraMap_eq_smul_one] at heval
    have hneg := eq_neg_of_add_eq_zero_left heval
    simpa [neg_smul] using hneg
  have hAq : A * aeval A q = 1 := by
    have hevalq : aeval A q = (-(p.coeff 0)⁻¹) • aeval A qtilde := by
      dsimp [q]
      rw [_root_.map_mul, aeval_C, Algebra.algebraMap_eq_smul_one, smul_mul_assoc, Matrix.one_mul]
    rw [hevalq, mul_smul_comm, hAqtilde, smul_smul]
    have hcancel : -(p.coeff 0)⁻¹ * -(p.coeff 0) = 1 := by
      rw [neg_mul_neg, inv_mul_cancel₀ hc0_ne]
    rw [hcancel, one_smul]
  have hinv : aeval A q = A⁻¹ := by
    have hdu : IsUnit A.det := (isUnit_iff_isUnit_det A).mp hunit
    calc
      aeval A q = 1 * aeval A q := (Matrix.one_mul _).symm
      _ = (A⁻¹ * A) * aeval A q := by rw [nonsing_inv_mul A hdu]
      _ = A⁻¹ * (A * aeval A q) := Matrix.mul_assoc _ _ _
      _ = A⁻¹ * 1 := by rw [hAq]
      _ = A⁻¹ := Matrix.mul_one _
  exact ⟨q, hq_deg, hinv⟩
