"""Shared helpers for the Trivial content pipeline.

Course content lives in ``content/<course>/`` as small JSON files (one per chapter
stage plus one for bosses). Vite imports them directly via ``src/data/courses.ts``,
and ``tools/validate.py`` validates them statically in milliseconds.

Layout::

    content/
      courses.json                  # ordered list of course folder names
      <course>/
        course.json                 # course metadata + ordered stage file list
        stages/NN-chK.json          # stage meta + cards + recipes + nearMisses
        bosses.json                 # auxiliaryCards + bosses
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "content"

LOCALES = ("de", "en", "fr", "it")

STAGE_META_KEYS = ("id", "key", "chapterPrefixes", "shortTitle", "label")
COURSE_META_KEYS = ("courseId", "defaultLocale", "shortLabel", "title", "subtitle", "chapters")


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def course_names() -> list[str]:
    return list(read_json(CONTENT_DIR / "courses.json"))


def _confine_path(base: Path, target: Path) -> Path:
    resolved_base = base.resolve()
    resolved_target = target.resolve()
    if resolved_target != resolved_base and resolved_base not in resolved_target.parents:
        raise ValueError(f"Path {target!r} escapes base directory {base!r}")
    return resolved_target


def course_dir(name: str) -> Path:
    if not name or "/" in name or "\\" in name or name in (".", ".."):
        raise ValueError(f"Invalid course folder name: {name!r}")
    return _confine_path(CONTENT_DIR, CONTENT_DIR / name)


def load_course_files(name: str) -> dict[str, Any]:
    """Load the raw (unassembled) files of one course.

    Returns ``{"meta": course.json, "stages": [(fn, stage), ...], "bosses": bosses.json, "exercises": [(fn, ex_file), ...]}``.
    """
    cdir = course_dir(name)
    meta = read_json(cdir / "course.json")
    stages = [(fn, read_json(cdir / "stages" / fn)) for fn in meta["stageFiles"]]
    bosses = read_json(cdir / "bosses.json")
    ex_dir = cdir / "exercises"
    exercises: list[tuple[str, dict[str, Any]]] = []
    if ex_dir.exists():
        for fn in meta["stageFiles"]:
            p = ex_dir / fn
            if p.exists():
                exercises.append((fn, read_json(p)))
    ce_path = cdir / "counterexamples.json"
    counterexamples = read_json(ce_path) if ce_path.exists() else {"counterexamples": []}
    return {
        "meta": meta,
        "stages": stages,
        "bosses": bosses,
        "exercises": exercises,
        "counterexamples": counterexamples,
    }


def assemble_course(files: dict[str, Any]) -> dict[str, Any]:
    """Assemble raw course files into a ``CourseData`` dict (same shape the app expects)."""
    meta = files["meta"]
    course: dict[str, Any] = {k: meta[k] for k in COURSE_META_KEYS}
    course["chapterStages"] = []
    cards: list[dict[str, Any]] = []
    recipes: list[dict[str, Any]] = []
    near_misses: list[dict[str, Any]] = []
    for _fn, st in files["stages"]:
        stage = {k: st[k] for k in STAGE_META_KEYS}
        stage["starterCardIds"] = [c["id"] for c in st["cards"] if c.get("isStarter")]
        stage["theoremIds"] = [
            c["id"] for c in st["cards"] if not c.get("isStarter") and c.get("category") == "theorem"
        ]
        course["chapterStages"].append(stage)
        cards.extend(st["cards"])
        recipes.extend(st.get("recipes", []))
        near_misses.extend(st.get("nearMisses", []))
    cards.extend(files["bosses"].get("auxiliaryCards", []))
    course["cards"] = cards
    course["recipes"] = recipes
    course["nearMisses"] = near_misses
    course["bosses"] = files["bosses"].get("bosses", [])
    exercises: list[dict[str, Any]] = []
    for _fn, ex_file in files.get("exercises", []):
        exercises.extend(ex_file.get("exercises", []))
    course["exercises"] = exercises
    course["counterexampleDrills"] = files.get("counterexamples", {}).get("counterexamples", [])
    return course


def load_course(name: str) -> dict[str, Any]:
    return assemble_course(load_course_files(name))


def pair_key(a: str, b: str) -> tuple[str, str]:
    return (a, b) if a <= b else (b, a)


def chapter_number(stage_key: str) -> str | None:
    """'Ch. 3' -> '3'."""
    m = re.search(r"(\d+)", stage_key or "")
    return m.group(1) if m else None


def statement_catalog_section(meta: dict[str, Any], stage_key: str) -> str:
    """Return the ``## Chapter N`` section of the course's statement catalog markdown."""
    catalog = meta.get("statementCatalog")
    num = chapter_number(stage_key)
    if not catalog or not num:
        return ""
    path = _confine_path(ROOT, ROOT / catalog)
    if not path.exists():
        return ""
    text = path.read_text(encoding="utf-8")
    m = re.search(rf"^## Chapter {re.escape(num)}\b.*?(?=^## |\Z)", text, re.M | re.S)
    return m.group(0).strip() if m else ""
