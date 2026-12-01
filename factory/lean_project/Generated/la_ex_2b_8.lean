import Mathlib.LinearAlgebra.FiniteDimensional

theorem la_ex_2b_8 {K : Type*} [Field K] {V W : Type*}
    [AddCommGroup V] [Module K V] [AddCommGroup W] [Module K W]
    (f : V ≃ₗ[K] W) :
    Module.finrank K V = Module.finrank K W ∧ LinearMap.range f.toLinearMap = ⊤ := by
  constructor
  · exact f.finrank_eq
  · exact LinearMap.range_eq_top.mpr f.surjective
