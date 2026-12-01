import Mathlib.LinearAlgebra.Span.Basic

theorem la_ex_2b_9 {K : Type*} [Field K] {V : Type*} [AddCommGroup V] [Module K V]
    (p : V →ₗ[K] V) (hp : p.comp p = p) :
    LinearMap.ker p ⊓ LinearMap.range p = ⊥ ∧
    LinearMap.ker p ⊔ LinearMap.range p = ⊤ := by
  have hp_apply : ∀ v : V, p (p v) = p v := fun v => LinearMap.congr_fun hp v
  constructor
  · rw [eq_bot_iff]
    intro v hv
    rcases Submodule.mem_inf.mp hv with ⟨hker, ⟨u, rfl⟩⟩
    have h0 : p (p u) = 0 := LinearMap.mem_ker.mp hker
    rw [hp_apply] at h0
    exact (Submodule.mem_bot K).mpr h0
  · rw [eq_top_iff]
    intro v _
    rw [← sub_add_cancel v (p v)]
    refine Submodule.add_mem_sup ?_ ⟨v, rfl⟩
    rw [LinearMap.mem_ker, map_sub, hp_apply, sub_self]
