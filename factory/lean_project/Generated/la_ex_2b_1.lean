import Mathlib.LinearAlgebra.FiniteDimensional
import Mathlib.Data.Real.Basic
import Mathlib.Tactic.FinCases

theorem la_ex_2b_1 :
    (∀ U W : Submodule ℝ (Fin 5 → ℝ),
      Module.finrank ℝ U = 3 → Module.finrank ℝ W = 3 →
      1 ≤ Module.finrank ℝ (U ⊓ W : Submodule ℝ (Fin 5 → ℝ))) ∧
    (∃ U W : Submodule ℝ (Fin 5 → ℝ),
      Module.finrank ℝ U = 3 ∧ Module.finrank ℝ W = 3 ∧
      Module.finrank ℝ (U ⊓ W : Submodule ℝ (Fin 5 → ℝ)) = 1) := by
  constructor
  · intro U W hU hW
    have hsum := Submodule.finrank_sup_add_finrank_inf_eq U W
    have hle : Module.finrank ℝ (U ⊔ W : Submodule ℝ (Fin 5 → ℝ)) ≤ 5 := by
      simpa using Submodule.finrank_le (U ⊔ W)
    omega
  · let f : (Fin 3 → ℝ) →ₗ[ℝ] (Fin 5 → ℝ) :=
      { toFun := fun x => ![x 0, x 1, x 2, 0, 0]
        map_add' := fun x y => by ext i; fin_cases i <;> simp
        map_smul' := fun c x => by ext i; fin_cases i <;> simp }
    let g : (Fin 3 → ℝ) →ₗ[ℝ] (Fin 5 → ℝ) :=
      { toFun := fun x => ![0, 0, x 0, x 1, x 2]
        map_add' := fun x y => by ext i; fin_cases i <;> simp
        map_smul' := fun c x => by ext i; fin_cases i <;> simp }
    let h : (Fin 1 → ℝ) →ₗ[ℝ] (Fin 5 → ℝ) :=
      { toFun := fun x => ![0, 0, x 0, 0, 0]
        map_add' := fun x y => by ext i; fin_cases i <;> simp
        map_smul' := fun c x => by ext i; fin_cases i <;> simp }
    have hf : Function.Injective f := by
      intro x y hxy
      ext i
      fin_cases i
      · exact congrFun hxy 0
      · exact congrFun hxy 1
      · exact congrFun hxy 2
    have hg : Function.Injective g := by
      intro x y hxy
      ext i
      fin_cases i
      · exact congrFun hxy 2
      · exact congrFun hxy 3
      · exact congrFun hxy 4
    have hh : Function.Injective h := by
      intro x y hxy
      ext i
      fin_cases i
      exact congrFun hxy 2
    refine ⟨LinearMap.range f, LinearMap.range g, ?_, ?_, ?_⟩
    · rw [LinearMap.finrank_range_of_inj hf, Module.finrank_fin_fun]
    · rw [LinearMap.finrank_range_of_inj hg, Module.finrank_fin_fun]
    · have hinf : LinearMap.range f ⊓ LinearMap.range g = LinearMap.range h := by
        ext v
        simp only [Submodule.mem_inf, LinearMap.mem_range]
        constructor
        · rintro ⟨⟨x, rfl⟩, ⟨y, hy⟩⟩
          refine ⟨fun _ => x 2, ?_⟩
          have h0 : (0 : ℝ) = x 0 := congrFun hy 0
          have h1 : (0 : ℝ) = x 1 := congrFun hy 1
          ext i
          fin_cases i <;> simp [f, h, ← h0, ← h1]
        · rintro ⟨z, rfl⟩
          refine ⟨⟨![0, 0, z 0], ?_⟩, ⟨![z 0, 0, 0], ?_⟩⟩
          · ext i; fin_cases i <;> simp [f, h]
          · ext i; fin_cases i <;> simp [g, h]
      rw [hinf, LinearMap.finrank_range_of_inj hh, Module.finrank_fin_fun]
