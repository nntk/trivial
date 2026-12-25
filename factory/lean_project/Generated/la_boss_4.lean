import Mathlib.LinearAlgebra.Matrix.NonsingularInverse
import Mathlib.LinearAlgebra.Matrix.ToLin
import Mathlib.LinearAlgebra.FiniteDimensional
import Mathlib.LinearAlgebra.Basis.Basic
import Mathlib.LinearAlgebra.Matrix.Diagonal

open Matrix

/-- Proof Boss `la_boss_4` (Diagonalisierbarkeit von Involutionen):
    Over a field `K` with `char(K) ≠ 2`, every involutory matrix `A ∈ M_n(K)` (`A² = E_n`)
    is diagonalizable over `K` with diagonal entries in `{1, -1}`. -/
theorem la_boss_4
    {K : Type*} [Field K] (h2 : (2 : K) ≠ 0)
    {n : ℕ}
    (A : Matrix (Fin n) (Fin n) K)
    (hinv : A * A = 1) :
    ∃ (S : (Matrix (Fin n) (Fin n) K)ˣ) (d : Fin n → K),
      (∀ i, d i = 1 ∨ d i = -1) ∧ S.inv * A * S.val = diagonal d := by
  let V := Fin n → K
  let f : Module.End K V := A.mulVecLin
  have hf2 : f.comp f = LinearMap.id := by
    apply LinearMap.ext
    intro v
    change A.mulVec (A.mulVec v) = v
    rw [mulVec_mulVec, hinv, one_mulVec]
  -- Eigenspaces E₊ = ker(f - id) and E₋ = ker(f + id)
  let Eplus : Submodule K V := LinearMap.ker (f - LinearMap.id)
  let Eminus : Submodule K V := LinearMap.ker (f + LinearMap.id)
  have hcompl : IsCompl Eplus Eminus := by
    constructor
    · rw [Submodule.disjoint_def]
      intro v hvp hvm
      rw [LinearMap.mem_ker, LinearMap.sub_apply, LinearMap.id_apply, sub_eq_zero] at hvp
      rw [LinearMap.mem_ker, LinearMap.add_apply, LinearMap.id_apply, add_eq_zero_iff_eq_neg] at hvm
      have h2v : (2 : K) • v = 0 := by
        calc
          (2 : K) • v = v + v := two_smul K v
          _ = v + (-v) := by
            have hvv : v = -v := by
              calc
                v = f v := hvp.symm
                _ = -v := hvm
            nth_rw 2 [hvv]
          _ = 0 := add_neg_cancel v
      exact (smul_eq_zero.mp h2v).resolve_left h2
    · rw [codisjoint_iff_le_sup]
      intro v _
      rw [Submodule.mem_sup]
      let vplus : V := (2 : K)⁻¹ • (v + f v)
      let vminus : V := (2 : K)⁻¹ • (v - f v)
      have hff : f (f v) = v := congr_fun (congr_arg DFunLike.coe hf2) v
      refine ⟨vplus, ?_, vminus, ?_, ?_⟩
      · rw [LinearMap.mem_ker, LinearMap.sub_apply, LinearMap.id_apply, sub_eq_zero]
        simp only [vplus, _root_.map_smul, _root_.map_add, hff, add_comm]
      · rw [LinearMap.mem_ker, LinearMap.add_apply, LinearMap.id_apply]
        simp only [vminus, _root_.map_smul, _root_.map_sub, hff, ← smul_add]
        have hz : (f v - v) + (v - f v) = 0 := by abel
        rw [hz, smul_zero]
      · simp only [vplus, vminus, ← smul_add]
        have hsum : (v + f v) + (v - f v) = (2 : K) • v := by
          rw [two_smul]; abel
        rw [hsum, smul_smul, inv_mul_cancel₀ h2, one_smul]
  -- Combine bases of E₊ and E₋ into a basis of V indexed by Fin n
  let bPlus := Module.finBasis K Eplus
  let bMinus := Module.finBasis K Eminus
  let bSum : Basis (Fin (Module.finrank K Eplus) ⊕ Fin (Module.finrank K Eminus)) K V :=
    (bPlus.prod bMinus).map (Submodule.prodEquivOfIsCompl Eplus Eminus hcompl)
  have hcard :
      Module.finrank K Eplus + Module.finrank K Eminus = n := by
    have hdim := Module.finrank_eq_card_basis bSum
    rw [Fintype.card_sum, Fintype.card_fin, Fintype.card_fin, Module.finrank_fin_fun] at hdim
    exact hdim.symm
  let e : Fin (Module.finrank K Eplus) ⊕ Fin (Module.finrank K Eminus) ≃ Fin n :=
    Fintype.equivOfCardEq (by simp [hcard])
  let b : Basis (Fin n) K V := bSum.reindex e
  let d : Fin n → K := fun i =>
    match e.symm i with
    | Sum.inl _ => 1
    | Sum.inr _ => -1
  have hd : ∀ i, d i = 1 ∨ d i = -1 := by
    intro i
    dsimp [d]
    cases e.symm i <;> simp
  have hb_eig : ∀ i : Fin n, f (b i) = d i • b i := by
    intro i
    dsimp [b, d, bSum]
    cases h : e.symm i with
    | inl j =>
      simp only [Basis.reindex_apply, h, Basis.map_apply, Basis.prod_apply, LinearMap.coe_inl,
        Function.comp_apply, one_smul]
      have hmem : (bPlus j : V) ∈ Eplus := (bPlus j).2
      rw [LinearMap.mem_ker, LinearMap.sub_apply, LinearMap.id_apply, sub_eq_zero] at hmem
      simpa [Submodule.prodEquivOfIsCompl] using hmem
    | inr j =>
      simp only [Basis.reindex_apply, h, Basis.map_apply, Basis.prod_apply, LinearMap.coe_inr,
        Function.comp_apply, neg_smul, one_smul]
      have hmem : (bMinus j : V) ∈ Eminus := (bMinus j).2
      rw [LinearMap.mem_ker, LinearMap.add_apply, LinearMap.id_apply, add_eq_zero_iff_eq_neg] at hmem
      simpa [Submodule.prodEquivOfIsCompl] using hmem
  let std : Basis (Fin n) K V := Pi.basisFun K (Fin n)
  let Sval : Matrix (Fin n) (Fin n) K := LinearMap.toMatrix b std LinearMap.id
  let Sinv : Matrix (Fin n) (Fin n) K := LinearMap.toMatrix std b LinearMap.id
  let S : (Matrix (Fin n) (Fin n) K)ˣ :=
    { val := Sval
      inv := Sinv
      val_inv := by
        dsimp [Sval, Sinv]
        rw [← LinearMap.toMatrix_comp std b std LinearMap.id LinearMap.id, LinearMap.id_comp,
          LinearMap.toMatrix_id]
      inv_val := by
        dsimp [Sval, Sinv]
        rw [← LinearMap.toMatrix_comp b std b LinearMap.id LinearMap.id, LinearMap.id_comp,
          LinearMap.toMatrix_id] }
  refine ⟨S, d, hd, ?_⟩
  have hdiag : LinearMap.toMatrix b b f = diagonal d := by
    ext i j
    rw [LinearMap.toMatrix_apply, hb_eig j, _root_.map_smul, Basis.repr_self,
      Finsupp.smul_single, smul_eq_mul, mul_one, Finsupp.single_apply, diagonal_apply]
    by_cases hij : j = i
    · subst hij; simp
    · simp [hij, Ne.symm hij]
  have hfA : LinearMap.toMatrix std std f = A := by
    ext i j
    rw [LinearMap.toMatrix_apply, Pi.basisFun_repr, Pi.basisFun_apply]
    change (A.mulVec (Pi.single j (1 : K))) i = A i j
    simp [mulVec, dotProduct, Pi.single_apply]
  have hchange : LinearMap.toMatrix b b f = S.inv * A * S.val := by
    calc
      LinearMap.toMatrix b b f
          = LinearMap.toMatrix b b (LinearMap.id.comp (f.comp LinearMap.id)) := by
            simp only [LinearMap.id_comp, LinearMap.comp_id]
      _ = LinearMap.toMatrix std b LinearMap.id * LinearMap.toMatrix b std (f.comp LinearMap.id) := by
            rw [← LinearMap.toMatrix_comp b std b LinearMap.id (f.comp LinearMap.id)]
      _ = LinearMap.toMatrix std b LinearMap.id *
            (LinearMap.toMatrix std std f * LinearMap.toMatrix b std LinearMap.id) := by
            rw [← LinearMap.toMatrix_comp b std std f LinearMap.id]
      _ = S.inv * A * S.val := by
            rw [hfA, Matrix.mul_assoc]
  rw [← hchange, hdiag]
