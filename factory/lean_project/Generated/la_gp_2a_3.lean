import Mathlib.Algebra.Module.Submodule.Basic

/-- Guided Proof `la_gp_2a_3`:
    The intersection `U ∩ W` of two subspaces of `V` is again a subspace of `V`. -/
theorem la_gp_2a_3
    {K V : Type*} [Field K] [AddCommGroup V] [Module K V]
    (U W : Submodule K V) :
    ∃ Z : Submodule K V, ∀ v : V, v ∈ Z ↔ v ∈ U ∧ v ∈ W := by
  refine ⟨{
    carrier := {v : V | v ∈ U ∧ v ∈ W}
    zero_mem' := ⟨U.zero_mem, W.zero_mem⟩
    add_mem' := by
      intro a b ha hb
      exact ⟨U.add_mem ha.1 hb.1, W.add_mem ha.2 hb.2⟩
    smul_mem' := by
      intro c a ha
      exact ⟨U.smul_mem c ha.1, W.smul_mem c ha.2⟩
  }, fun _ => Iff.rfl⟩
