import Mathlib.LinearAlgebra.LinearIndependent

/-- A `K`-linear map `f : V →ₗ[K] W` is injective if and only if `ker(f) = ⊥`;
    moreover, any injective linear map preserves linear independence. -/
theorem la_ex_2a_7 {K V W ι : Type*} [Field K]
    [AddCommGroup V] [Module K V] [AddCommGroup W] [Module K W]
    (f : V →ₗ[K] W) :
    (Function.Injective f ↔ LinearMap.ker f = ⊥) ∧
    (Function.Injective f → ∀ v : ι → V, LinearIndependent K v → LinearIndependent K (f ∘ v)) := by
  refine ⟨LinearMap.ker_eq_bot.symm, ?_⟩
  intro hinj v hv
  exact hv.map' f (LinearMap.ker_eq_bot.mpr hinj)
