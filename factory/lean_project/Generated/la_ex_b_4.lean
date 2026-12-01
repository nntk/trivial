import Mathlib.Data.ZMod.Basic
import Mathlib.Data.Matrix.Notation
import Mathlib.Data.Matrix.Mul
import Mathlib.Tactic.FinCases

open Matrix

theorem la_ex_b_4 :
    let A : Matrix (Fin 2) (Fin 1) (ZMod 6) := ![![2], ![4]]
    ((3 : ZMod 6) ≠ 0 ∧ (3 : ZMod 6) * 2 = 0 ∧ (3 : ZMod 6) * 4 = 0) ∧
    ¬ Function.Injective A.mulVec := by
  intro A
  refine ⟨by decide, ?_⟩
  intro hinj
  have hmul : A.mulVec ![3] = A.mulVec ![0] := by
    ext i
    fin_cases i <;> decide
  have h30 : (![3] : Fin 1 → ZMod 6) = ![0] := hinj hmul
  have hval : (3 : ZMod 6) = 0 := congr_fun h30 0
  exact (by decide : (3 : ZMod 6) ≠ 0) hval
