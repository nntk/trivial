import Mathlib.LinearAlgebra.Matrix.Charpoly.Coeff
import Mathlib.Analysis.Complex.Polynomial.Basic

open Matrix Polynomial

theorem la_ex_4_4 {n : ℕ} (A : Matrix (Fin n) (Fin n) ℂ) :
    ∃ lam : Fin n → ℂ,
      A.charpoly = ∏ i : Fin n, (X - C (lam i)) ∧
      A.trace = ∑ i : Fin n, lam i ∧
      A.det = ∏ i : Fin n, lam i := by
  have hmonic : A.charpoly.Monic := A.charpoly_monic
  have hsplits : A.charpoly.Splits (RingHom.id ℂ) :=
    IsAlgClosed.splits_codomain A.charpoly
  have hnatDeg : A.charpoly.natDegree = n := by
    simp
  have hcard : A.charpoly.roots.card = n := by
    have h1 := natDegree_eq_card_roots' hsplits
    rw [Polynomial.map_id] at h1
    exact h1.symm.trans hnatDeg
  obtain ⟨l, hl⟩ := Quotient.exists_rep A.charpoly.roots
  have hlen : l.length = n := by
    simpa [← hl] using hcard
  let lam : Fin n → ℂ := fun i => l.get (i.cast hlen.symm)
  have hlist : List.ofFn (fun i : Fin n => (X : ℂ[X]) - C (lam i)) =
      l.map (fun a : ℂ => (X : ℂ[X]) - C a) := by
    apply List.ext_get
    · simp [hlen]
    · intro i h1 h2
      simp [lam]
  have hprod : A.charpoly = ∏ i : Fin n, (X - C (lam i)) := by
    have h1 := eq_prod_roots_of_monic_of_splits_id hmonic hsplits
    rw [h1, ← hl]
    change (l.map (fun a : ℂ => X - C a)).prod = ∏ i : Fin n, (X - C (lam i))
    rw [← hlist, List.prod_ofFn]
  have htrace : A.trace = ∑ i : Fin n, lam i := by
    cases n with
    | zero => simp [Matrix.trace]
    | succ k =>
      haveI : Nonempty (Fin (k + 1)) := inferInstance
      rw [Matrix.trace_eq_neg_charpoly_coeff, hprod]
      have hcard_pos : 0 < (Finset.univ : Finset (Fin (k + 1))).card := by simp
      have hcoeff := Polynomial.prod_X_sub_C_coeff_card_pred
        (Finset.univ : Finset (Fin (k + 1))) lam hcard_pos
      simpa using congr_arg Neg.neg hcoeff
  have hdet : A.det = ∏ i : Fin n, lam i := by
    rw [Matrix.det_eq_sign_charpoly_coeff, Fintype.card_fin, coeff_zero_eq_eval_zero, hprod,
      eval_prod]
    simp only [eval_sub, eval_X, eval_C, zero_sub]
    have hprod_neg : (∏ i : Fin n, -lam i) = (-1 : ℂ) ^ n * ∏ i : Fin n, lam i := by
      have h1 : ∀ i : Fin n, -lam i = (-1 : ℂ) * lam i := fun i => by ring
      simp_rw [h1]
      rw [Finset.prod_mul_distrib, Finset.prod_const, Finset.card_univ, Fintype.card_fin]
    rw [hprod_neg, ← mul_assoc, ← mul_pow]
    simp
  exact ⟨lam, hprod, htrace, hdet⟩
