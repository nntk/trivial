import Mathlib.LinearAlgebra.LinearIndependent

/-- Guided Proof `la_gp_2a_2`:
    An injective linear map `f : V →ₗ[K] W` preserves linear independence. -/
theorem la_gp_2a_2
    {K V W ι : Type*} [Field K] [AddCommGroup V] [AddCommGroup W]
    [Module K V] [Module K W]
    (f : V →ₗ[K] W)
    (hinj : Function.Injective f)
    (v : ι → V)
    (hli : LinearIndependent K v) :
    LinearIndependent K (f ∘ v) := by
  rw [linearIndependent_iff'] at hli ⊢
  intro s g hsum i hi
  have hmap : f (∑ j ∈ s, g j • v j) = f 0 := by
    rw [map_sum, map_zero]
    simpa [map_smul, Function.comp_apply] using hsum
  exact hli s g (hinj hmap) i hi
