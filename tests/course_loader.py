"""Read-only parser and opaque-box helpers for Trivial index.html and companion docs."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

WORKSPACE_ROOT = Path(r"D:\wengm\Documents\workspace\Trivial")
INDEX_HTML_PATH = WORKSPACE_ROOT / "index.html"
ANALYSIS1_MD_PATH = WORKSPACE_ROOT / "ANALYSIS1_STATEMENTS.md"
LINALG1_MD_PATH = WORKSPACE_ROOT / "LINALG1_STATEMENTS.md"
CURRICULUM_AUDIT_PATH = WORKSPACE_ROOT / "CURRICULUM_AUDIT.md"
VERIFY_TRIVIAL_PATH = Path(
    r"C:\Users\wengm\.gemini\antigravity-cli\brain\5a8160a2-7c12-4e67-80b7-c105ddd99a61\scratch\verify_trivial.py"
)

# Authoritative 1-to-1 PDF statement partitions (derived from ORIGINAL_REQUEST.md & companion inventories)
ANA1_CHAPTER_TOTALS: dict[int, int] = {
    1: 12,
    2: 32,
    3: 25,
    4: 22,
    5: 23,
    6: 7,
    7: 35,
    8: 16,
}

ANA1_DEF_NUMS: set[str] = {
    # Ch. 1 (9)
    "1.2", "1.3", "1.5", "1.6", "1.7", "1.8", "1.10", "1.11", "1.12",
    # Ch. 2 (9)
    "2.1", "2.6", "2.7", "2.9", "2.19", "2.20", "2.27", "2.30", "2.32",
    # Ch. 3 (10)
    "3.1", "3.3", "3.10", "3.12", "3.14", "3.16", "3.18", "3.22", "3.24", "3.25",
    # Ch. 4 (4)
    "4.1", "4.6", "4.9", "4.20",
    # Ch. 5 (7)
    "5.1", "5.6", "5.8", "5.12", "5.14", "5.19", "5.21",
    # Ch. 6 (1)
    "6.7",
    # Ch. 7 (4)
    "7.1", "7.18", "7.22", "7.32",
    # Ch. 8 (2)
    "8.2", "8.14",
}

ANA1_ALL_NUMS: set[str] = {
    f"{ch}.{k}"
    for ch, max_n in ANA1_CHAPTER_TOTALS.items()
    for k in range(1, max_n + 1)
}
ANA1_STMT_NUMS: set[str] = ANA1_ALL_NUMS - ANA1_DEF_NUMS

LA1_CHAPTER_RESULT_TOTALS: dict[int, int] = {1: 18, 2: 17, 3: 14, 4: 10}
LA1_RESULT_NUMS: set[str] = {
    f"{ch}.{k}"
    for ch, max_n in LA1_CHAPTER_RESULT_TOTALS.items()
    for k in range(1, max_n + 1)
} | {"B.1"}

LA1_DEF_COUNTS_BY_CHAPTER: dict[int, int] = {1: 18, 2: 18, 3: 9, 4: 8}


def read_index_html(path: Path = INDEX_HTML_PATH) -> str:
    return Path(path).read_text(encoding="utf-8")


def extract_babel_script(html: str) -> str:
    m = re.search(
        r'<script\s+type="text/babel"\s+data-presets="tsx">([\s\S]*?)</script>',
        html,
    )
    if not m:
        raise ValueError("Could not locate <script type='text/babel' data-presets='tsx'> block")
    return m.group(1)


def _mask_comments_and_strings(code: str) -> str:
    """Return a copy of `code` with comments and string literals replaced by spaces (preserving indices)."""
    chars = list(code)
    i = 0
    n = len(code)
    in_str: str | None = None
    in_line_comment = False
    in_block_comment = False
    while i < n:
        ch = code[i]
        nxt = code[i + 1] if i + 1 < n else ""
        if ch == "\n":
            in_line_comment = False
            i += 1
            continue
        if in_line_comment:
            chars[i] = " "
            i += 1
            continue
        if in_block_comment:
            chars[i] = " "
            if ch == "*" and nxt == "/":
                chars[i + 1] = " "
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue
        if in_str:
            chars[i] = " "
            if ch == "\\" and i + 1 < n:
                if code[i + 1] != "\n":
                    chars[i + 1] = " "
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch == "/" and nxt == "/":
            chars[i] = " "
            chars[i + 1] = " "
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            chars[i] = " "
            chars[i + 1] = " "
            in_block_comment = True
            i += 2
            continue
        if ch in ("'", '"', "`"):
            chars[i] = " "
            in_str = ch
            i += 1
            continue
        i += 1
    return "".join(chars)


def extract_const_block(code: str, name: str) -> str:
    """Extract `const <name>: ... = { ... }` respecting strings and `//` or `/* */` comments."""
    masked = _mask_comments_and_strings(code)
    m = re.search(rf"\bconst\s+{re.escape(name)}\s*:[^=]+=\s*\{{", masked)
    if not m:
        raise ValueError(f"Missing const {name} declaration")
    start = m.end() - 1
    depth = 0
    i = start
    n = len(code)
    in_str: str | None = None
    in_line_comment = False
    in_block_comment = False
    while i < n:
        ch = code[i]
        nxt = code[i + 1] if i + 1 < n else ""
        if ch == "\n":
            in_line_comment = False
            i += 1
            continue
        if in_line_comment:
            i += 1
            continue
        if in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue
        if in_str:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block_comment = True
            i += 2
            continue
        if ch in ("'", '"', "`"):
            in_str = ch
            i += 1
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return code[start : i + 1]
        i += 1
    raise ValueError(f"Unclosed brace in const {name}")


def find_disallowed_ts_data_syntax(js_str: str) -> list[str]:
    """Verify a TS data block uses no template literals (`...`) or /* */ block comments outside strings."""
    issues: list[str] = []
    i = 0
    n = len(js_str)
    in_str: str | None = None
    in_line_comment = False
    line = 1
    while i < n:
        ch = js_str[i]
        nxt = js_str[i + 1] if i + 1 < n else ""
        if ch == "\n":
            line += 1
            in_line_comment = False
            i += 1
            continue
        if in_line_comment:
            i += 1
            continue
        if in_str:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            issues.append(f"Line {line}: Disallowed block comment /* ... */ in data literal")
            i += 2
            continue
        if ch == "`":
            issues.append(f"Line {line}: Disallowed backtick template literal in data literal")
            in_str = "`"
            i += 1
            continue
        if ch in ("'", '"'):
            in_str = ch
            i += 1
            continue
        i += 1
    return issues


def parse_ts_object_literal(js_str: str, check_duplicate_keys: bool = False) -> Any:
    """String-aware TS object-literal lexer -> json.loads.

    Never applies regex key-quoting or comma-stripping inside string literals,
    preserving LaTeX expressions such as `\\{A : A \\subset M\\}`.
    """
    out: list[str] = []
    code_buf: list[str] = []
    i = 0
    n = len(js_str)

    def flush_code() -> None:
        if not code_buf:
            return
        chunk = "".join(code_buf)
        code_buf.clear()
        chunk = re.sub(r"([{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:", r'\1"\2":', chunk)
        chunk = re.sub(r",\s*([}\]])", r"\1", chunk)
        out.append(chunk)

    while i < n:
        ch = js_str[i]
        nxt = js_str[i + 1] if i + 1 < n else ""
        if ch == "/" and nxt == "/":
            while i < n and js_str[i] != "\n":
                i += 1
            continue
        if ch == "/" and nxt == "*":
            i += 2
            while i + 1 < n and not (js_str[i] == "*" and js_str[i + 1] == "/"):
                i += 1
            i += 2
            continue
        if ch == "'":
            flush_code()
            i += 1
            buf = ['"']
            while i < n:
                c = js_str[i]
                if c == "\\" and i + 1 < n:
                    esc = js_str[i + 1]
                    if esc == "'":
                        buf.append("'")
                    elif esc == '"':
                        buf.append('\\"')
                    elif esc in ('\\', "/", "b", "f", "n", "r", "t", "u"):
                        buf.append("\\" + esc)
                    else:
                        # In JS, non-special escaped chars represent the literal char
                        buf.append(esc)
                    i += 2
                    continue
                if c == "'":
                    i += 1
                    break
                if c == '"':
                    buf.append('\\"')
                elif c == "\n":
                    buf.append("\\n")
                elif c == "\r":
                    buf.append("\\r")
                elif c == "\t":
                    buf.append("\\t")
                else:
                    buf.append(c)
                i += 1
            buf.append('"')
            out.append("".join(buf))
            continue
        if ch == '"':
            flush_code()
            buf = ['"']
            i += 1
            while i < n:
                c = js_str[i]
                if c == "\\" and i + 1 < n:
                    esc = js_str[i + 1]
                    if esc == "'":
                        buf.append("'")
                    elif esc in ('"', "\\", "/", "b", "f", "n", "r", "t", "u"):
                        buf.append("\\" + esc)
                    else:
                        buf.append(esc)
                    i += 2
                    continue
                if c == '"':
                    i += 1
                    break
                if c == "\n":
                    buf.append("\\n")
                elif c == "\r":
                    buf.append("\\r")
                elif c == "\t":
                    buf.append("\\t")
                else:
                    buf.append(c)
                i += 1
            buf.append('"')
            out.append("".join(buf))
            continue
        code_buf.append(ch)
        i += 1

    flush_code()
    json_str = "".join(out)

    if check_duplicate_keys:
        def _reject_dups(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
            d: dict[str, Any] = {}
            for k, v in pairs:
                if k in d:
                    raise ValueError(f"Duplicate key detected: {k!r}")
                d[k] = v
            return d

        return json.loads(json_str, object_pairs_hook=_reject_dups)
    return json.loads(json_str)


def _load_modular_content_data(html: str) -> dict[str, Any]:
    """Load UI_TEXT and courses directly from modular src/i18n/ and content/ JSON files."""
    import sys as _sys

    tools_dir = str(WORKSPACE_ROOT / "tools")
    if tools_dir not in _sys.path:
        _sys.path.insert(0, tools_dir)
    from trivial_content import LOCALES, load_course, read_json

    ui_text = {loc: read_json(WORKSPACE_ROOT / "src" / "i18n" / f"{loc}.json") for loc in LOCALES}
    analysis1 = load_course("analysis1")
    linalg1 = load_course("linalg1")
    return {
        "html": html,
        "script": "",
        "raw_blocks": {
            "UI_TEXT": json.dumps(ui_text, ensure_ascii=False, indent=2),
            "ANALYSIS1_COURSE": json.dumps(analysis1, ensure_ascii=False, indent=2),
            "LINALG1_COURSE": json.dumps(linalg1, ensure_ascii=False, indent=2),
        },
        "ui_text": ui_text,
        "analysis1": analysis1,
        "linalg1": linalg1,
    }


def load_index_data(html_path: Path = INDEX_HTML_PATH) -> dict[str, Any]:
    html = read_index_html(html_path)
    try:
        script = extract_babel_script(html)
    except ValueError:
        return _load_modular_content_data(html)
    ui_raw = extract_const_block(script, "UI_TEXT")
    ana_raw = extract_const_block(script, "ANALYSIS1_COURSE")
    la_raw = extract_const_block(script, "LINALG1_COURSE")
    return {
        "html": html,
        "script": script,
        "raw_blocks": {
            "UI_TEXT": ui_raw,
            "ANALYSIS1_COURSE": ana_raw,
            "LINALG1_COURSE": la_raw,
        },
        "ui_text": parse_ts_object_literal(ui_raw),
        "analysis1": parse_ts_object_literal(ana_raw),
        "linalg1": parse_ts_object_literal(la_raw),
    }


def resolve_localized(mapping: dict[str, str] | None, locale: str) -> str:
    """Resolve localized string using `locale -> 'de' -> 'en' -> 'fr'` fallback."""
    if not isinstance(mapping, dict):
        return ""
    for key in (locale, "de", "en", "fr"):
        val = mapping.get(key)
        if isinstance(val, str) and val.strip():
            return val
    return ""


def resolve_card_text(card: dict[str, Any], locale: str) -> dict[str, str]:
    """Resolve card text object using `locale -> 'de' -> 'en' -> 'fr'` fallback."""
    text_map = card.get("text")
    if not isinstance(text_map, dict):
        return {"title": card.get("id", ""), "shortDesc": "", "intuition": ""}
    for key in (locale, "de", "en", "fr"):
        entry = text_map.get(key)
        if isinstance(entry, dict) and entry.get("title"):
            return {
                "title": str(entry.get("title", "")),
                "shortDesc": str(entry.get("shortDesc", "")),
                "intuition": str(entry.get("intuition", "")),
            }
    return {"title": card.get("id", ""), "shortDesc": "", "intuition": ""}


def check_math_delimiters(text: str) -> list[str]:
    """Check balanced `$$` and `$` delimiters (ignoring escaped `\\$`)."""
    if not isinstance(text, str):
        return []
    issues: list[str] = []
    cleaned = text.replace(r"\$", "")
    if cleaned.count("$$") % 2 != 0:
        issues.append(f"Unbalanced $$ in: {text[:80]}")
    rem = cleaned.replace("$$", "")
    if rem.count("$") % 2 != 0:
        issues.append(f"Unbalanced $ in: {text[:80]}")
    return issues


def check_latex_braces(latex: str) -> list[str]:
    """Check balanced `{` and `}` braces (ignoring escaped `\\{` / `\\}`)."""
    if not isinstance(latex, str):
        return []
    depth = 0
    i = 0
    while i < len(latex):
        if latex[i] == "\\" and i + 1 < len(latex):
            i += 2
            continue
        if latex[i] == "{":
            depth += 1
        elif latex[i] == "}":
            depth -= 1
            if depth < 0:
                return [f"Negative brace depth in: {latex[:80]}"]
        i += 1
    if depth != 0:
        return [f"Unbalanced braces (depth={depth}) in: {latex[:80]}"]
    return []


def check_inline_math_braces(text: str) -> list[str]:
    """Extract `$$...$$` and `$...$` math spans (ignoring escaped `\\$`) and verify brace balance in each."""
    if not isinstance(text, str):
        return []
    issues: list[str] = []
    sentinel = "\x00"
    cleaned = text.replace(r"\$", sentinel)

    def _check_span(span: str) -> None:
        restored = span.replace(sentinel, r"\$")
        issues.extend(check_latex_braces(restored))

    for m in re.finditer(r"\$\$([\s\S]*?)\$\$", cleaned):
        _check_span(m.group(1))
    rem = re.sub(r"\$\$[\s\S]*?\$\$", " ", cleaned)
    for m in re.finditer(r"\$([^$\n]*?)\$", rem):
        _check_span(m.group(1))
    return issues


def _strip_math_spans(text: str) -> str:
    """Remove `$$...$$` and `$...$` math spans (preserving non-math prose)."""
    if not text:
        return ""
    s = text.replace(r"\$", " ")
    s = re.sub(r"\$\$[\s\S]*?\$\$", " ", s)
    s = re.sub(r"\$[^$\n]*?\$", " ", s)
    return s


_SEC_NUM = r"\d+(?:\.\d+)?"
_SEC_SEP = r"(?:\s*(?:[–—-]|/|&|,)\s*)"
_SEC_RANGE = rf"{_SEC_NUM}(?:{_SEC_SEP}{_SEC_NUM})*"
_SECTION_PREFIX_RE = re.compile(
    rf"(?:\b(?:Ch\.|Kap\.|Sec\.|Abschn\.)|§)\s*{_SEC_RANGE}(?:\s*\(\s*{_SEC_RANGE}\s*\))?"
)
_PRIMARY_REF_RE = re.compile(r"(?<![\d.A-Za-z])(?:B\.\d+|[1-9]\d*\.\d+)(?!\.\d|\d)")
_ABBREV_RANGE_RE = re.compile(
    r"(?<![\d.A-Za-z])(?:B\.\d+|[1-9]\d*\.\d+)\s*[–—-]\s*(?:B\.\d+|\d+(?:\.\d+)?)(?!\.\d|\d)"
)
_LABEL_KW = (
    r"(?:Def\.|Definition|Satz|Prop\.|Proposition|Thm\.|Theorem|"
    r"Lem\.|Lemma|Kor\.|Korollar|Cor\.|Corollary|Axiom)"
)
_XREF_PREFIX = (
    r"\b(?:(?:folgt(?:\s+\w+){0,2}\s+aus|voraussetzung\w*\s+aus|bedingungen\s+aus|"
    r"aus|nach|mit(?:\s+Hilfe)?(?:\s+von)?|mittels|via|durch|wegen|"
    r"aufgrund(?:\s+von)?|gemäss|entsprechend|siehe(?:\s+auch)?|"
    r"analog\s+zu|ähnlich\s+wie|verallgemeiner\w*\s+(?:von|zu)|"
    r"spezialfall\s+(?:von|zu)|umkehrung\s+(?:von|zu)|wie\s+in)\b|vgl\.)"
)
_XREF_ITEM = rf"{_LABEL_KW}\s*(?:B\.\d+|[1-9]\d*\.\d+)(?:\s*[–—-]\s*(?:B\.\d+|\d+(?:\.\d+)?))?"
_CONTEXTUAL_XREF_RE = re.compile(
    rf"{_XREF_PREFIX}\s+{_XREF_ITEM}(?:\s*(?:,|und|sowie|bzw\.|oder|/)\s*{_XREF_ITEM})*",
    re.IGNORECASE,
)
_LABELED_CITE_GROUP_RE = re.compile(
    rf"\b{_LABEL_KW}\s*(?:B\.\d+|[1-9]\d*\.\d+)"
    rf"(?:\s*(?:[–—-]|,|&|\+|und|sowie)\s*(?:{_LABEL_KW}\s*)?(?:B\.\d+|\d+(?:\.\d+)?))*",
    re.IGNORECASE,
)


def _strip_section_refs(text: str) -> str:
    """Strip section/chapter references like `Ch. 1.5/1.6`, `Ch. 1 (1.1–1.4)`, `Ch. 1.3, 1.4`, `§ 1.5`."""
    if not text:
        return ""
    return _SECTION_PREFIX_RE.sub(" ", text)


def _strip_contextual_xrefs(text: str) -> str:
    """Strip contextual cross-references like `Folgt aus Prop. 2.11` or `Bedingungen aus Prop. 2.17`."""
    if not text:
        return ""
    return _CONTEXTUAL_XREF_RE.sub(" ", text)


def extract_primary_refs(text: str) -> list[str]:
    """Extract statement/definition citation numbers like `1.2`, `2.11`, `B.1` outside math spans and section refs."""
    if not text:
        return []
    cleaned = _strip_section_refs(_strip_math_spans(text))
    return _PRIMARY_REF_RE.findall(cleaned)


def _extract_non_contextual_shortdesc_refs(short_desc: str) -> list[str]:
    """Extract labeled citations from non-contextual parts of `shortDesc` outside math spans & section refs."""
    if not short_desc:
        return []
    cleaned = _strip_contextual_xrefs(_strip_section_refs(_strip_math_spans(short_desc)))
    refs: list[str] = []
    for m in _LABELED_CITE_GROUP_RE.finditer(cleaned):
        refs.extend(_PRIMARY_REF_RE.findall(m.group(0)))
    return refs


def extract_card_citations(card: dict[str, Any]) -> list[str]:
    """Collect unique primary citation numbers (preserving order) from chapterRef, title, and non-contextual shortDesc."""
    de_txt = resolve_card_text(card, "de")
    raw_refs: list[str] = []
    raw_refs.extend(extract_primary_refs(str(card.get("chapterRef", ""))))
    raw_refs.extend(extract_primary_refs(de_txt["title"]))
    raw_refs.extend(_extract_non_contextual_shortdesc_refs(de_txt["shortDesc"]))
    seen: list[str] = []
    for ref in raw_refs:
        if ref not in seen:
            seen.append(ref)
    return seen


def find_merged_citation_reasons(card: dict[str, Any]) -> list[str]:
    """Detect range notations (full `2.11–2.12` or abbreviated `2.11–12`, `4.5–8`) or multiple primary citations."""
    reasons: list[str] = []
    de_txt = resolve_card_text(card, "de")
    fields = {
        "chapterRef": str(card.get("chapterRef", "")),
        "title": de_txt["title"],
        "shortDesc": de_txt["shortDesc"],
    }
    for fname, val in fields.items():
        cleaned = _strip_section_refs(_strip_math_spans(val))
        if fname == "shortDesc":
            cleaned = _strip_contextual_xrefs(cleaned)
        if _ABBREV_RANGE_RE.search(cleaned):
            reasons.append(f"{fname} contains range notation: {val!r}")
    cits = extract_card_citations(card)
    if len(cits) > 1:
        reasons.append(f"cites multiple refs {cits}")
    return reasons


def get_stage_index_map(course: dict[str, Any]) -> dict[str, int]:
    """Map every starter and theorem card ID in `chapterStages` to its 0-based stage index."""
    mapping: dict[str, int] = {}
    for idx, st in enumerate(course.get("chapterStages", [])):
        for sid in st.get("starterCardIds", []):
            mapping[sid] = idx
        for tid in st.get("theoremIds", []):
            mapping[tid] = idx
    return mapping


def find_craftable_recipe(
    course: dict[str, Any],
    unlocked_ids: set[str] | None = None,
    stage_limit: int | None = None,
) -> dict[str, Any] | None:
    """Return the first recipe whose inputs are unlocked, output is not yet unlocked, and output stage <= stage_limit."""
    if unlocked_ids is None:
        stages = course.get("chapterStages", [])
        unlocked_ids = set(stages[0]["starterCardIds"]) if stages else {
            c["id"] for c in course["cards"] if c.get("isStarter")
        }
    stage_of = get_stage_index_map(course)
    for r in course["recipes"]:
        a, b = r["inputs"]
        out = r["outputCardId"]
        if a in unlocked_ids and b in unlocked_ids and out not in unlocked_ids:
            if stage_limit is None or stage_of.get(out, 0) <= stage_limit:
                return r
    return None


def find_unlocked_near_miss(
    course: dict[str, Any],
    unlocked_ids: set[str],
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]] | None:
    """Return (near_miss, card_a, card_b) for the first nearMiss whose inputs are both in unlocked_ids."""
    card_map = {c["id"]: c for c in course["cards"]}
    for nm in course.get("nearMisses", []):
        a, b = nm["inputs"]
        if a in unlocked_ids and b in unlocked_ids and a in card_map and b in card_map:
            return nm, card_map[a], card_map[b]
    return None


def minimal_recipe_chain(
    course: dict[str, Any],
    target_ids: list[str] | set[str],
    already_unlocked: set[str] | None = None,
) -> list[dict[str, Any]]:
    """Return topologically ordered recipes needed to synthesize all target_ids from already_unlocked."""
    if already_unlocked is None:
        already_unlocked = {c["id"] for c in course["cards"] if c.get("isStarter")}
    rec_by_out = {r["outputCardId"]: r for r in course.get("recipes", [])}
    visited: set[str] = set(already_unlocked)
    chain: list[dict[str, Any]] = []

    def visit(cid: str, stack: set[str]) -> None:
        if cid in visited:
            return
        if cid in stack:
            raise ValueError(f"Cycle detected while resolving recipe chain for {cid}")
        rec = rec_by_out.get(cid)
        if rec is None:
            raise ValueError(f"No recipe outputs {cid} and it is not in already_unlocked")
        stack.add(cid)
        for inp in rec["inputs"]:
            visit(inp, stack)
        stack.remove(cid)
        visited.add(cid)
        chain.append(rec)

    for tid in target_ids:
        visit(tid, set())
    return chain


def find_easiest_near_miss(
    course: dict[str, Any],
    already_unlocked: set[str] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any], dict[str, Any]]:
    """Return (near_miss, prereq_chain, card_a, card_b) minimizing required syntheses."""
    card_map = {c["id"]: c for c in course["cards"]}
    if already_unlocked is None:
        already_unlocked = {c["id"] for c in course["cards"] if c.get("isStarter")}
    best: tuple[int, dict[str, Any], list[dict[str, Any]], dict[str, Any], dict[str, Any]] | None = None
    for nm in course.get("nearMisses", []):
        a, b = nm["inputs"]
        if a not in card_map or b not in card_map:
            continue
        chain = minimal_recipe_chain(course, [a, b], already_unlocked)
        cand = (len(chain), nm, chain, card_map[a], card_map[b])
        if best is None or cand[0] < best[0]:
            best = cand
            if best[0] == 0:
                break
    if best is None:
        raise ValueError(f"No valid nearMiss found in {course.get('courseId')}")
    return best[1], best[2], best[3], best[4]


def find_non_recipe_pair(
    course: dict[str, Any],
    unlocked_ids: set[str],
) -> tuple[dict[str, Any], dict[str, Any]] | None:
    """Find two distinct unlocked non-auxiliary cards whose unordered pair is neither a recipe nor a nearMiss."""
    blocked = {tuple(sorted(r["inputs"])) for r in course.get("recipes", [])}
    blocked |= {tuple(sorted(nm["inputs"])) for nm in course.get("nearMisses", [])}
    candidates = [
        c for c in course["cards"]
        if c["id"] in unlocked_ids and c.get("category") != "auxiliary"
    ]
    for i in range(len(candidates)):
        for j in range(i + 1, len(candidates)):
            pair = tuple(sorted((candidates[i]["id"], candidates[j]["id"])))
            if pair not in blocked:
                return candidates[i], candidates[j]
    return None


def parse_analysis1_statements(path: Path = ANALYSIS1_MD_PATH) -> dict[str, Any]:
    """Read-only parser for ANALYSIS1_STATEMENTS.md."""
    text = Path(path).read_text(encoding="utf-8")
    chapters: list[dict[str, Any]] = []
    all_rows: list[dict[str, Any]] = []
    cur_ch: dict[str, Any] | None = None

    for line in text.splitlines():
        m_ch = re.match(r"^##\s+Chapter\s+(\d+)\s*:\s*(.+)$", line.strip())
        if m_ch:
            cur_ch = {
                "chapter": int(m_ch.group(1)),
                "heading": m_ch.group(2).strip(),
                "rows": [],
            }
            chapters.append(cur_ch)
            continue
        if cur_ch and line.strip().startswith("|"):
            parts = [p.strip() for p in line.strip().strip("|").split("|")]
            if len(parts) >= 4 and re.match(r"^\d+\.\d+$", parts[0]):
                row = {
                    "chapter": cur_ch["chapter"],
                    "ref": parts[0],
                    "kind": parts[1],
                    "topic": parts[2],
                    "status": parts[3],
                }
                cur_ch["rows"].append(row)
                all_rows.append(row)

    return {
        "raw": text,
        "chapters": chapters,
        "rows": all_rows,
    }


def parse_linalg1_statements(path: Path = LINALG1_MD_PATH) -> dict[str, Any]:
    """Read-only parser for LINALG1_STATEMENTS.md."""
    text = Path(path).read_text(encoding="utf-8")
    chapters: list[dict[str, Any]] = []
    all_rows: list[dict[str, Any]] = []
    all_def_rows: list[dict[str, Any]] = []
    cur_ch: dict[str, Any] | None = None
    subsection = ""

    for line in text.splitlines():
        s = line.strip()
        m_ch = re.match(r"^##\s+Chapter\s+(\d+)\s*:\s*(.+)$", s)
        m_app = None if m_ch else re.match(r"^##\s+(?:Appendix|App\.)\s*B\b(?:\s*[:—–-]?\s*(.*))?$", s)
        if m_ch:
            m_counts = re.search(r"\((\d+)\s+Numbered Results\s*\+\s*(\d+)\s+Definitions\)", s)
            cur_ch = {
                "chapter": int(m_ch.group(1)),
                "heading": m_ch.group(2).strip(),
                "declared_results": int(m_counts.group(1)) if m_counts else None,
                "declared_defs": int(m_counts.group(2)) if m_counts else None,
                "rows": [],
                "def_rows": [],
                "def_bullets": [],
            }
            chapters.append(cur_ch)
            subsection = ""
            continue
        if m_app:
            cur_ch = {
                "chapter": "App. B",
                "heading": (m_app.group(1) or "").strip(),
                "declared_results": None,
                "declared_defs": None,
                "rows": [],
                "def_rows": [],
                "def_bullets": [],
            }
            chapters.append(cur_ch)
            subsection = ""
            continue
        if s.startswith("### "):
            subsection = s[4:].strip()
            continue
        if not cur_ch:
            continue
        if s.startswith("|"):
            parts = [p.strip() for p in s.strip("|").split("|")]
            if len(parts) >= 4 and parts[0] not in ("Ref", "---") and not set(parts[0]) <= {"-"}:
                if "Numbered Results" in subsection or re.match(r"^(?:[1-4]\.\d+|B\.\d+)$", parts[0]):
                    row = {
                        "chapter": cur_ch["chapter"],
                        "ref": parts[0],
                        "kind": parts[1],
                        "topic": parts[2],
                        "status": parts[3],
                    }
                    cur_ch["rows"].append(row)
                    all_rows.append(row)
                elif "Formal Definitions" in subsection or "Definitions" in subsection:
                    drow = {
                        "chapter": cur_ch["chapter"],
                        "ref": parts[0],
                        "kind": parts[1],
                        "topic": parts[2],
                        "status": parts[3],
                    }
                    cur_ch["def_rows"].append(drow)
                    all_def_rows.append(drow)
        elif s.startswith("- **§") or (subsection.startswith("Formal Definitions") and s.startswith("- ")):
            cur_ch["def_bullets"].append(s)

    return {
        "raw": text,
        "chapters": chapters,
        "rows": all_rows,
        "def_rows": all_def_rows,
    }


def parse_curriculum_audit(path: Path = CURRICULUM_AUDIT_PATH) -> dict[str, Any]:
    """Read-only parser for CURRICULUM_AUDIT.md."""
    text = Path(path).read_text(encoding="utf-8")
    sections: dict[str, list[str]] = {}
    cur_course = "global"
    cur_sub = "root"

    for line in text.splitlines():
        s = line.strip()
        if s.startswith("## Course 1:"):
            cur_course = "analysis1"
            cur_sub = "root"
        elif s.startswith("## Course 2:"):
            cur_course = "linalg1"
            cur_sub = "root"
        elif s.startswith("## "):
            cur_course = s[3:].strip()
            cur_sub = "root"
        elif s.startswith("### "):
            cur_sub = s[4:].strip()
        key = f"{cur_course}::{cur_sub}"
        sections.setdefault(key, []).append(line)

    # Extract backticked card/boss IDs from Course 1 & Course 2 sections
    ana_ids: set[str] = set()
    la_ids: set[str] = set()
    for key, lines in sections.items():
        block = "\n".join(lines)
        found = set(re.findall(r"`((?:ana|la)_[a-z0-9_]+)`", block))
        if key.startswith("analysis1::"):
            ana_ids.update(found)
        elif key.startswith("linalg1::"):
            la_ids.update(found)

    return {
        "raw": text,
        "sections": {k: "\n".join(v) for k, v in sections.items()},
        "ana_backticked_ids": ana_ids,
        "la_backticked_ids": la_ids,
    }


def run_self_check() -> list[tuple[str, bool, str]]:
    """Run read-only parser self-checks including adversarial LaTeX `{A : ...}` parsing."""
    results: list[tuple[str, bool, str]] = []

    # 1. Synthetic adversarial TS literal with LaTeX set-builder `{A : A \subset M}`
    sample = r"""{
      id: 'ana_def_1_2',
      // line comment with 'quotes' and {fake: key}
      text: {
        de: {
          title: 'Potenzmenge $P(M) = \\{A : A \\subset M\\}$',
          shortDesc: "Test 'single' & \"double\" quotes",
          intuition: 'Line1\nLine2'
        }
      },
      trailing: [1, 2, ],
    }"""
    try:
        parsed = parse_ts_object_literal(sample)
        ok = (
            parsed["id"] == "ana_def_1_2"
            and r"\{A : A \subset M\}" in parsed["text"]["de"]["title"]
            and parsed["trailing"] == [1, 2]
        )
        results.append(("course_loader_latex_set_builder_lexer", ok, f"title={parsed['text']['de']['title']!r}"))
    except Exception as exc:
        results.append(("course_loader_latex_set_builder_lexer", False, str(exc)))

    # 2. Load actual workspace index.html
    try:
        data = load_index_data()
        ana = data["analysis1"]
        la = data["linalg1"]
        ui = data["ui_text"]
        ok = (
            ana["courseId"] == "trivial_analysis1_v1"
            and la["courseId"] == "trivial_linalg1_v1"
            and len(ui["de"]) >= 80
            and set(ui["de"]) == set(ui["en"]) == set(ui["fr"])
        )
        results.append((
            "course_loader_parse_index_html",
            ok,
            f"UI={len(ui['de'])} keys, Ana1={len(ana['cards'])} cards, LA1={len(la['cards'])} cards",
        ))
    except Exception as exc:
        results.append(("course_loader_parse_index_html", False, str(exc)))

    # 3. Fallback resolution check
    try:
        de_only_card = {"id": "c_test", "text": {"de": {"title": "Satz X", "shortDesc": "Kurz", "intuition": "Int"}}}
        ok = (
            resolve_card_text(de_only_card, "en")["title"] == "Satz X"
            and resolve_card_text(de_only_card, "fr")["title"] == "Satz X"
            and resolve_localized({"de": "Hallo"}, "fr") == "Hallo"
        )
        results.append(("course_loader_locale_fallback", ok, "de->en->fr verified"))
    except Exception as exc:
        results.append(("course_loader_locale_fallback", False, str(exc)))

    # 4. Companion docs parse
    try:
        a1 = parse_analysis1_statements()
        l1 = parse_linalg1_statements()
        ca = parse_curriculum_audit()
        ok = len(a1["rows"]) == 172 and len(l1["rows"]) == 60 and len(ca["sections"]) >= 6
        results.append((
            "course_loader_parse_companion_mds",
            ok,
            f"ANA1={len(a1['rows'])} rows, LA1={len(l1['rows'])} result rows, Audit={len(ca['sections'])} sections",
        ))
    except Exception as exc:
        results.append(("course_loader_parse_companion_mds", False, str(exc)))

    # 5. Comment shadowing in extract_const_block
    try:
        shadow_code = (
            "// const FAKE_COURSE: Course = { old: 1 };\n"
            "/* const FAKE_COURSE: Course = { old: 2 }; */\n"
            "const FAKE_COURSE: Course = { ok: 3, msg: 'const FAKE_COURSE: X = { bad: 4 }' };\n"
        )
        extracted = extract_const_block(shadow_code, "FAKE_COURSE")
        parsed_shadow = parse_ts_object_literal(extracted)
        ok = parsed_shadow.get("ok") == 3
        results.append(("course_loader_extract_const_no_comment_shadow", ok, f"parsed={parsed_shadow}"))
    except Exception as exc:
        results.append(("course_loader_extract_const_no_comment_shadow", False, str(exc)))

    # 6. Citation & anti-merge edge cases (math decimals, section subranges, contextual xref, abbreviated ranges)
    try:
        c_paren = {"id": "p", "chapterRef": "Ch. 1 (1.1–1.4), Prop. 1.5", "text": {"de": {"title": "Prop. 1.5", "shortDesc": "Mit $2.5 < e < 3.0$."}}}
        c_slash = {"id": "s", "chapterRef": "Ch. 1.5/1.6, Satz 1.12", "text": {"de": {"title": "Satz 1.12", "shortDesc": "Komma Ch. 1.3, 1.4."}}}
        c_xref = {"id": "x", "chapterRef": "Ch. 2, Prop. 2.12", "text": {"de": {"title": "Prop. 2.12", "shortDesc": "Folgt aus Prop. 2.11 (vgl. Kor. 2.10) fuer 2.5 < x."}}}
        c_la_def = {"id": "d", "chapterRef": "Ch. 2.5", "text": {"de": {"title": "Invertierbare Matrix", "shortDesc": "Quadratische Matrix mit den Bedingungen aus Prop. 2.17 ($A \\in GL_n(K)$)."}}}
        c_abbr1 = {"id": "a1", "chapterRef": "Ch. 2, Prop. 2.11–12", "text": {"de": {"title": "Prop. 2.11–12", "shortDesc": "Merged."}}}
        c_abbr2 = {"id": "a2", "chapterRef": "Ch. 4", "text": {"de": {"title": "Satz 4.5–8", "shortDesc": "Merged."}}}
        c_multi = {"id": "m", "chapterRef": "Ch. 2", "text": {"de": {"title": "Normalform", "shortDesc": "Satz (Prop. 2.15, Kor. 2.16)."}}}
        ok = (
            extract_card_citations(c_paren) == ["1.5"] and not find_merged_citation_reasons(c_paren)
            and extract_card_citations(c_slash) == ["1.12"] and not find_merged_citation_reasons(c_slash)
            and extract_card_citations(c_xref) == ["2.12"] and not find_merged_citation_reasons(c_xref)
            and extract_card_citations(c_la_def) == [] and not find_merged_citation_reasons(c_la_def)
            and extract_primary_refs("AB.1") == []
            and bool(find_merged_citation_reasons(c_abbr1))
            and bool(find_merged_citation_reasons(c_abbr2))
            and bool(find_merged_citation_reasons(c_multi))
        )
        results.append(("course_loader_citation_and_antimerge_edge_cases", ok, "math/section/xref/abbrev-range/AB.1 verified"))
    except Exception as exc:
        results.append(("course_loader_citation_and_antimerge_edge_cases", False, str(exc)))

    # 7. Inline math brace balance check
    try:
        bad_math = check_inline_math_braces(r"Es gilt $\frac{1}{n$.")
        good_math = check_inline_math_braces(r"Potenzmenge $P(M) = \{A : A \subset M\}$ und $$\sum_{k=1}^n k$$.")
        ok = len(bad_math) >= 1 and good_math == []
        results.append(("course_loader_inline_math_braces", ok, f"bad={len(bad_math)}, good={len(good_math)}"))
    except Exception as exc:
        results.append(("course_loader_inline_math_braces", False, str(exc)))

    return results


if __name__ == "__main__":
    checks = run_self_check()
    failed = 0
    for name, ok, detail in checks:
        tag = "PASS" if ok else "FAIL"
        print(f"[{tag}] {name}: {detail}")
        if not ok:
            failed += 1
    raise SystemExit(1 if failed else 0)
