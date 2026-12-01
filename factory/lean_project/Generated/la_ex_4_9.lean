import Mathlib.Algebra.Polynomial.AlgebraMap
import Mathlib.Algebra.Module.LinearMap.End

open Polynomial

theorem la_ex_4_9 {K : Type*} [Field K] {V : Type*} [AddCommGroup V] [Module K V]
    (f : Module.End K V) {lam : K} {v : V} (hv : f v = lam • v) :
    (∀ k : ℕ, (f ^ k) v = lam ^ k • v) ∧
    (∀ p : K[X], aeval f p v = p.eval lam • v) := by
  have hpow : ∀ k : ℕ, (f ^ k) v = lam ^ k • v := by
    intro k
    induction k with
    | zero => simp
    | succ k ih =>
      rw [pow_succ', LinearMap.mul_apply, ih, map_smul, hv, smul_smul, pow_succ]
  refine ⟨hpow, ?_⟩
  intro p
  induction p using Polynomial.induction_on' with
  | h_add p q hp hq =>
    rw [map_add, LinearMap.add_apply, hp, hq, eval_add, add_smul]
  | h_monomial n a =>
    rw [aeval_monomial, eval_monomial, Algebra.algebraMap_eq_smul_one, smul_mul_assoc, one_mul,
      LinearMap.smul_apply, hpow n, smul_smul]
