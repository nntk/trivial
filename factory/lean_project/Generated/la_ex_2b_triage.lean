import Mathlib.LinearAlgebra.Matrix.ToLin
import Mathlib.LinearAlgebra.Dimension.Finrank
import Mathlib.LinearAlgebra.FiniteDimensional
import Mathlib.Data.Real.Basic

/-- Linear Algebra I Exercise `la_ex_2b_triage`:
    For `A ∈ M_{3×5}(ℝ)` with `rk(A) = 3`, rank-nullity gives `dim(ker(A)) = 2`. -/
theorem la_ex_2b_triage (A : Matrix (Fin 3) (Fin 5) ℝ)
    (hrk : Module.finrank ℝ (LinearMap.range A.mulVecLin) = 3) :
    Module.finrank ℝ (LinearMap.ker A.mulVecLin) = 2 := by
  have h := LinearMap.finrank_range_add_finrank_ker A.mulVecLin
  rw [hrk, Module.finrank_fin_fun] at h
  omega
