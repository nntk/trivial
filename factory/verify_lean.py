"""On-demand Lean 4 exercise & Proof Boss verifier + receipt attacher.

Runs strictly offline using the project-local portable Lean 4 toolchain in
``.tools/lean/bin/`` (falling back to ``lean`` / ``lake`` on PATH).

Gates enforced on every .lean proof file:
  1. Zero-error compilation with `set_option linter.unusedVariables true`
     and `set_option warningAsError true` (deterministic unused-hypothesis check).
  2. Strict ban on `sorry`, `admit`, and custom `axiom` declarations.
  3. `#print axioms <theoremName>` must contain ONLY standard Lean axioms:
     {"propext", "Classical.choice", "Quot.sound"}.

Usage:
  # Verify a single proof and attach its receipt to an exercise JSON:
  python factory/verify_lean.py --file factory/lean_project/Generated/ana_ex_1_1.lean ^
      --theorem ana_ex_1_1 --attach content/analysis1/exercises/01-ch1.json --id ana_ex_1_1

  # Re-verify every .lean file under factory/lean_project/Generated/:
  python factory/verify_lean.py --check-all
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEAN_PROJECT = ROOT / "factory" / "lean_project"
GENERATED_DIR = LEAN_PROJECT / "Generated"
LOCAL_LEAN_BIN = ROOT / ".tools" / "lean" / "bin"

ALLOWED_AXIOMS = {"propext", "Classical.choice", "Quot.sound"}


def _find_lean_env() -> tuple[str, str | None, dict[str, str]]:
    env = dict(os.environ)
    if LOCAL_LEAN_BIN.exists():
        env["PATH"] = str(LOCAL_LEAN_BIN) + os.pathsep + env.get("PATH", "")
    lean_exe = shutil.which("lean", path=env["PATH"])
    lake_exe = shutil.which("lake", path=env["PATH"])
    if not lean_exe:
        raise RuntimeError(
            "Lean 4 not found. Install portable Lean 4 into .tools/lean/ or add lean to PATH."
        )
    return lean_exe, lake_exe, env


def _lean_version(lean_exe: str, env: dict[str, str]) -> str:
    proc = subprocess.run([lean_exe, "--version"], capture_output=True, text=True, env=env)
    m = re.search(r"version\s+([0-9]+\.[0-9]+\.[0-9]+)", proc.stdout)
    ver = m.group(1) if m else "4"
    has_mathlib = (LEAN_PROJECT / ".lake" / "packages" / "mathlib").exists()
    return f"lean-{ver} + mathlib4" if has_mathlib else f"lean-{ver}"


def _detect_theorem_name(source: str) -> str:
    matches = re.findall(r"^\s*(?:theorem|lemma)\s+([A-Za-z0-9_'.]+)", source, re.M)
    if not matches:
        raise ValueError("No `theorem` or `lemma` declaration found in Lean source.")
    return matches[-1]


def verify_lean_file(lean_path: Path, theorem_name: str | None = None) -> dict:
    source = lean_path.read_text(encoding="utf-8")

    # Gate 2 (static): ban sorry, admit, custom axiom
    if re.search(r"\b(?:sorry|admit)\b|^\s*axiom\b", source, re.M):
        raise ValueError(f"{lean_path.name}: contains banned sorry / admit / axiom declaration")

    thm = theorem_name or _detect_theorem_name(source)
    lean_exe, lake_exe, env = _find_lean_env()
    engine = _lean_version(lean_exe, env)

    # Gate 1 + Gate 4 (linter.unusedVariables + warningAsError) + Gate 2 (#print axioms)
    # Place `set_option` strictly AFTER all leading `import` statements (Lean 4 syntax requirement).
    lines = source.rstrip().splitlines()
    import_end = 0
    for idx, ln in enumerate(lines):
        stripped = ln.strip()
        if stripped.startswith("import "):
            import_end = idx + 1
        elif stripped == "" or stripped.startswith("--"):
            continue
        else:
            break
    header = "\n".join(lines[:import_end])
    body = "\n".join(lines[import_end:])
    opts = "set_option linter.unusedVariables true\nset_option warningAsError true\n"
    wrapper = (header + "\n\n" if header else "") + opts + body + f"\n\n#print axioms {thm}\n"

    with tempfile.NamedTemporaryFile(
        mode="w", suffix=".lean", dir=str(LEAN_PROJECT), delete=False, encoding="utf-8"
    ) as tf:
        tf.write(wrapper)
        tmp_path = Path(tf.name)

    try:
        use_lake = bool(lake_exe) and (LEAN_PROJECT / ".lake").exists()
        cmd = [lake_exe, "env", "lean", str(tmp_path)] if use_lake else [lean_exe, str(tmp_path)]
        proc = subprocess.run(
            cmd,
            cwd=str(LEAN_PROJECT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env=env,
            timeout=120,
        )
    finally:
        try:
            tmp_path.unlink()
        except OSError:
            pass

    out = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
    if proc.returncode != 0:
        raise RuntimeError(f"Lean 4 verification failed for {lean_path.name}:\n{out}")

    # Parse `#print axioms <thm>` output
    axioms: list[str] = []
    if f"'{thm}' does not depend on any axioms" in out:
        axioms = []
    else:
        m = re.search(rf"'{re.escape(thm)}'\s+depends on axioms:\s*\[([^\]]*)\]", out)
        if not m:
            raise RuntimeError(f"Could not parse `#print axioms {thm}` output:\n{out}")
        axioms = [a.strip() for a in m.group(1).split(",") if a.strip()]

    disallowed = sorted(set(axioms) - ALLOWED_AXIOMS)
    if disallowed:
        raise RuntimeError(f"Disallowed axioms in {thm}: {disallowed}")

    return {
        "engine": engine,
        "theoremName": thm,
        "axioms": axioms,
        "leanSource": source.strip(),
        "verifiedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def attach_receipt(json_path: Path, item_id: str, receipt: dict) -> None:
    data = json.loads(json_path.read_text(encoding="utf-8"))
    key = "exercises" if "exercises" in data else "bosses"
    items = data.get(key, [])
    target = next((x for x in items if x.get("id") == item_id), None)
    if target is None:
        raise ValueError(f"Item id {item_id!r} not found in {json_path}")
    target["verification"] = receipt
    json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--file", type=Path, help="Path to a .lean proof file to verify")
    ap.add_argument("--theorem", help="Exact Lean theorem name (auto-detected if omitted)")
    ap.add_argument("--attach", type=Path, help="Exercise or bosses JSON file to attach receipt into")
    ap.add_argument("--id", help="Exercise or boss id inside --attach JSON")
    ap.add_argument("--check-all", action="store_true", help="Verify all .lean files in Generated/")
    args = ap.parse_args()

    if args.check_all:
        files = sorted(GENERATED_DIR.glob("*.lean"))
        if not files:
            print("[OK] No .lean files in factory/lean_project/Generated/ yet")
            return 0
        for p in files:
            r = verify_lean_file(p)
            print(f"[OK] {p.name}: {r['theoremName']} (axioms={r['axioms'] or 'none'}, {r['engine']})")
        return 0

    if not args.file:
        ap.error("Provide --file or --check-all")

    receipt = verify_lean_file(args.file, args.theorem)
    print(
        f"[OK] Verified {receipt['theoremName']} ({receipt['engine']}, "
        f"axioms={receipt['axioms'] or 'none'})"
    )
    if args.attach:
        if not args.id:
            ap.error("--attach requires --id")
        attach_receipt(args.attach, args.id, receipt)
        print(f"[OK] Attached Lean receipt to {args.attach}#{args.id}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
