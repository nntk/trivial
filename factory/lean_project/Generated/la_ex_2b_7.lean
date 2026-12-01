import Mathlib.LinearAlgebra.FiniteDimensional

theorem la_ex_2b_7 {K : Type*} [Field K] {n : ℕ} {ι : Type*} [Fintype ι]
    (v : ι → (Fin n → K)) (hv : LinearIndependent K v) :
    Fintype.card ι ≤ n := by
  simpa [Module.finrank_fin_fun] using hv.fintype_card_le_finrank
