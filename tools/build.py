"""Thin Python wrapper around the Vite single-file build pipeline.

Delegates to the project-local portable Node.js in ``.tools/node/`` (falling
back to ``npm`` on PATH) and runs ``tools/validate.py`` via ``sys.executable``
so builds work identically on Windows and Linux (even without ``python`` on PATH).
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys

try:
    from .trivial_content import ROOT
except ImportError:
    from trivial_content import ROOT


def _find_npm() -> tuple[str, dict[str, str]]:
    env = dict(os.environ)
    local_node = ROOT / ".tools" / "node"
    local_npm = local_node / ("npm.cmd" if os.name == "nt" else "npm")
    if local_npm.exists():
        env["PATH"] = str(local_node) + os.pathsep + env.get("PATH", "")
        return str(local_npm), env
    sys_npm = shutil.which("npm")
    if sys_npm:
        return sys_npm, env
    raise RuntimeError("Neither .tools/node/npm nor system npm was found.")


def _run_step(cmd: list[str], env: dict[str, str], timeout: int = 300) -> int:
    try:
        proc = subprocess.run(cmd, cwd=str(ROOT), env=env, timeout=timeout)
        return proc.returncode
    except subprocess.TimeoutExpired:
        print(f"[FAIL] Command timed out after {timeout}s: {' '.join(cmd)}", file=sys.stderr)
        return 124


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--fast", action="store_true", help="Skip validate & tsc, run only `vite build`")
    args = ap.parse_args()
    npm, env = _find_npm()

    if not args.fast:
        rc = _run_step([sys.executable, str(ROOT / "tools" / "validate.py")], env, timeout=120)
        if rc != 0:
            return rc
        rc = _run_step([npm, "run", "typecheck"], env, timeout=180)
        if rc != 0:
            return rc

    return _run_step([npm, "run", "build:fast"], env, timeout=300)


if __name__ == "__main__":
    sys.exit(main())
