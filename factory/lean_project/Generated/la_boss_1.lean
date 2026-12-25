import Mathlib.LinearAlgebra.FiniteDimensional

/-- Proof Boss `la_boss_1` (Projektions-Zerlegung):
    For any idempotent endomorphism `p : End_K(V)` (`p ∘ p = p`) on a `K`-vector space `V`,
    `V = ker(p) ⊕ im(p)` (expressed via `IsCompl (LinearMap.ker p) (LinearMap.range p)`). -/
theorem la_boss_1
    {K V : Type*} [Field K] [AddCommGroup V] [Module K V]
    (p : Module.End K V)
    (hp : p.comp p = p) :
    IsCompl (LinearMap.ker p) (LinearMap.range p) := by
  constructor
  · rw [Submodule.disjoint_def]
    intro w hwKer hwRange
    rw [LinearMap.mem_ker] at hwKer
    obtain ⟨u, rfl⟩ := hwRange
    have hpp : p (p u) = p u := congr_fun (congr_arg DFunLike.coe hp) u
    rw [← hpp, hwKer]
  · rw [codisjoint_iff_le_sup]
    intro v _
    rw [Submodule.mem_sup]
    refine ⟨v - p v, ?_, p v, ⟨v, rfl⟩, sub_add_cancel v (p v)⟩
    rw [LinearMap.mem_ker, map_sub]
    have hpp : p (p v) = p v := congr_fun (congr_arg DFunLike.coe hp) v
    rw [hpp, sub_self]
