import Mathlib.LinearAlgebra.Matrix.ToLin

/-- Guided Proof `la_gp_4_1`:
    Every eigenvalue of a projection matrix `A` (`A * A = A`) lies in `{0, 1}`. -/
theorem la_gp_4_1
    {n K : Type*} [Fintype n] [DecidableEq n] [Field K]
    (A : Matrix n n K)
    (hproj : A * A = A)
    (μ : K)
    (v : n → K)
    (hv : v ≠ 0)
    (heig : A.mulVec v = μ • v) :
    μ = 0 ∨ μ = 1 := by
  have hsq : μ • v = (μ * μ) • v := by
    calc μ • v = A.mulVec v := heig.symm
      _ = (A * A).mulVec v := by rw [hproj]
      _ = A.mulVec (A.mulVec v) := (Matrix.mulVec_mulVec v A A).symm
      _ = A.mulVec (μ • v) := by rw [heig]
      _ = μ • A.mulVec v := Matrix.mulVec_smul A μ v
      _ = μ • (μ • v) := by rw [heig]
      _ = (μ * μ) • v := smul_smul μ μ v
  have hzero : (μ * (μ - 1)) • v = 0 := by
    have h1 : (μ * μ - μ) • v = 0 := by
      rw [sub_smul, ← hsq, sub_self]
    have h2 : μ * μ - μ = μ * (μ - 1) := by ring
    rwa [← h2]
  rcases smul_eq_zero.mp hzero with hscalar | hv0
  · rcases mul_eq_zero.mp hscalar with h0 | h1
    · exact Or.inl h0
    · exact Or.inr (sub_eq_zero.mp h1)
  · exact absurd hv0 hv
