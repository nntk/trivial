import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.LinearAlgebra.Lagrange
import Mathlib.Tactic.NormNum

theorem la_ex_3_3 :
    (!![(1 : ℤ), 1, 1; 1, 2, 4; 1, 3, 9]).det = 2 ∧
    (∀ {K : Type*} [Field K] {n : ℕ} (x y : Fin n → K),
      Function.Injective x →
      ∃! p : Polynomial K, p.degree < n ∧ ∀ i, p.eval (x i) = y i) := by
  constructor
  · rw [Matrix.det_fin_three]
    norm_num
  · intro K _ n x y hxj
    refine ⟨Lagrange.interpolate Finset.univ x y, ⟨?_, ?_⟩, ?_⟩
    · simpa [Finset.card_univ, Fintype.card_fin] using
        Lagrange.degree_interpolate_lt y (s := Finset.univ) (fun a _ b _ h => hxj h)
    · intro i
      exact Lagrange.eval_interpolate_at_node y (fun a _ b _ h => hxj h) (Finset.mem_univ i)
    · rintro p ⟨hdeg, heval⟩
      have hp := Lagrange.eq_interpolate (s := Finset.univ) (f := p)
        (fun a _ b _ h => hxj h)
        (by simpa [Finset.card_univ, Fintype.card_fin] using hdeg)
      rw [hp]
      congr 1
      ext i
      exact heval i
