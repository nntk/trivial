import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.LinearAlgebra.Matrix.Adjugate
import Mathlib.RingTheory.Ideal.Span
import Mathlib.Data.Finset.Sort

/-- Linear Algebra I Exercise `la_ex_b_mc2`:
    Minor criterion (Appendix B) for arbitrary `m × n` matrices over any commutative ring `R`:
    `f_A : R^n → R^m` (`A.mulVec`) is surjective if and only if the `m × m`-minors
    `det (A.submatrix id σ)` (for strictly increasing column selections `σ : Fin m ↪o Fin n`)
    generate the unit ideal `⊤`. -/
theorem la_ex_b_mc2 {R : Type*} [CommRing R] {m n : ℕ}
    (A : Matrix (Fin m) (Fin n) R) :
    Function.Surjective A.mulVec ↔
      Ideal.span (Set.range (fun σ : Fin m ↪o Fin n => (A.submatrix id σ).det)) = ⊤ := by
  let I : Ideal R := Ideal.span (Set.range (fun σ : Fin m ↪o Fin n => (A.submatrix id σ).det))
  constructor
  · intro hsurj
    classical
    choose b hb using fun j : Fin m => hsurj (Pi.single j 1)
    let B : Matrix (Fin n) (Fin m) R := Matrix.of (fun i j => b j i)
    have hAB : A * B = 1 := by
      ext i j
      change (A.mulVec (b j)) i = (1 : Matrix (Fin m) (Fin m) R) i j
      rw [hb j]
      simp [Matrix.one_apply, Pi.single_apply, eq_comm]
    have htrans : (A * B).transpose = fun j => ∑ k : Fin n, B k j • (fun i => A i k) := by
      ext j i
      simp [Matrix.mul_apply, Finset.sum_apply, Pi.smul_apply, smul_eq_mul, mul_comm]
    have hdet : (A * B).det =
        ∑ f : Fin m → Fin n, (∏ j : Fin m, B (f j) j) * (A.submatrix id f).det := by
      rw [← Matrix.det_transpose, htrans]
      change Matrix.detRowAlternating.toMultilinearMap
        (fun j => ∑ k : Fin n, B k j • (fun i => A i k)) = _
      rw [Matrix.detRowAlternating.toMultilinearMap.map_sum]
      refine Finset.sum_congr rfl fun f _ => ?_
      rw [Matrix.detRowAlternating.toMultilinearMap.map_smul_univ]
      simp only [smul_eq_mul]
      congr 1
      rw [← Matrix.det_transpose]
      rfl
    have hminor_mem : ∀ f : Fin m → Fin n, (A.submatrix id f).det ∈ I := by
      intro f
      by_cases hfinj : Function.Injective f
      · let S : Finset (Fin n) := Finset.univ.image f
        have hcard : S.card = m := by
          rw [Finset.card_image_of_injective _ hfinj, Finset.card_univ, Fintype.card_fin]
        let σ : Fin m ↪o Fin n := S.orderEmbOfFin hcard
        have hσ_mem : ∀ k : Fin m, σ k ∈ S := fun k => Finset.orderEmbOfFin_mem S hcard k
        have he1_bij : Function.Bijective
            (fun j : Fin m => (⟨f j, Finset.mem_image_of_mem f (Finset.mem_univ j)⟩ : S)) := by
          constructor
          · intro j₁ j₂ h
            exact hfinj (congrArg Subtype.val h)
          · rintro ⟨x, hx⟩
            rcases Finset.mem_image.mp hx with ⟨j, _, rfl⟩
            exact ⟨j, rfl⟩
        have he2_bij : Function.Bijective
            (fun k : Fin m => (⟨σ k, hσ_mem k⟩ : S)) := by
          constructor
          · intro k₁ k₂ h
            exact σ.injective (congrArg Subtype.val h)
          · rintro ⟨x, hx⟩
            have hrange : (S : Set (Fin n)) = Set.range σ :=
              (Finset.range_orderEmbOfFin S hcard).symm
            have hx' : x ∈ Set.range σ := by
              rw [← hrange]
              exact hx
            rcases hx' with ⟨k, rfl⟩
            exact ⟨k, rfl⟩
        let τ : Equiv.Perm (Fin m) :=
          (Equiv.ofBijective _ he1_bij).trans (Equiv.ofBijective _ he2_bij).symm
        have hτ : ∀ j : Fin m, σ (τ j) = f j := by
          intro j
          have h := (Equiv.ofBijective _ he2_bij).apply_symm_apply
            ⟨f j, Finset.mem_image_of_mem f (Finset.mem_univ j)⟩
          exact congrArg Subtype.val h
        have hsub : A.submatrix id f = (A.submatrix id σ).submatrix id τ := by
          ext i j
          simp [hτ j]
        rw [hsub, Matrix.det_permute']
        exact Ideal.mul_mem_left I ((Equiv.Perm.sign τ : ℤ) : R) (Ideal.subset_span ⟨σ, rfl⟩)
      · simp only [Function.Injective, not_forall] at hfinj
        rcases hfinj with ⟨j₁, j₂, hfeq, hjne⟩
        have hzero : (A.submatrix id f).det = 0 := by
          rw [← Matrix.det_transpose]
          refine Matrix.det_zero_of_row_eq hjne ?_
          ext i
          simp [hfeq]
        rw [hzero]
        exact Submodule.zero_mem I
    rw [Ideal.eq_top_iff_one]
    have h1 : (1 : R) = (A * B).det := by rw [hAB, Matrix.det_one]
    rw [h1, hdet]
    exact Submodule.sum_mem I fun f _ => Ideal.mul_mem_left I _ (hminor_mem f)
  · intro htop
    classical
    rw [Ideal.eq_top_iff_one] at htop
    have hgen : ∀ r ∈ I, ∃ B : Matrix (Fin n) (Fin m) R,
        A * B = r • (1 : Matrix (Fin m) (Fin m) R) := by
      intro r hr
      refine Submodule.span_induction ?_ ?_ ?_ ?_ hr
      · rintro _ ⟨σ, rfl⟩
        let Aσ : Matrix (Fin m) (Fin m) R := A.submatrix id σ
        refine ⟨Matrix.of (fun l j => ∑ k : Fin m, if σ k = l then Aσ.adjugate k j else 0), ?_⟩
        ext i j
        calc (A * Matrix.of (fun l j => ∑ k : Fin m, if σ k = l then Aσ.adjugate k j else 0)) i j
            = ∑ l : Fin n, A i l * ∑ k : Fin m, if σ k = l then Aσ.adjugate k j else 0 := by
                simp [Matrix.mul_apply]
          _ = ∑ l : Fin n, ∑ k : Fin m, if σ k = l then A i l * Aσ.adjugate k j else 0 := by
                refine Finset.sum_congr rfl fun l _ => ?_
                rw [Finset.mul_sum]
                refine Finset.sum_congr rfl fun k _ => ?_
                split_ifs <;> simp
          _ = ∑ k : Fin m, ∑ l : Fin n, if σ k = l then A i l * Aσ.adjugate k j else 0 :=
                Finset.sum_comm
          _ = ∑ k : Fin m, A i (σ k) * Aσ.adjugate k j := by
                refine Finset.sum_congr rfl fun k _ => ?_
                simp
          _ = (Aσ * Aσ.adjugate) i j := by
                simp [Aσ, Matrix.mul_apply]
          _ = (Aσ.det • (1 : Matrix (Fin m) (Fin m) R)) i j := by
                rw [Matrix.mul_adjugate]
      · exact ⟨0, by simp⟩
      · rintro a b _ _ ⟨Ba, hBa⟩ ⟨Bb, hBb⟩
        exact ⟨Ba + Bb, by rw [Matrix.mul_add, hBa, hBb, add_smul]⟩
      · rintro s a _ ⟨Ba, hBa⟩
        exact ⟨s • Ba, by rw [Matrix.mul_smul, hBa, smul_smul, smul_eq_mul]⟩
    rcases hgen 1 htop with ⟨B, hB⟩
    rw [one_smul] at hB
    intro y
    refine ⟨B.mulVec y, ?_⟩
    rw [Matrix.mulVec_mulVec, hB, Matrix.one_mulVec]
