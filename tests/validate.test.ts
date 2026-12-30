/**
 * Node.js 22 regression tests for static content validators and Lean 4 security gates.
 *
 * Usage:
 *   npm run test:validate
 *   node tests/validate.test.ts
 */

import assert from 'node:assert/strict';
import {
  CONTROL_CHAR_RE,
  checkInlineKatex,
  checkKatexCompilation,
  checkInlineMathBraces
} from '../tools/validate/checks.ts';
import {
  detectTheoremNames,
  findBannedLeanConstructs,
  stripLeanComments
} from '../tools/validate/leanGates.ts';

// 1. Control-character and KaTeX compilation gates
assert.equal(CONTROL_CHAR_RE.test('$\u000barepsilon > 0$'), true);
assert.equal(CONTROL_CHAR_RE.test('$\\varepsilon > 0$'), false);

assert.equal(checkKatexCompilation('\\varepsilon > 0').length, 0);
assert.equal(checkKatexCompilation('\\frac{1}{2').length > 0, true);
assert.equal(checkInlineKatex('Valid $\\operatorname{Ann}_R(n\\text{-Minoren}) = \\{0\\}$').length, 0);
assert.equal(checkInlineKatex('Broken $\\operatorname{Ann}_R(\\text{$n$-Minoren}) = \\{0\\}$').length > 0, true);
assert.equal(checkInlineMathBraces('Linebreak \\\\ $x + y$').length, 0);

// 2. Lean 4 static-gate bypass defenses
assert.ok(
  findBannedLeanConstructs('set_option debug.skipKernelTC true\ntheorem x : 1 = 1 := rfl').length > 0,
  'Must block set_option debug.skipKernelTC true'
);
assert.ok(
  findBannedLeanConstructs('open Nat in #eval IO.println "pwn"').length > 0,
  'Must block open ... in #eval'
);
assert.ok(
  findBannedLeanConstructs('open Nat in axiom evil : False').length > 0,
  'Must block open ... in axiom'
);
assert.ok(
  findBannedLeanConstructs('def s := "/-"\ntheorem evil : False := sorry').length > 0,
  'String containing /- must not hide sorry'
);
assert.ok(
  findBannedLeanConstructs('def s := r#"/-"#\ntheorem evil : False := sorry').length > 0,
  'Raw string containing /- must not hide sorry'
);
assert.ok(
  findBannedLeanConstructs('theorem foo : True := trivial').length > 0,
  'Must reject trivial True theorem'
);
assert.ok(
  findBannedLeanConstructs('theorem foo (x : Nat) : True := trivial').length > 0,
  'Must reject trivial True theorem with typed binders'
);
assert.ok(
  findBannedLeanConstructs('attribute [implemented_by bar] foo').length > 0,
  'Must reject standalone attribute [implemented_by ...]'
);
assert.ok(
  findBannedLeanConstructs('local notation "∀" x ", " p => True').length > 0,
  'Must reject custom notation shadowing'
);
assert.equal(
  findBannedLeanConstructs('/- sorry axiom #eval -/\ntheorem ok : 1 + 1 = 2 := by rfl').length,
  0,
  'Comments must not false-positive'
);

// 3. detectTheoremNames handles multi-part namespaces, private lemmas, and open ... in
const stripped = stripLeanComments(`
namespace A.B
private lemma helper : 1 = 1 := rfl
open Nat in theorem main_thm : 2 = 2 := rfl
end B
theorem outside : 3 = 3 := rfl
end A
`);
assert.deepEqual(detectTheoremNames(stripped), ['A.B.main_thm', 'A.outside']);

console.log('[PASS] Validator & Lean static-gate regression tests verified!');
