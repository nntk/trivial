import Mathlib.LinearAlgebra.LinearIndependent

/-- Guided Proof `la_gp_2b_3`:
    A linear map `f : V →ₗ[K] W` is injective iff `ker(f) = {0}`. -/
theorem la_gp_2b_3
    {K V W : Type*} [Field K] [AddCommGroup V] [AddCommGroup W]
    [Module K V] [Module K W]
    (f : V →ₗ[K] W) :
    Function.Injective f ↔ LinearMap.ker f = ⊥ := by
  constructor
  · intro hinj
    ext v
    rw [LinearMap.mem_ker, Submodule.mem_bot]
    constructor
    · intro hv
      exact hinj (by rw [hv, map_zero])
    · intro hv
      rw [hv, map_zero]
  · intro hker x y hxy
    have hsub : f (x - y) = 0 := by rw [map_sub, hxy, sub_self]
    have hmem : x - y ∈ LinearMap.ker f := hsub
    rw [hker, Submodule.mem_bot] at hmem
    exact sub_eq_zero.mp hmem
