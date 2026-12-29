import Mathlib.Data.Matrix.Basic
import Mathlib.RingTheory.Ideal.Span
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FinCases

/-- Linear Algebra I Exercise `la_ex_b_mc2`:
    Minor criterion for `m = 1`: over any commutative ring `R`, `f_A : R^n → R` is surjective
    if and only if the `1`-minors (entries of `A`) generate the unit ideal `⊤`. -/
theorem la_ex_b_mc2 {R : Type*} [CommRing R] {n : ℕ}
    (A : Matrix (Fin 1) (Fin n) R) :
    Function.Surjective A.mulVec ↔
      Ideal.span (Set.range (fun j : Fin n => A 0 j)) = ⊤ := by
  constructor
  · intro hsurj
    rcases hsurj (fun _ => 1) with ⟨x, hx⟩
    have hsum : ∑ j : Fin n, x j * A 0 j = 1 := by
      have h0 := congr_fun hx 0
      simpa [Matrix.mulVec, dotProduct, mul_comm] using h0
    rw [Ideal.eq_top_iff_one, ← hsum]
    exact Submodule.sum_mem _ fun j _ =>
      Ideal.mul_mem_left _ (x j) (Ideal.subset_span ⟨j, rfl⟩)
  · intro htop y
    rw [Ideal.eq_top_iff_one] at htop
    have hgen : ∀ r ∈ Ideal.span (Set.range (fun j : Fin n => A 0 j)),
        ∃ c : Fin n → R, ∑ j : Fin n, c j * A 0 j = r := by
      intro r hr
      refine Submodule.span_induction ?_ ?_ ?_ ?_ hr
      · rintro _ ⟨j, rfl⟩
        classical
        refine ⟨fun k => if k = j then 1 else 0, ?_⟩
        simp
      · exact ⟨fun _ => 0, by simp⟩
      · rintro a b _ _ ⟨ca, hca⟩ ⟨cb, hcb⟩
        refine ⟨fun j => ca j + cb j, ?_⟩
        simp only [add_mul, Finset.sum_add_distrib, hca, hcb]
      · rintro s a _ ⟨ca, hca⟩
        refine ⟨fun j => s * ca j, ?_⟩
        calc ∑ j : Fin n, s * ca j * A 0 j
            = s * ∑ j : Fin n, ca j * A 0 j := by
                rw [Finset.mul_sum]
                refine Finset.sum_congr rfl fun j _ => by ring
          _ = s * a := by rw [hca]
          _ = s • a := rfl
    rcases hgen 1 htop with ⟨c, hc⟩
    refine ⟨fun j => y 0 * c j, ?_⟩
    ext i
    fin_cases i
    calc (A.mulVec (fun j => y 0 * c j)) 0
        = ∑ j : Fin n, A 0 j * (y 0 * c j) := rfl
      _ = y 0 * ∑ j : Fin n, c j * A 0 j := by
          rw [Finset.mul_sum]
          refine Finset.sum_congr rfl fun j _ => by ring
      _ = y 0 := by rw [hc, mul_one]
