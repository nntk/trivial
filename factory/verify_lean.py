"""On-demand Lean 4 exercise & Proof Boss verifier + receipt attacher.

Runs strictly offline using the project-local portable Lean 4 toolchain in
``.tools/lean/bin/`` (falling back to ``lean`` / ``lake`` on PATH).

Gates enforced on every .lean proof file:
  1. Zero-error compilation with CLI flags `-Dlinter.unusedVariables=true`
     and `-DwarningAsError=true` (cannot be overridden inside the proof file).
  2. Strict ban (after comment stripping) on `sorry`, `sorryAx`, `admit`,
     custom `axiom`, `native_decide`, `unsafe`, `#eval`, `@[implemented_by]`,
     `@[extern]`, and `set_option` overrides for `warningAsError`/`linter.*`.
  3. `#print axioms <theoremName>` (parsed after a random sentinel) must contain
     ONLY standard Lean axioms: {"propext", "Classical.choice", "Quot.sound"}.

Usage:
  # Verify a single proof and attach its receipt to an exercise JSON:
  python factory/verify_lean.py --file factory/lean_project/Generated/ana_ex_1_1.lean ^
      --theorem ana_ex_1_1 --attach content/analysis1/exercises/01-ch1.json --id ana_ex_1_1

  # Re-verify every .lean file under factory/lean_project/Generated/:
  python factory/verify_lean.py --check-all

  # Verify that embedded JSON receipts match Generated/*.lean:
  python factory/verify_lean.py --check-receipts
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import secrets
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
VALID_THM_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_'.]*$")

BANNED_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("sorry / sorryAx / admit", re.compile(r"\b(?:sorry|sorryAx|admit)\b")),
    ("native_decide", re.compile(r"\bnative_decide\b")),
    ("unsafe declaration", re.compile(r"\bunsafe\b")),
    (
        "custom axiom",
        re.compile(
            r"(?:^|;)\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|local|scoped|noncomputable)\s+)*axiom\b",
            re.M,
        ),
    ),
    ("linter/warningAsError override", re.compile(r"\bset_option\s+(?:warningAsError|linter\.)")),
    ("#eval command", re.compile(r"(?:^|;)\s*#eval\b", re.M)),
    ("implemented_by / extern attribute", re.compile(r"@\[(?:[^\]]*\b)?(?:implemented_by|extern)\b")),
    (
        "metaprogramming / compile-time exec",
        re.compile(r"^\s*(?:elab|macro|macro_rules|syntax|initialize|builtin_initialize|run_cmd)\b", re.M),
    ),
)


def strip_lean_comments(source: str) -> str:
    """Strip Lean 4 `--` line comments and nested `/- ... -/` block comments while preserving newlines."""
    out: list[str] = []
    i = 0
    n = len(source)
    depth = 0
    in_string = False
    while i < n:
        ch = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if depth > 0:
            if ch == "/" and nxt == "-":
                depth += 1
                i += 2
            elif ch == "-" and nxt == "/":
                depth -= 1
                i += 2
            else:
                if ch == "\n":
                    out.append("\n")
                i += 1
            continue
        if in_string:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == '"':
                in_string = False
            i += 1
            continue
        # Handle Lean char literals like `'"'` or `'\n'` so they never toggle `in_string`
        if ch == "'" and i + 2 < n:
            if nxt == "\\" and i + 3 < n and source[i + 3] == "'":
                out.append(source[i : i + 4])
                i += 4
                continue
            if nxt != "'" and nxt != "\n" and source[i + 2] == "'":
                out.append(source[i : i + 3])
                i += 3
                continue
        if ch == '"':
            in_string = True
            out.append(ch)
            i += 1
        elif ch == "-" and nxt == "-":
            while i < n and source[i] != "\n":
                i += 1
        elif ch == "/" and nxt == "-":
            depth = 1
            i += 2
        else:
            out.append(ch)
            i += 1
    return "".join(out)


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
    proc = subprocess.run(
        [lean_exe, "--version"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=15,
    )
    m = re.search(r"version\s+([0-9]+\.[0-9]+\.[0-9]+)", proc.stdout or "")
    ver = m.group(1) if m else "4"
    has_mathlib = (LEAN_PROJECT / ".lake" / "packages" / "mathlib").exists()
    return f"lean-{ver} + mathlib4" if has_mathlib else f"lean-{ver}"


def _detect_theorem_names(stripped_source: str) -> list[str]:
    """Detect all top-level/namespaced theorem/lemma declarations (tracking namespace vs section blocks)."""
    scope_stack: list[tuple[str, str | None]] = []
    found: list[str] = []
    for line in stripped_source.splitlines():
        m_ns = re.match(r"^\s*namespace\s+([A-Za-z_][A-Za-z0-9_'.]*)", line)
        if m_ns:
            scope_stack.append(("namespace", m_ns.group(1)))
            continue
        m_sec = re.match(r"^\s*section(?:\s+([A-Za-z_][A-Za-z0-9_'.]*))?\s*$", line)
        if m_sec:
            scope_stack.append(("section", m_sec.group(1)))
            continue
        m_end = re.match(r"^\s*end(?:\s+([A-Za-z_][A-Za-z0-9_'.]*))?\s*$", line)
        if m_end and scope_stack:
            scope_stack.pop()
            continue
        m_thm = re.match(
            r"^\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|noncomputable)\s+)*(?:theorem|lemma)\s+([A-Za-z_][A-Za-z0-9_'.]*)",
            line,
        )
        if m_thm:
            name = m_thm.group(1)
            ns_parts = [n for kind, n in scope_stack if kind == "namespace" and n]
            full = ".".join([*ns_parts, name]) if ns_parts else name
            if full not in found:
                found.append(full)
    if not found:
        raise ValueError("No `theorem` or `lemma` declaration found in Lean source.")
    return found


def _find_import_end_line(source: str) -> int:
    """Return 0-based line index strictly after all leading `import` statements (handling block comments)."""
    stripped = strip_lean_comments(source)
    lines = stripped.splitlines()
    import_end = 0
    for idx, ln in enumerate(lines):
        s = ln.strip()
        if s.startswith("import "):
            import_end = idx + 1
        elif s == "":
            continue
        else:
            break
    return import_end


def verify_lean_file(lean_path: Path, theorem_name: str | None = None) -> dict:
    source = lean_path.read_text(encoding="utf-8")
    stripped = strip_lean_comments(source)

    # Gate 2 (static, comment-stripped): ban sorry, admit, custom axioms, linter overrides, etc.
    for label, pat in BANNED_PATTERNS:
        if pat.search(stripped):
            raise ValueError(f"{lean_path.name}: contains banned construct ({label})")

    if theorem_name:
        if not VALID_THM_RE.match(theorem_name):
            raise ValueError(f"Invalid Lean theorem identifier: {theorem_name!r}")
        theorems = [theorem_name]
    else:
        theorems = _detect_theorem_names(stripped)

    primary_thm = theorems[-1]
    lean_exe, lake_exe, env = _find_lean_env()
    engine = _lean_version(lean_exe, env)

    # Gate 1 + Gate 2: enforce options via CLI flags AND emit `#print axioms` after a random sentinel
    sentinel = f"__TRIVIAL_AXIOM_SENTINEL_{secrets.token_hex(8)}__"
    lines = source.rstrip().splitlines()
    import_end = _find_import_end_line(source)
    header = "\n".join(lines[:import_end])
    body = "\n".join(lines[import_end:])
    opts = "set_option linter.unusedVariables true\nset_option warningAsError true\n"
    axiom_checks = "\n".join(f"#print axioms {t}" for t in theorems)
    wrapper = (
        (header + "\n\n" if header else "")
        + opts
        + body
        + f'\n\n#eval IO.println "{sentinel}"\n{axiom_checks}\n'
    )

    with tempfile.NamedTemporaryFile(
        mode="w", suffix=".lean", dir=str(LEAN_PROJECT), delete=False, encoding="utf-8"
    ) as tf:
        tf.write(wrapper)
        tmp_path = Path(tf.name)

    try:
        use_lake = bool(lake_exe) and (LEAN_PROJECT / ".lake").exists()
        lean_flags = ["-Dlinter.unusedVariables=true", "-DwarningAsError=true"]
        cmd = (
            [lake_exe, "env", "lean", *lean_flags, str(tmp_path)]
            if use_lake
            else [lean_exe, *lean_flags, str(tmp_path)]
        )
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

    sentinel_idx = out.rfind(sentinel)
    if sentinel_idx == -1:
        raise RuntimeError(f"Missing verification sentinel in Lean output for {lean_path.name}:\n{out}")
    axiom_section = out[sentinel_idx + len(sentinel) :]

    # Parse `#print axioms <thm>` for every verified theorem
    primary_axioms: list[str] = []
    for thm in theorems:
        axioms: list[str] = []
        if f"'{thm}' does not depend on any axioms" in axiom_section:
            axioms = []
        else:
            m = re.search(rf"'{re.escape(thm)}'\s+depends on axioms:\s*\[([^\]]*)\]", axiom_section)
            if not m:
                raise RuntimeError(f"Could not parse `#print axioms {thm}` output:\n{axiom_section}")
            axioms = [a.strip() for a in m.group(1).split(",") if a.strip()]

        disallowed = sorted(set(axioms) - ALLOWED_AXIOMS)
        if disallowed:
            raise RuntimeError(f"Disallowed axioms in {thm}: {disallowed}")
        if thm == primary_thm:
            primary_axioms = axioms

    return {
        "engine": engine,
        "theoremName": primary_thm,
        "axioms": primary_axioms,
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
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", dir=str(json_path.parent), suffix=".tmp", delete=False, encoding="utf-8"
        ) as tf:
            tf.write(payload)
            tmp_path = Path(tf.name)
        os.replace(tmp_path, json_path)
    except Exception:
        if tmp_path is not None:
            try:
                tmp_path.unlink()
            except OSError:
                pass
        raise


def _check_static_lean_gates(label: str, source: str, errors: list[str]) -> None:
    stripped = strip_lean_comments(source)
    for pat_label, pat in BANNED_PATTERNS:
        if pat.search(stripped):
            errors.append(f"{label}: contains banned construct ({pat_label})")


def check_receipts() -> int:
    """Verify every embedded JSON verification receipt matches Generated/<id>.lean and passes static gates."""
    errors: list[str] = []
    checked = 0
    referenced_files: set[Path] = set()
    resolved_gen = GENERATED_DIR.resolve()

    json_sources: list[tuple[Path, str]] = [
        *((p, "exercises") for p in sorted((ROOT / "content").glob("*/exercises/*.json"))),
        *((p, "bosses") for p in sorted((ROOT / "content").glob("*/bosses.json"))),
    ]

    for json_file, list_key in json_sources:
        data = json.loads(json_file.read_text(encoding="utf-8"))
        for item in data.get(list_key, []):
            ver = item.get("verification")
            if not isinstance(ver, dict):
                continue
            checked += 1
            item_id = str(item.get("id", "<missing>"))
            rel_label = f"{json_file.relative_to(ROOT)}#{item_id}"

            if not re.match(r"^[A-Za-z0-9_-]+$", item_id):
                errors.append(f"{rel_label}: unsafe item id for Lean receipt filename")
                continue

            lean_file = (GENERATED_DIR / f"{item_id}.lean").resolve()
            if resolved_gen not in lean_file.parents:
                errors.append(f"{rel_label}: resolved Lean path escapes Generated/")
                continue
            referenced_files.add(lean_file)

            if not lean_file.exists():
                errors.append(f"{rel_label}: missing {lean_file.relative_to(ROOT)}")
                continue

            disk_src = lean_file.read_text(encoding="utf-8").strip()
            json_src = str(ver.get("leanSource", "")).strip()
            if disk_src != json_src:
                errors.append(f"{rel_label}: verification.leanSource drifted from {lean_file.name}")

            thm_name = str(ver.get("theoremName", ""))
            if not VALID_THM_RE.match(thm_name):
                errors.append(f"{rel_label}: invalid verification.theoremName {thm_name!r}")

            axioms = ver.get("axioms")
            if not isinstance(axioms, list) or not set(axioms).issubset(ALLOWED_AXIOMS):
                errors.append(f"{rel_label}: disallowed verification.axioms {axioms!r}")

            _check_static_lean_gates(rel_label, disk_src, errors)

    # Detect orphaned `.lean` files on disk not referenced by any JSON receipt
    if GENERATED_DIR.exists():
        for disk_file in sorted(GENERATED_DIR.glob("*.lean")):
            if disk_file.resolve() not in referenced_files:
                errors.append(
                    f"{disk_file.relative_to(ROOT)}: orphaned Lean file not attached to any exercise or boss receipt"
                )

    if errors:
        print(f"[FAIL] {len(errors)} Lean receipt error(s):", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1
    print(f"[OK] Checked {checked} embedded Lean receipt(s) against Generated/*.lean with 0 drift")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--file", type=Path, help="Path to a .lean proof file to verify")
    ap.add_argument("--theorem", help="Exact Lean theorem name (auto-detected if omitted)")
    ap.add_argument("--attach", type=Path, help="Exercise or bosses JSON file to attach receipt into")
    ap.add_argument("--id", help="Exercise or boss id inside --attach JSON")
    ap.add_argument("--check-all", action="store_true", help="Verify all .lean files in Generated/")
    ap.add_argument("--check-receipts", action="store_true", help="Diff JSON receipts against Generated/*.lean")
    args = ap.parse_args()

    exit_code = 0
    if args.check_receipts:
        rc = check_receipts()
        if rc != 0:
            exit_code = rc
        if not args.check_all and not args.file:
            return exit_code

    if args.check_all:
        files = sorted(GENERATED_DIR.glob("*.lean"))
        if not files:
            print("[OK] No .lean files in factory/lean_project/Generated/ yet")
            return exit_code
        failures: list[str] = []
        for p in files:
            try:
                r = verify_lean_file(p)
                print(f"[OK] {p.name}: {r['theoremName']} (axioms={r['axioms'] or 'none'}, {r['engine']})")
            except Exception as exc:
                failures.append(f"{p.name}: {exc}")
                print(f"[FAIL] {p.name}: {exc}", file=sys.stderr)
        if failures:
            print(f"\n[FAIL] {len(failures)}/{len(files)} Lean proof(s) failed verification.", file=sys.stderr)
            return 1
        return exit_code

    if not args.file:
        ap.error("Provide --file, --check-all, or --check-receipts")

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
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
