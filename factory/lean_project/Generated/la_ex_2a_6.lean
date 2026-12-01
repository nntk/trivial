import Mathlib.LinearAlgebra.Span.Basic

/-- For any `K`-linear map `f : V →ₗ[K] W`, both `ker(f) ⊂ V` and `im(f) ⊂ W`
    are subspaces (contain `0`, and are closed under addition and scalar multiplication). -/
theorem la_ex_2a_6 {K V W : Type*} [Field K]
    [AddCommGroup V] [Module K V] [AddCommGroup W] [Module K W]
    (f : V →ₗ[K] W) :
    ((0 : V) ∈ LinearMap.ker f ∧
     (∀ u v : V, u ∈ LinearMap.ker f → v ∈ LinearMap.ker f → u + v ∈ LinearMap.ker f) ∧
     (∀ (c : K) (v : V), v ∈ LinearMap.ker f → c • v ∈ LinearMap.ker f)) ∧
    ((0 : W) ∈ LinearMap.range f ∧
     (∀ u v : W, u ∈ LinearMap.range f → v ∈ LinearMap.range f → u + v ∈ LinearMap.range f) ∧
     (∀ (c : K) (w : W), w ∈ LinearMap.range f → c • w ∈ LinearMap.range f)) := by
  exact ⟨⟨(LinearMap.ker f).zero_mem, fun _ _ hu hv => (LinearMap.ker f).add_mem hu hv,
          fun c _ hv => (LinearMap.ker f).smul_mem c hv⟩,
         ⟨(LinearMap.range f).zero_mem, fun _ _ hu hv => (LinearMap.range f).add_mem hu hv,
          fun c _ hw => (LinearMap.range f).smul_mem c hw⟩⟩
