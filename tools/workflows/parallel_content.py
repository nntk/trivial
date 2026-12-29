"""Dynamic parallel workflow for authoring canonical DE chapters or translating locale overlays.

Run via the ``run_workflow`` tool with ``ScriptPath`` pointing to this file:

  Args:
    course: str             # e.g. "analysis1" or "linalg1"
    mode: "translate" | "expand"
    locales: list[str]      # optional subset for translate (default: ["en", "fr", "it"])
    stages: list[str]       # optional subset of stage filenames, e.g. ["01-ch1.json"]
    targets: list[str]      # optional relative paths for translate, e.g. ["stages/01-ch1.json", "exercises/01-ch1.json", "bosses.json"]
    model: str              # optional agent tier (default: "flash" for translate, "inherit" for expand)

Delegates all curriculum loading, overlay diffing, validation, and bundling to
Node.js 22 TypeScript tooling (``node tools/catalog.ts``, ``npm run build``) so
there is zero duplicated Python loader logic.
"""

import json
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()


def _node_env() -> tuple[str, str, dict[str, str]]:
    env = dict(os.environ)
    local_node = ROOT / ".tools" / "node"
    if local_node.exists():
        env["PATH"] = str(local_node) + os.pathsep + env.get("PATH", "")
    node_exe = str(local_node / ("node.exe" if os.name == "nt" else "node"))
    if not Path(node_exe).exists():
        node_exe = shutil.which("node", path=env["PATH"]) or "node"
    npm_exe = str(local_node / ("npm.cmd" if os.name == "nt" else "npm"))
    if not Path(npm_exe).exists():
        npm_exe = shutil.which("npm", path=env["PATH"]) or "npm"
    return node_exe, npm_exe, env


NODE_EXE, NPM_EXE, NODE_ENV = _node_env()
ALLOWED_LOCALES = ("en", "fr", "it")

course = args.get("course", "analysis1")
mode = args.get("mode", "translate")
req_locales = [loc for loc in (args.get("locales") or list(ALLOWED_LOCALES)) if loc in ALLOWED_LOCALES]
stage_filter = set(args.get("stages") or [])
target_filter = set(args.get("targets") or [])
model = args.get("model") or ("flash" if mode == "translate" else "inherit")

if not isinstance(course, str) or not course or "/" in course or "\\" in course or course in (".", ".."):
    raise ValueError(f"Invalid course name: {course!r}")
content_root = (ROOT / "content").resolve()
course_dir = (content_root / course).resolve()
if content_root not in course_dir.parents:
    raise ValueError(f"Course path escapes content/: {course!r}")
meta = json.loads((course_dir / "course.json").read_text(encoding="utf-8"))
notation_hint = meta.get("notationHint", "")

RESULT_SCHEMA = {
    "type": "object",
    "properties": {
        "target": {"type": "string"},
        "updated": {"type": "integer"},
        "notes": {"type": "string"},
    },
    "required": ["target", "updated", "notes"],
}


def _available_prior_ids(target_fn: str) -> list[str]:
    ids: list[str] = []
    for fn in meta["stageFiles"]:
        if fn == target_fn:
            break
        st = json.loads((course_dir / "stages" / fn).read_text(encoding="utf-8"))
        ids.extend(c["id"] for c in st.get("cards", []))
    return ids


if mode == "translate":
    if stage_filter and not target_filter:
        target_filter = {f"stages/{fn}" for fn in stage_filter} | {f"exercises/{fn}" for fn in stage_filter}

    proc = subprocess.run(
        [NODE_EXE, str(ROOT / "tools" / "catalog.ts"), "--course", course, "--json-missing"],
        cwd=str(ROOT),
        env=NODE_ENV,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=60,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"catalog.ts failed ({proc.returncode}):\n{proc.stderr}")

    missing_data = json.loads(proc.stdout).get(course, [])
    jobs = [
        (item["locale"], item["relPath"], item["missing"])
        for item in missing_data
        if item["locale"] in req_locales and (not target_filter or item["relPath"] in target_filter)
    ]

    if not jobs:
        log(f"[{course}] Nothing to translate — 100% coverage across {req_locales} for selected files.")
    else:
        phase(f"Translate {course} ({len(jobs)} locale overlay file(s) in parallel)")
        log(f"Course: {course} | Model: {model} | Jobs: {[(loc, rp, len(m)) for loc, rp, m in jobs]}")

        def _make_translate_agent(job: tuple[str, str, list[str]]):
            loc, rel_path, missing_paths = job
            src_path = course_dir / rel_path
            dst_path = course_dir / "locales" / loc / rel_path
            prompt = f"""Complete missing `{loc}` translations in overlay file {dst_path} from canonical German source {src_path}.

Course notation rule: {notation_hint}
Missing `{loc}` field paths ({len(missing_paths)}):
{json.dumps(missing_paths, ensure_ascii=False, indent=2)}

Rules:
- Read {src_path} (canonical `de` source) and {dst_path} (if it already exists; create it if missing).
- Read `.agents/skills/curriculum-authoring/references/schemas-and-notation.md` for the exact ID-keyed overlay JSON structure (entities keyed by `id`, `chapters` by `key`, `nearMisses` by sorted `"<a>+<b>"`, and `hints`/`checklist` as plain `string[]` of identical length).
- Preserve every existing valid `{loc}` translation in {dst_path} and add accurate university-level `{loc}` math translations for all missing fields, keeping all LaTeX formulas, `{{{{blank_id}}}}` template placeholders, and professor notation verbatim.
- Never use Eszett (ß/ẞ); use `ss`. Format JSON with 2-space indent and UTF-8.
- Write ONLY {dst_path} — NEVER modify {src_path}.
- Return target `{loc}/{rel_path}`, count of fields translated, and a brief note."""
            return agent(prompt, schema=RESULT_SCHEMA, role=f"Translate {loc}:{rel_path}", model=model)

        results = await parallel(jobs, _make_translate_agent)
        for r in results:
            log(f"  {r['target']}: updated={r['updated']} — {r['notes']}")

elif mode == "expand":
    stage_files = [fn for fn in meta["stageFiles"] if not stage_filter or fn in stage_filter]
    if not stage_files:
        raise ValueError(f"No matching stage files for course={course!r}, filter={stage_filter!r}")

    phase(f"Expand {course} ({len(stage_files)} canonical DE stages in parallel)")
    log(f"Course: {course} | Mode: expand | Model: {model} | Stages: {stage_files}")

    def _make_expand_agent(fn: str):
        stage_path = course_dir / "stages" / fn
        st = json.loads(stage_path.read_text(encoding="utf-8"))
        prior_ids = _available_prior_ids(fn)
        prompt = f"""Expand or refine canonical German (`de`) curriculum cards and recipes in {stage_path}.

Stage: {st.get('key')} ({st.get('id')})
Course notation rule: {notation_hint}
Prior-stage card IDs available as recipe inputs: {json.dumps(prior_ids)}

Rules:
- Read `.agents/skills/curriculum-authoring/references/schemas-and-notation.md` and {stage_path}.
- Edit ONLY {stage_path}. Author original clean-room German intuition and explanations.
- Keep canonical files strictly `de`-only (`{{"de": "..."}}`); NEVER add `en`, `fr`, or `it` keys inside {stage_path} (translations are added separately via `mode="translate"` into `locales/<loc>/`).
- Every theorem card must have `isStarter: false`, `category: "theorem"`, and a 2-input recipe using only cards from prior stages or this stage (no cycles, no forward-stage inputs, no self-combinations).
- Follow Swiss German orthography (`ss`, never `ß`) and exact course LaTeX notation.
- Return target `stages/{fn}`, count of items updated, and a brief note."""
        return agent(prompt, schema=RESULT_SCHEMA, role=f"Expand {fn}", model=model)

    results = await parallel(stage_files, _make_expand_agent)
    for r in results:
        log(f"  {r['target']}: updated={r['updated']} — {r['notes']}")

else:
    raise ValueError(f"Unsupported mode: {mode!r}")

phase("Validate & Build")
for cmd in (
    [NPM_EXE, "run", "validate:stats"],
    [NPM_EXE, "run", "build"],
):
    proc = subprocess.run(
        cmd,
        cwd=str(ROOT),
        env=NODE_ENV,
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
