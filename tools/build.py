"""Thin Python wrapper around the Vite single-file build pipeline.

Delegates to the project-local portable Node.js in ``.tools/node/`` (falling
back to ``npm`` on PATH) so ``python tools/build.py`` and ``tools\\npm.cmd run build``
execute the exact same validation -> tsc -> Vite single-file pipeline.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys

from pathlib import Path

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


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--fast", action="store_true", help="Skip validate & tsc, run only `vite build`")
    args = ap.parse_args()
    npm, env = _find_npm()
    script = "build:fast" if args.fast else "build"
    proc = subprocess.run([npm, "run", script], cwd=str(ROOT), env=env, timeout=300)
    return proc.returncode


if __name__ == "__main__":
    sys.exit(main())
