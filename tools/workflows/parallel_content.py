"""Dynamic parallel workflow for authoring or translating Trivial chapters.

Run via the ``run_workflow`` tool with ``ScriptPath`` pointing to this file:

  Args:
    course: str           # e.g. "analysis1" or "linalg1"
    mode: "translate" | "expand"
    stages: list[str]     # optional subset of stage filenames, e.g. ["01-ch1.json"]
    model: str            # optional agent tier (default: "flash" for translate, "inherit" for expand)

Why this is fast:
  Each chapter lives in its own small JSON file under ``content/<course>/stages/``.
  This workflow fans out one agent per stage file in parallel so every agent only
  reads/writes a single 3-35 KB file, then runs ``tools/validate.py`` and
  ``tools/build.py`` to re-bundle ``index.html``.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
course = args.get("course", "analysis1")
mode = args.get("mode", "translate")
stage_filter = set(args.get("stages") or [])
model = args.get("model") or ("flash" if mode == "translate" else "inherit")

course_dir = ROOT / "content" / course
meta = json.loads((course_dir / "course.json").read_text(encoding="utf-8"))
stage_files = [fn for fn in meta["stageFiles"] if not stage_filter or fn in stage_filter]

if not stage_files:
    raise ValueError(f"No matching stage files for course={course!r}, filter={stage_filter!r}")


def _available_prior_ids(target_fn: str) -> list[str]:
    """Card IDs unlocked in stages strictly before ``target_fn``."""
    ids: list[str] = []
    for fn in meta["stageFiles"]:
        if fn == target_fn:
            break
        st = json.loads((course_dir / "stages" / fn).read_text(encoding="utf-8"))
        ids.extend(c["id"] for c in st.get("cards", []))
    return ids


def _catalog_chapter(stage_key: str) -> str:
    cat = meta.get("statementCatalog")
    m_num = re.search(r"(\d+)", stage_key or "")
    if not cat or not m_num:
        return ""
    p = ROOT / cat
    if not p.exists():
        return ""
    text = p.read_text(encoding="utf-8")
    m = re.search(rf"^## Chapter {re.escape(m_num.group(1))}\b.*?(?=^## |\Z)", text, re.M | re.S)
    return m.group(0).strip() if m else ""


RESULT_SCHEMA = {
    "type": "object",
    "properties": {
        "stage": {"type": "string"},
        "updated": {"type": "integer"},
        "notes": {"type": "string"},
    },
    "required": ["stage", "updated", "notes"],
}

phase(f"{mode.title()} {course} ({len(stage_files)} stages in parallel)")
log(f"Course: {course} | Mode: {mode} | Model: {model} | Stages: {stage_files}")


def _make_stage_agent(fn: str):
    stage_path = course_dir / "stages" / fn
    st = json.loads(stage_path.read_text(encoding="utf-8"))

    if mode == "translate":
        prompt = f"""Translate missing EN, FR, and IT entries in {stage_path}.

Rules:
- Read {stage_path}.
- For every card in `cards` whose `text` is missing `en`, `fr`, or `it`, add accurate university-level math translations (`title`, `shortDesc`, `intuition`) preserving all LaTeX formulas and professor notation verbatim.
- For every recipe in `recipes` whose `reactionExplanation` is missing `en`, `fr`, or `it`, add all missing locales.
- Do NOT modify existing `de` text, card IDs, inputs, or `formulaLatex`.
- Never use Eszett (ß/ẞ). Keep JSON valid with 2-space indent and UTF-8.
- Edit ONLY {stage_path}. Return stage filename, count of items updated, and a brief note."""
        return agent(prompt, schema=RESULT_SCHEMA, role=f"Translate {fn}", model=model)

    if mode == "expand":
        prior_ids = _available_prior_ids(fn)
        catalog_slice = _catalog_chapter(st.get("key", ""))
        prompt = f"""Expand or refine German (`de`) curriculum cards and recipes in {stage_path}.

Stage: {st.get('key')} ({st.get('id')})
Prior-stage card IDs available as recipe inputs: {json.dumps(prior_ids)}

Statement catalog for this chapter:
{catalog_slice}

Rules:
- Edit ONLY {stage_path}. Author original intuition/explanations (no verbatim PDF prose).
- Every theorem card must have `isStarter: false`, `category: "theorem"`, and a 2-input recipe using only cards from prior stages or this stage (no cycles, no forward-stage inputs, no self-combinations).
- Follow Swiss German orthography (use `ss`, never `ß`) and the course's exact LaTeX notation.
- Keep `en`/`fr` optional during German authoring; translate in a separate `mode="translate"` pass.
- Return stage filename, count of items updated, and a brief note."""
        return agent(prompt, schema=RESULT_SCHEMA, role=f"Expand {fn}", model=model)

    raise ValueError(f"Unsupported mode: {mode!r}")


results = await parallel(stage_files, _make_stage_agent)
for r in results:
    log(f"  {r['stage']}: updated={r['updated']} — {r['notes']}")

phase("Validate & Bundle")
for cmd in (
    [sys.executable, str(ROOT / "tools" / "validate.py"), "--stats"],
    [sys.executable, str(ROOT / "tools" / "build.py")],
):
    proc = subprocess.run(
        cmd,
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=300,
    )
    if proc.stdout.strip():
        log(proc.stdout.strip())
    if proc.stderr.strip():
        log(proc.stderr.strip())
    if proc.returncode != 0:
        raise RuntimeError(f"Command failed ({proc.returncode}): {' '.join(cmd)}\n{proc.stderr}")
