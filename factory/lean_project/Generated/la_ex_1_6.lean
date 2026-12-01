import Mathlib.Algebra.Polynomial.Degree.Lemmas

open Polynomial

/-- Over an integral domain `R`, for nonzero polynomials `p, q ∈ R[T]`,
    `deg(p * q) = deg(p) + deg(q)`. -/
theorem la_ex_1_6 {R : Type*} [CommRing R] [IsDomain R]
    (p q : R[X]) (hp : p ≠ 0) (hq : q ≠ 0) :
    (p * q).natDegree = p.natDegree + q.natDegree ∧
    (p * q).degree = p.degree + q.degree := by
  exact ⟨Polynomial.natDegree_mul hp hq, Polynomial.degree_mul⟩
