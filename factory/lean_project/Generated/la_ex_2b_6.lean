import Mathlib.LinearAlgebra.FiniteDimensional

theorem la_ex_2b_6 {K : Type*} [Field K] {V : Type*} [AddCommGroup V] [Module K V]
    [Module.Finite K V] (U W : Submodule K V)
    (hinf : U ⊓ W = ⊥) (hsup : U ⊔ W = ⊤) :
    Module.finrank K V = Module.finrank K U + Module.finrank K W := by
  have h := Submodule.finrank_sup_add_finrank_inf_eq U W
  rw [hsup, hinf, finrank_top, finrank_bot, add_zero] at h
  exact h
