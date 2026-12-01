import Mathlib.Data.ZMod.Basic
import Mathlib.Algebra.Polynomial.Degree.Definitions
import Mathlib.RingTheory.AdjoinRoot
import Mathlib.RingTheory.Polynomial.Quotient
import Mathlib.SetTheory.Cardinal.Finite

open Polynomial

/-- `K = 𝔽₂[T] / (T^2 + T + 1)` is a field with 4 elements, and `T̄ * (T̄ + 1) = 1` in `K`. -/
theorem la_ex_1_4 :
    let p : (ZMod 2)[X] := X ^ 2 + X + 1
    let I : Ideal (ZMod 2)[X] := Ideal.span {p}
    let K := (ZMod 2)[X] ⧸ I
    Irreducible p ∧
    IsField K ∧
    Nat.card K = 4 ∧
    (Ideal.Quotient.mk I X) * (Ideal.Quotient.mk I (X + 1)) = 1 := by
  intro p I K
  have hdeg : p.natDegree = 2 := by
    dsimp [p]
    compute_degree!
  have hmonic : p.Monic := by
    dsimp [p]
    monicity!
  have hne : p ≠ 0 := hmonic.ne_zero
  have hz2 : ∀ x : ZMod 2, x = 0 ∨ x = 1 := by decide
  have hirr : Irreducible p := by
    refine ⟨?_, ?_⟩
    · intro hu
      have h0 : p.natDegree = 0 := Polynomial.natDegree_eq_zero_of_isUnit hu
      omega
    · intro a b hab
      have ha0 : a ≠ 0 := by
        intro h; rw [h, zero_mul] at hab; exact hne hab
      have hb0 : b ≠ 0 := by
        intro h; rw [h, mul_zero] at hab; exact hne hab
      have hsum : a.natDegree + b.natDegree = 2 := by
        rw [← Polynomial.natDegree_mul ha0 hb0, ← hab, hdeg]
      by_cases ha : a.natDegree = 0
      · left
        rw [Polynomial.eq_C_of_natDegree_eq_zero ha]
        have hc : a.coeff 0 ≠ 0 := by
          intro h
          apply ha0
          rw [Polynomial.eq_C_of_natDegree_eq_zero ha, h, map_zero]
        exact (IsUnit.mk0 (a.coeff 0) hc).map C
      · by_cases hb : b.natDegree = 0
        · right
          rw [Polynomial.eq_C_of_natDegree_eq_zero hb]
          have hc : b.coeff 0 ≠ 0 := by
            intro h
            apply hb0
            rw [Polynomial.eq_C_of_natDegree_eq_zero hb, h, map_zero]
          exact (IsUnit.mk0 (b.coeff 0) hc).map C
        · exfalso
          have ha1 : a.natDegree = 1 := by omega
          have hlc : a.leadingCoeff = 1 := by
            have hne' : a.leadingCoeff ≠ 0 := Polynomial.leadingCoeff_ne_zero.mpr ha0
            rcases hz2 a.leadingCoeff with h0 | h1
            · exact (hne' h0).elim
            · exact h1
          have ha_eq : a = X + C (a.coeff 0) := by
            ext n
            match n with
            | 0 => simp
            | 1 =>
              have h1 : a.coeff 1 = a.leadingCoeff := by
                rw [← ha1]; rfl
              simp [h1, hlc]
            | n + 2 =>
              have hgt : a.natDegree < n + 2 := by omega
              simp [Polynomial.coeff_eq_zero_of_natDegree_lt hgt, Polynomial.coeff_X]
          have hroot : p.eval (a.coeff 0) = 0 := by
            rw [hab, Polynomial.eval_mul, ha_eq]
            have hchar : a.coeff 0 + a.coeff 0 = 0 :=
              (by decide : ∀ x : ZMod 2, x + x = 0) (a.coeff 0)
            simp [hchar]
          rcases hz2 (a.coeff 0) with hc | hc
          · rw [hc] at hroot
            have h0 : p.eval 0 = 1 := by dsimp [p]; simp
            rw [hroot] at h0
            exact zero_ne_one h0
          · rw [hc] at hroot
            have h1 : p.eval 1 = 1 := by dsimp [p]; simp; decide
            rw [hroot] at h1
            exact zero_ne_one h1
  have hmax : I.IsMaximal := PrincipalIdealRing.isMaximal_of_irreducible hirr
  have hfield : IsField K := (Ideal.Quotient.maximal_ideal_iff_isField_quotient I).mp hmax
  have hinv : (Ideal.Quotient.mk I X) * (Ideal.Quotient.mk I (X + 1)) = 1 := by
    rw [← map_mul, ← map_one (Ideal.Quotient.mk I), Ideal.Quotient.eq]
    rw [Ideal.mem_span_singleton]
    refine ⟨1, ?_⟩
    dsimp [p]
    have h2 : (2 : (ZMod 2)[X]) = 0 := by
      have : (2 : ZMod 2) = 0 := by decide
      rw [← map_ofNat C 2, this, map_zero]
    calc
      (X * (X + 1) - 1 : (ZMod 2)[X]) = (X ^ 2 + X + 1) - (2 : (ZMod 2)[X]) := by ring
      _ = (X ^ 2 + X + 1) - 0 := by rw [h2]
      _ = (X ^ 2 + X + 1) * 1 := by ring
  have hcard : Nat.card K = 4 := by
    let pb := AdjoinRoot.powerBasis hne
    change Nat.card (AdjoinRoot p) = 4
    rw [Nat.card_congr pb.basis.equivFun.toEquiv]
    simp [pb, hdeg, Nat.card_eq_fintype_card]
  exact ⟨hirr, hfield, hcard, hinv⟩
