import Mathlib.LinearAlgebra.Matrix.NonsingularInverse

theorem la_ex_2b_2 {K : Type*} [Field K] {n : Type*} [Fintype n] [DecidableEq n]
    (A B : Matrix n n K) (h : B * A = 1) : A * B = 1 :=
  Matrix.mul_eq_one_comm.mp h
