import Mathlib.LinearAlgebra.LinearIndependent
import Mathlib.Data.Fin.VecNotation
import Mathlib.Tactic.FinCases
import Mathlib.Tactic.Ring

theorem la_ex_4_8 {K : Type*} [Field K] {V : Type*} [AddCommGroup V] [Module K V]
    (f : V →ₗ[K] V) {lam mu : K} (hneq : lam ≠ mu)
    {v w : V} (hv0 : v ≠ 0) (hw0 : w ≠ 0)
    (hv : f v = lam • v) (hw : f w = mu • w) :
    LinearIndependent K ![v, w] := by
  rw [Fintype.linearIndependent_iff]
  intro c hc
  have hsum : c 0 • v + c 1 • w = 0 := by
    simpa [Fin.sum_univ_two] using hc
  have hfsum : (c 0 * lam) • v + (c 1 * mu) • w = 0 := by
    have h1 := congr_arg f hsum
    rw [map_add, map_smul, map_smul, map_zero, hv, hw, smul_smul, smul_smul] at h1
    exact h1
  have hsub : (c 0 * (lam - mu)) • v = 0 := by
    have h2 : ((c 0 * lam) • v + (c 1 * mu) • w) - mu • (c 0 • v + c 1 • w) = 0 := by
      rw [hfsum, hsum, smul_zero, sub_zero]
    rw [smul_add, smul_smul, smul_smul] at h2
    have h3 : (c 0 * lam - mu * c 0) • v = 0 := by
      simpa [add_sub_add_comm, sub_smul, mul_comm] using h2
    have h4 : c 0 * (lam - mu) = c 0 * lam - mu * c 0 := by ring
    rwa [h4]
  have hc0 : c 0 = 0 := by
    rcases smul_eq_zero.mp hsub with hcoef | hv'
    · rcases mul_eq_zero.mp hcoef with h0 | hdiff
      · exact h0
      · exact absurd (sub_eq_zero.mp hdiff) hneq
    · exact absurd hv' hv0
  have hc1 : c 1 = 0 := by
    rw [hc0, zero_smul, zero_add] at hsum
    rcases smul_eq_zero.mp hsum with h1 | hw'
    · exact h1
    · exact absurd hw' hw0
  intro i
  fin_cases i
  · exact hc0
  · exact hc1
