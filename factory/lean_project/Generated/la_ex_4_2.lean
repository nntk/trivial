import Mathlib.LinearAlgebra.Matrix.Charpoly.Coeff
import Mathlib.LinearAlgebra.Matrix.Charpoly.LinearMap
import Mathlib.LinearAlgebra.Matrix.ToLinearEquiv
import Mathlib.FieldTheory.IsAlgClosed.AlgebraicClosure

open Matrix Polynomial

theorem la_ex_4_2 {K : Type*} [Field K] {n : ℕ} (A : Matrix (Fin n) (Fin n) K)
    (h : ∃ m : ℕ, 1 ≤ m ∧ A ^ m = 0) :
    A.charpoly = X ^ n ∧ A ^ n = 0 ∧ (∀ lam : K, A.charpoly.IsRoot lam → lam = 0) := by
  obtain ⟨m, hm1, hAm⟩ := h
  let L := AlgebraicClosure K
  let f : K →+* L := algebraMap K L
  let B : Matrix (Fin n) (Fin n) L := f.mapMatrix A
  have hBm : B ^ m = 0 := by
    change (f.mapMatrix A) ^ m = 0
    rw [← map_pow, hAm, map_zero]
  have hBchar : B.charpoly = A.charpoly.map f := by
    rw [Matrix.charpoly, Matrix.charpoly, ← Polynomial.coe_mapRingHom, RingHom.map_det]
    congr 1
    ext i j
    by_cases hij : i = j <;> simp [B, Matrix.charmatrix, Matrix.diagonal_apply, hij]
  have hBmonic : B.charpoly.Monic := B.charpoly_monic
  have hBnatDeg : B.charpoly.natDegree = n := by
    simp
  have hBsplits : B.charpoly.Splits (RingHom.id L) :=
    IsAlgClosed.splits_codomain B.charpoly
  have hroots_zero : ∀ r ∈ B.charpoly.roots, r = 0 := by
    intro r hr
    have hroot : B.charpoly.IsRoot r := (mem_roots hBmonic.ne_zero).mp hr
    have hdet : (r • (1 : Matrix (Fin n) (Fin n) L) - B).det = 0 := by
      have heval : B.charpoly.eval r = (r • (1 : Matrix (Fin n) (Fin n) L) - B).det := by
        rw [Matrix.charpoly, ← Polynomial.coe_evalRingHom, RingHom.map_det]
        congr 1
        ext i j
        by_cases hij : i = j <;>
          simp [Matrix.charmatrix, Matrix.diagonal_apply, Matrix.one_apply, hij]
      rw [← heval]
      exact hroot
    obtain ⟨v, hv0, hv⟩ := Matrix.exists_mulVec_eq_zero_iff.mpr hdet
    have hBv : B.mulVec v = r • v := by
      have hsub : (r • (1 : Matrix (Fin n) (Fin n) L) - B).mulVec v = 0 := hv
      rw [Matrix.sub_mulVec, Matrix.smul_mulVec_assoc, Matrix.one_mulVec, sub_eq_zero] at hsub
      exact hsub.symm
    have hBpow : ∀ k : ℕ, (B ^ k).mulVec v = r ^ k • v := by
      intro k
      induction k with
      | zero => simp
      | succ k ih =>
        rw [pow_succ', ← Matrix.mulVec_mulVec, ih, Matrix.mulVec_smul, hBv, smul_smul, pow_succ]
    have hrmv : r ^ m • v = 0 := by
      rw [← hBpow m, hBm, Matrix.zero_mulVec]
    have hrm : r ^ m = 0 := by
      rcases smul_eq_zero.mp hrmv with h1 | h2
      · exact h1
      · exact absurd h2 hv0
    exact (pow_eq_zero_iff (by omega : m ≠ 0)).mp hrm
  have hBchar_eq : B.charpoly = X ^ n := by
    have hprod := eq_prod_roots_of_monic_of_splits_id hBmonic hBsplits
    have hcard : B.charpoly.roots.card = n := by
      have h1 := natDegree_eq_card_roots' hBsplits
      rw [Polynomial.map_id] at h1
      exact h1.symm.trans hBnatDeg
    have hmap : (B.charpoly.roots.map (fun a : L => X - C a)).prod =
        (X : L[X]) ^ B.charpoly.roots.card := by
      have hgen : ∀ s : Multiset L, (∀ r ∈ s, r = 0) →
          (s.map (fun a : L => (X : L[X]) - C a)).prod = X ^ s.card := by
        intro s
        induction s using Multiset.induction_on with
        | empty => intro _; simp
        | cons a s ih =>
          intro hs
          have ha : a = 0 := hs a (Multiset.mem_cons_self a s)
          have hs' : ∀ r ∈ s, r = 0 := fun r hr => hs r (Multiset.mem_cons_of_mem hr)
          simp [ha, ih hs', pow_succ']
      exact hgen B.charpoly.roots hroots_zero
    rw [hprod, hmap, hcard]
  have hchar : A.charpoly = X ^ n := by
    apply Polynomial.map_injective f f.injective
    rw [← hBchar, hBchar_eq]
    simp
  refine ⟨hchar, ?_, ?_⟩
  · have hch := Matrix.aeval_self_charpoly A
    rw [hchar, map_pow, aeval_X] at hch
    exact hch
  · intro lam hlam
    rw [hchar, IsRoot.def, eval_pow, eval_X] at hlam
    cases n with
    | zero => simp at hlam
    | succ k => exact pow_eq_zero hlam
