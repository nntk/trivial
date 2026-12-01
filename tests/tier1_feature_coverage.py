"""Tier 1: Core Feature Coverage Tests (F1-F8, >=5 tests per feature area, >=40 tests total).

Opaque-box verification derived strictly from ORIGINAL_REQUEST.md and PROJECT.md.
Never hardcodes new M2/M3 card IDs.
"""

from __future__ import annotations

import re
from typing import Any, Callable

from course_loader import (
    ANA1_DEF_NUMS,
    ANA1_STMT_NUMS,
    ANALYSIS1_MD_PATH,
    CURRICULUM_AUDIT_PATH,
    LA1_DEF_COUNTS_BY_CHAPTER,
    LA1_RESULT_NUMS,
    LINALG1_MD_PATH,
    VERIFY_TRIVIAL_PATH,
    check_math_delimiters,
    extract_card_citations,
    find_craftable_recipe,
    find_merged_citation_reasons,
    get_stage_index_map,
    parse_analysis1_statements,
    parse_curriculum_audit,
    parse_linalg1_statements,
    resolve_card_text,
    resolve_localized,
)

TestFn = Callable[[dict[str, Any], Any], str]


def _count_by_ref(cards: list[dict[str, Any]]) -> tuple[dict[str, list[str]], list[str]]:
    by_ref: dict[str, list[str]] = {}
    unmatched: list[str] = []
    for c in cards:
        cits = extract_card_citations(c)
        if not cits:
            unmatched.append(c["id"])
        for ref in cits:
            by_ref.setdefault(ref, []).append(c["id"])
    return by_ref, unmatched


# ---------------------------------------------------------------------------
# F1: Analysis 1 Strict 1-to-1 Card & Catalyst Inventory (5 tests)
# ---------------------------------------------------------------------------


def t1_f1_ana_card_and_recipe_counts(data: dict[str, Any], _browser: Any) -> str:
    ana = data["analysis1"]
    cards = ana["cards"]
    def_starters = [c for c in cards if c.get("isStarter") and c.get("category") == "axiom"]
    catalysts = [c for c in cards if c.get("isStarter") and c.get("category") == "catalyst"]
    theorems = [c for c in cards if not c.get("isStarter") and c.get("category") == "theorem"]
    auxiliaries = [c for c in cards if c.get("category") == "auxiliary"]
    recipes = ana["recipes"]

    assert len(def_starters) == 46, f"Expected 46 Ana1 axiom Def starters, got {len(def_starters)}"
    assert len(catalysts) == 4, f"Expected 4 Ana1 catalyst starters, got {len(catalysts)}"
    assert len(theorems) == 126, f"Expected 126 Ana1 theorem cards, got {len(theorems)}"
    assert len(auxiliaries) == 4, f"Expected 4 Ana1 auxiliary cards, got {len(auxiliaries)}"
    assert len(recipes) == 126, f"Expected 126 Ana1 recipes, got {len(recipes)}"
    return "46 Defs + 4 Catalysts + 126 Theorems + 4 Aux + 126 Recipes"


def t1_f1_ana_all_46_defs_1to1(data: dict[str, Any], _browser: Any) -> str:
    def_starters = [
        c for c in data["analysis1"]["cards"]
        if c.get("isStarter") and c.get("category") == "axiom"
    ]
    by_ref, unmatched = _count_by_ref(def_starters)
    assert not unmatched, f"Ana1 axiom starters without citation: {unmatched}"
    missing = sorted(ANA1_DEF_NUMS - set(by_ref))
    extra = sorted(set(by_ref) - ANA1_DEF_NUMS)
    dups = {k: v for k, v in by_ref.items() if len(v) != 1}
    assert not missing and not extra and not dups, (
        f"Ana1 46 Defs 1-to-1 mismatch: missing={missing[:10]}, extra={extra[:10]}, dups={list(dups.items())[:5]}"
    )
    return "Exact 1-to-1 match across all 46 Analysis 1 Definitions"


def t1_f1_ana_all_126_stmts_1to1(data: dict[str, Any], _browser: Any) -> str:
    theorems = [
        c for c in data["analysis1"]["cards"]
        if not c.get("isStarter") and c.get("category") == "theorem"
    ]
    by_ref, unmatched = _count_by_ref(theorems)
    assert not unmatched, f"Ana1 theorem cards without citation: {unmatched[:10]}"
    missing = sorted(ANA1_STMT_NUMS - set(by_ref))
    extra = sorted(set(by_ref) - ANA1_STMT_NUMS)
    dups = {k: v for k, v in by_ref.items() if len(v) != 1}
    assert not missing and not extra and not dups, (
        f"Ana1 126 Statements 1-to-1 mismatch: missing={missing[:10]}, extra={extra[:10]}, dups={list(dups.items())[:5]}"
    )
    return "Exact 1-to-1 match across all 126 Analysis 1 Statements"


def t1_f1_ana_zero_merged_cards(data: dict[str, Any], _browser: Any) -> str:
    merged: list[str] = []
    for c in data["analysis1"]["cards"]:
        if c.get("category") in ("axiom", "theorem"):
            reasons = find_merged_citation_reasons(c)
            if reasons:
                merged.append(f"{c['id']}: {'; '.join(reasons)}")
    assert not merged, f"Ana1 merged cards detected ({len(merged)}): {merged[:5]}"
    return "0 merged cards in Analysis 1"


def t1_f1_ana_catalysts_decoupled(data: dict[str, Any], _browser: Any) -> str:
    catalysts = [c for c in data["analysis1"]["cards"] if c.get("category") == "catalyst"]
    assert len(catalysts) == 4, f"Expected 4 Ana1 catalysts, got {len(catalysts)}"
    assert all(c.get("isStarter") for c in catalysts), "All Ana1 catalysts must have isStarter=True"
    swallowed = {
        c["id"]: extract_card_citations(c)
        for c in catalysts
        if any(r in ("1.1", "3.12", "3.18") for r in extract_card_citations(c))
    }
    assert not swallowed, f"Ana1 catalysts still swallow PDF statements/defs: {swallowed}"
    return "4 decoupled Analysis 1 proof catalysts"


# ---------------------------------------------------------------------------
# F2: Lineare Algebra I Strict 1-to-1 Card & Catalyst Inventory (5 tests)
# ---------------------------------------------------------------------------


def t1_f2_la_card_and_recipe_counts(data: dict[str, Any], _browser: Any) -> str:
    la = data["linalg1"]
    cards = la["cards"]
    def_starters = [c for c in cards if c.get("isStarter") and c.get("category") == "axiom"]
    catalysts = [c for c in cards if c.get("isStarter") and c.get("category") == "catalyst"]
    theorems = [c for c in cards if not c.get("isStarter") and c.get("category") == "theorem"]
    auxiliaries = [c for c in cards if c.get("category") == "auxiliary"]
    recipes = la["recipes"]

    assert len(def_starters) == 53, f"Expected 53 LA1 axiom Def starters, got {len(def_starters)}"
    assert len(catalysts) == 4, f"Expected 4 LA1 catalyst starters, got {len(catalysts)}"
    assert len(theorems) == 60, f"Expected 60 LA1 theorem cards, got {len(theorems)}"
    assert len(auxiliaries) == 4, f"Expected 4 LA1 auxiliary cards, got {len(auxiliaries)}"
    assert len(recipes) == 60, f"Expected 60 LA1 recipes, got {len(recipes)}"
    return "53 Defs + 4 Catalysts + 60 Results + 4 Aux + 60 Recipes"


def t1_f2_la_all_60_results_1to1(data: dict[str, Any], _browser: Any) -> str:
    theorems = [
        c for c in data["linalg1"]["cards"]
        if not c.get("isStarter") and c.get("category") == "theorem"
    ]
    by_ref, unmatched = _count_by_ref(theorems)
    assert not unmatched, f"LA1 result cards without citation: {unmatched[:10]}"
    missing = sorted(LA1_RESULT_NUMS - set(by_ref))
    extra = sorted(set(by_ref) - LA1_RESULT_NUMS)
    dups = {k: v for k, v in by_ref.items() if len(v) != 1}
    assert not missing and not extra and not dups, (
        f"LA1 60 Results 1-to-1 mismatch: missing={missing[:10]}, extra={extra[:10]}, dups={list(dups.items())[:5]}"
    )
    return "Exact 1-to-1 match across all 60 Lineare Algebra I results (1.1-4.10, B.1)"


def t1_f2_la_53_defs_chapter_distribution(data: dict[str, Any], _browser: Any) -> str:
    def_starters = [
        c for c in data["linalg1"]["cards"]
        if c.get("isStarter") and c.get("category") == "axiom"
    ]
    counts: dict[int, int] = {1: 0, 2: 0, 3: 0, 4: 0}
    unknown: list[str] = []
    for c in def_starters:
        ref = str(c.get("chapterRef", ""))
        matched = False
        for ch in (1, 2, 3, 4):
            if ref.startswith(f"Ch. {ch}"):
                counts[ch] += 1
                matched = True
                break
        if not matched and ref.startswith("App. A"):
            counts[4] += 1
            matched = True
        if not matched:
            unknown.append(f"{c['id']}:{ref}")
    assert not unknown, f"LA1 Defs with unexpected chapterRef: {unknown}"
    assert counts == LA1_DEF_COUNTS_BY_CHAPTER, (
        f"LA1 Defs chapter distribution mismatch: expected {LA1_DEF_COUNTS_BY_CHAPTER}, got {counts}"
    )
    return f"LA1 53 Defs distributed as {counts}"


def t1_f2_la_zero_merged_cards(data: dict[str, Any], _browser: Any) -> str:
    merged: list[str] = []
    for c in data["linalg1"]["cards"]:
        if c.get("category") in ("axiom", "theorem"):
            reasons = find_merged_citation_reasons(c)
            if reasons:
                merged.append(f"{c['id']}: {'; '.join(reasons)}")
    assert not merged, f"LA1 merged cards detected ({len(merged)}): {merged[:5]}"
    return "0 merged cards in Lineare Algebra I"


def t1_f2_la_app_b_chapter_and_stage(data: dict[str, Any], _browser: Any) -> str:
    la = data["linalg1"]
    ch_keys = [ch["key"] for ch in la["chapters"]]
    b1_cards = [c for c in la["cards"] if "B.1" in extract_card_citations(c)]
    assert len(b1_cards) == 1, f"Expected exactly 1 card citing B.1, got {[c['id'] for c in b1_cards]}"
    b1 = b1_cards[0]
    assert any(b1["chapterRef"].startswith(k) for k in ch_keys), (
        f"B.1 chapterRef {b1['chapterRef']!r} matches no chapter key in {ch_keys}"
    )
    stage_of = get_stage_index_map(la)
    assert b1["id"] in stage_of, f"B.1 card {b1['id']} missing from chapterStages"
    return f"B.1 ({b1['id']}) chapterRef={b1['chapterRef']!r} matched & staged at S{stage_of[b1['id']]}"


# ---------------------------------------------------------------------------
# F3: Chapter-Monotonic Synthesis DAG & Deadlock-Free Campaign (6 tests)
# ---------------------------------------------------------------------------


def _assert_recipes_valid(course: dict[str, Any], expected_count: int) -> str:
    cid = course["courseId"]
    card_map = {c["id"]: c for c in course["cards"]}
    theorems = {c["id"] for c in course["cards"] if not c.get("isStarter") and c.get("category") != "auxiliary"}
    recipes = course["recipes"]
    assert len(recipes) == expected_count, f"{cid}: expected {expected_count} recipes, got {len(recipes)}"

    seen_pairs: set[tuple[str, str]] = set()
    seen_outputs: set[str] = set()
    for r in recipes:
        a, b = r["inputs"]
        out = r["outputCardId"]
        assert a in card_map and b in card_map and out in card_map, f"{cid}: invalid ref in recipe {r['id']}"
        assert a != b, f"{cid}: self-combine recipe {r['id']}"
        assert out in theorems, f"{cid}: recipe {r['id']} output {out} is not a discoverable theorem"
        pair = (a, b) if a <= b else (b, a)
        assert pair not in seen_pairs, f"{cid}: duplicate input pair {pair}"
        seen_pairs.add(pair)
        assert out not in seen_outputs, f"{cid}: duplicate output {out}"
        seen_outputs.add(out)
    assert seen_outputs == theorems, f"{cid}: theorems without recipe: {theorems - seen_outputs}"
    return f"{cid}: {len(recipes)} unique valid recipes"


def t1_f3_ana_recipes_valid_unique(data: dict[str, Any], _browser: Any) -> str:
    return _assert_recipes_valid(data["analysis1"], 126)


def t1_f3_la_recipes_valid_unique(data: dict[str, Any], _browser: Any) -> str:
    return _assert_recipes_valid(data["linalg1"], 60)


def t1_f3_dag_reachability_both_courses(data: dict[str, Any], _browser: Any) -> str:
    summaries: list[str] = []
    for key in ("analysis1", "linalg1"):
        course = data[key]
        cid = course["courseId"]
        starters = {c["id"] for c in course["cards"] if c.get("isStarter")}
        theorems = {c["id"] for c in course["cards"] if not c.get("isStarter") and c.get("category") != "auxiliary"}
        unlocked = set(starters)
        depth = {s: 0 for s in starters}
        changed = True
        while changed:
            changed = False
            for r in course["recipes"]:
                a, b = r["inputs"]
                out = r["outputCardId"]
                if a in unlocked and b in unlocked and out not in unlocked:
                    unlocked.add(out)
                    depth[out] = max(depth[a], depth[b]) + 1
                    changed = True
        unreachable = theorems - unlocked
        assert not unreachable, f"{cid}: unreachable theorems (cycle/missing dep): {sorted(unreachable)[:10]}"
        summaries.append(f"{cid}: {len(theorems)}/{len(theorems)} (depth {max(depth.values())})")
    return "; ".join(summaries)


def t1_f3_stage_counts_and_partition(data: dict[str, Any], _browser: Any) -> str:
    expected_stages = {"analysis1": 8, "linalg1": 6}
    summaries: list[str] = []
    for key, exp_n in expected_stages.items():
        course = data[key]
        cid = course["courseId"]
        stages = course["chapterStages"]
        assert len(stages) == exp_n, f"{cid}: expected {exp_n} chapterStages, got {len(stages)}"
        card_map = {c["id"]: c for c in course["cards"]}
        starters = {c["id"] for c in course["cards"] if c.get("isStarter")}
        theorems = {c["id"] for c in course["cards"] if not c.get("isStarter") and c.get("category") != "auxiliary"}
        seen_s: list[str] = []
        seen_t: list[str] = []
        prefix_mismatches: list[str] = []
        for st in stages:
            prefs = st.get("chapterPrefixes", [])
            assert prefs, f"{cid}: stage {st['id']} has empty chapterPrefixes"
            seen_s.extend(st["starterCardIds"])
            seen_t.extend(st["theoremIds"])
            for member_id in st["starterCardIds"] + st["theoremIds"]:
                cref = str(card_map.get(member_id, {}).get("chapterRef", ""))
                if not any(cref.startswith(p) for p in prefs):
                    prefix_mismatches.append(f"{st['id']}:{member_id}({cref!r} not in {prefs})")
        assert len(seen_s) == len(set(seen_s)) and set(seen_s) == starters, f"{cid}: starter partition mismatch"
        assert len(seen_t) == len(set(seen_t)) and set(seen_t) == theorems, f"{cid}: theorem partition mismatch"
        assert not prefix_mismatches, f"{cid}: stage chapterPrefixes mismatch: {prefix_mismatches[:5]}"
        summaries.append(f"{cid}: {len(stages)} stages")
    return "; ".join(summaries)


def t1_f3_strict_chapter_monotonicity(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        course = data[key]
        cid = course["courseId"]
        stage_of = get_stage_index_map(course)
        violations: list[str] = []
        for r in course["recipes"]:
            a, b = r["inputs"]
            out = r["outputCardId"]
            sa, sb, sout = stage_of[a], stage_of[b], stage_of[out]
            if sa > sout or sb > sout:
                violations.append(f"{r['id']}: ({a}@S{sa}, {b}@S{sb}) -> {out}@S{sout}")
        assert not violations, f"{cid}: monotonicity violations: {violations[:5]}"
    return "Strict chapter-monotonicity holds for 100% of recipes in both courses"


def t1_f3_sequential_campaign_deadlock_free(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        course = data[key]
        cid = course["courseId"]
        stage_of = get_stage_index_map(course)
        unlocked: set[str] = set()
        for idx, st in enumerate(course["chapterStages"]):
            unlocked.update(st["starterCardIds"])
            prog = True
            while prog:
                prog = False
                for r in course["recipes"]:
                    a, b = r["inputs"]
                    out = r["outputCardId"]
                    if stage_of[out] <= idx and a in unlocked and b in unlocked and out not in unlocked:
                        unlocked.add(out)
                        prog = True
            missing = set(st["theoremIds"]) - unlocked
            assert not missing, f"{cid}: campaign deadlock at Stage {idx} ({st['id']}): {sorted(missing)[:5]}"
    return "Sequential campaign simulation deadlock-free in both courses"


# ---------------------------------------------------------------------------
# F4: German-Only New Cards, Swiss-German ss, Professor Notation & Clean-Room (5 tests)
# ---------------------------------------------------------------------------


def _strip_audit_meta_eszett(text: str) -> str:
    """Allow backticked `ß` / `ẞ` meta-documentation inside CURRICULUM_AUDIT.md (e.g. `ss` instead of `ß`)."""
    return text.replace("`ß`", "").replace("`ẞ`", "")


def t1_f4_zero_eszett_anywhere(data: dict[str, Any], _browser: Any) -> str:
    files = {
        "index.html": data["html"],
        "ANALYSIS1_STATEMENTS.md": ANALYSIS1_MD_PATH.read_text(encoding="utf-8"),
        "LINALG1_STATEMENTS.md": LINALG1_MD_PATH.read_text(encoding="utf-8"),
        "CURRICULUM_AUDIT.md": _strip_audit_meta_eszett(CURRICULUM_AUDIT_PATH.read_text(encoding="utf-8")),
    }
    bad = {
        name: text.count("ß") + text.count("ẞ")
        for name, text in files.items()
        if "ß" in text or "ẞ" in text
    }
    assert not bad, f"Swiss-German ss violation (found Eszett): {bad}"
    return "0 Eszett characters across index.html and all 3 companion .md files"


def t1_f4_de_required_nonempty_all_cards_recipes(data: dict[str, Any], _browser: Any) -> str:
    issues: list[str] = []
    for key in ("analysis1", "linalg1"):
        course = data[key]
        cid = course["courseId"]
        for c in course["cards"]:
            de_obj = c.get("text", {}).get("de")
            if not isinstance(de_obj, dict):
                issues.append(f"{cid}:{c['id']} missing text.de")
                continue
            for fld in ("title", "shortDesc", "intuition"):
                val = de_obj.get(fld, "")
                if not isinstance(val, str) or not val.strip():
                    issues.append(f"{cid}:{c['id']}.de.{fld} empty")
                else:
                    issues.extend(check_math_delimiters(val))
        for r in course["recipes"]:
            val = r.get("reactionExplanation", {}).get("de", "")
            if not isinstance(val, str) or not val.strip():
                issues.append(f"{cid}:{r['id']}.de empty")
            else:
                issues.extend(check_math_delimiters(val))
    assert not issues, f"Missing/invalid de fields: {issues[:5]}"
    return "All cards and recipes have non-empty balanced de text"


def t1_f4_schlein_notation_conventions(data: dict[str, Any], _browser: Any) -> str:
    raw = data["raw_blocks"]["ANALYSIS1_COURSE"]
    banned = {
        r"\ln": re.findall(r"\\ln\b", raw),
        r"Bild": re.findall(r"\\(?:operatorname|mathrm)\{Bild\}", raw),
    }
    found_banned = {k: v for k, v in banned.items() if v}
    assert not found_banned, f"Schlein notation violations in ANALYSIS1_COURSE: {found_banned}"
    assert re.search(r"\\log\b", raw), "Expected \\log in ANALYSIS1_COURSE"
    assert re.search(r"\\mathbb\{N\}", raw), "Expected \\mathbb{N} in ANALYSIS1_COURSE"
    return "Schlein conventions verified (0 \\ln, 0 Bild, uses \\log and \\mathbb{N})"


def t1_f4_kresch_notation_conventions(data: dict[str, Any], _browser: Any) -> str:
    raw = data["raw_blocks"]["LINALG1_COURSE"]
    banned = {
        r"\mathbb{K}": re.findall(r"\\mathbb\{K\}", raw),
        r"\dim_K": re.findall(r"\\dim_K", raw),
        r"Bild": re.findall(r"\\(?:operatorname|mathrm)\{Bild\}", raw),
        r"Rang": re.findall(r"\\(?:operatorname|mathrm)\{Rang\}", raw),
        r"A^T/A^\top": re.findall(r"\^T\b|\^\\top", raw),
        r"I_n": re.findall(r"(?<![A-Za-z])I_n\b", raw),
    }
    found_banned = {k: len(v) for k, v in banned.items() if v}
    assert not found_banned, f"Kresch notation violations in LINALG1_COURSE: {found_banned}"
    assert re.search(r"\\operatorname\{im\}", raw), "Expected \\operatorname{im} in LINALG1_COURSE"
    assert re.search(r"\\operatorname\{rk\}", raw), "Expected \\operatorname{rk} in LINALG1_COURSE"
    assert re.search(r"\bE_n\b", raw), "Expected E_n in LINALG1_COURSE"
    assert re.search(r"\^t\b", raw), "Expected A^t transpose in LINALG1_COURSE"
    return "Kresch conventions verified (im, rk, E_n, A^t; 0 banned tokens)"


def t1_f4_clean_room_no_stubs_or_todos(data: dict[str, Any], _browser: Any) -> str:
    issues: list[str] = []
    stub_re = re.compile(r"\b(?:TODO|FIXME|TBD|placeholder)\b", re.IGNORECASE)
    for key in ("analysis1", "linalg1"):
        for c in data[key]["cards"]:
            for loc, txt in c.get("text", {}).items():
                for fld in ("title", "shortDesc", "intuition"):
                    val = txt.get(fld, "")
                    if stub_re.search(val):
                        issues.append(f"{c['id']}.{loc}.{fld} has stub marker")
                if txt.get("title", "").strip() == txt.get("shortDesc", "").strip():
                    issues.append(f"{c['id']}.{loc} title == shortDesc")
                if len(txt.get("intuition", "").strip()) < 15:
                    issues.append(f"{c['id']}.{loc} intuition too short")
    assert not issues, f"Clean-room stub issues: {issues[:5]}"
    return "0 TODO/FIXME/TBD/placeholder stubs across all cards"


# ---------------------------------------------------------------------------
# F5: Multi-Language de/en/fr Switching, Fallback & UI_TEXT Parity (5 tests)
# ---------------------------------------------------------------------------


def t1_f5_ui_text_exact_parity(data: dict[str, Any], _browser: Any) -> str:
    ui = data["ui_text"]
    de_keys = set(ui["de"])
    en_keys = set(ui["en"])
    fr_keys = set(ui["fr"])
    assert len(de_keys) >= 80, f"Expected >= 80 UI_TEXT keys, got {len(de_keys)}"
    assert de_keys == en_keys == fr_keys, (
        f"UI_TEXT key mismatch: de-en={de_keys - en_keys}, de-fr={de_keys - fr_keys}, extra={(en_keys | fr_keys) - de_keys}"
    )
    empty = [
        f"{loc}.{k}"
        for loc in ("de", "en", "fr")
        for k, v in ui[loc].items()
        if not isinstance(v, str) or not v.strip()
    ]
    assert not empty, f"Empty UI_TEXT values: {empty}"
    return f"{len(de_keys)} UI_TEXT keys with exact de/en/fr parity"


def t1_f5_course_meta_and_stages_trilingual(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        cid = c["courseId"]
        for fld in ("shortLabel", "title", "subtitle"):
            for loc in ("de", "en", "fr"):
                assert c[fld].get(loc, "").strip(), f"{cid}.{fld}.{loc} empty"
        for ch in c["chapters"]:
            for loc in ("de", "en", "fr"):
                assert ch["label"].get(loc, "").strip(), f"{cid}.chapter.{ch['key']}.{loc} empty"
        for st in c["chapterStages"]:
            for loc in ("de", "en", "fr"):
                assert st["shortTitle"].get(loc, "").strip(), f"{cid}.stage.{st['id']}.shortTitle.{loc} empty"
                assert st["label"].get(loc, "").strip(), f"{cid}.stage.{st['id']}.label.{loc} empty"
    return "Course metadata, chapters, and stages trilingual across de/en/fr"


def t1_f5_near_misses_and_bosses_localized(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        cid = c["courseId"]
        for idx, nm in enumerate(c["nearMisses"]):
            assert nm["explanation"].get("de", "").strip(), f"{cid}: nearMiss #{idx} missing de"
            for loc in ("en", "fr"):
                if loc in nm["explanation"]:
                    assert nm["explanation"][loc].strip(), f"{cid}: nearMiss #{idx} empty {loc}"
        for b in c["bosses"]:
            bid = b["id"]
            assert b["title"].get("de", "").strip(), f"{cid}:{bid} title.de empty"
            assert b["problemStatement"].get("de", "").strip(), f"{cid}:{bid} problemStatement.de empty"
            for h in b["phase1Hypotheses"]:
                assert h["text"].get("de", "").strip(), f"{cid}:{bid}.{h['id']} de empty"
            assert b["phase2Target"]["explanation"].get("de", "").strip(), f"{cid}:{bid} p2 explanation.de empty"
            assert b["phase3Strike"]["victoryProofSkeleton"].get("de", "").strip(), f"{cid}:{bid} p3 skeleton.de empty"
    return "All near-misses and bosses have non-empty required localization"


def t1_f5_default_locale_is_de(data: dict[str, Any], _browser: Any) -> str:
    assert data["analysis1"]["defaultLocale"] == "de", "Ana1 defaultLocale != 'de'"
    assert data["linalg1"]["defaultLocale"] == "de", "LA1 defaultLocale != 'de'"
    return "Both courses default to 'de'"


def t1_f5_cdp_locale_switch_and_fallback(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ui = data["ui_text"]
    for course_key in ("analysis1", "linalg1"):
        course = data[course_key]
        browser.set_locale("de")
        browser.select_course(course, "de")
        browser.set_sandbox_mode(True, ui, "de", course["courseId"])
        for loc in ("de", "en", "fr"):
            browser.set_locale(loc)
            dom_stats = browser.eval_js(
                """
                const cards = Array.from(document.querySelectorAll('.math-card'));
                const blank = cards.filter(c => {
                  const t = c.querySelector('div.text-sm');
                  return !t || !t.textContent.trim();
                }).length;
                return { count: cards.length, blank };
                """
            )
            expected_visible = len([c for c in course["cards"] if c.get("isStarter")])
            assert dom_stats["count"] == expected_visible, (
                f"{course['courseId']} ({loc}): expected {expected_visible} starter cards in Free Mode, got {dom_stats['count']}"
            )
            assert dom_stats["blank"] == 0, f"{course['courseId']} ({loc}): {dom_stats['blank']} blank card titles"
            browser.assert_katex_clean(f"f5_{course['courseId']}_{loc}")
            browser.assert_runtime_clean(f"f5_{course['courseId']}_{loc}")
    return "Switched de/en/fr across both courses in Free Mode with 0 blank cards & 0 errors"


# ---------------------------------------------------------------------------
# F6: Proof Bosses (4/Course) & Near-Miss Counterexamples (5 tests)
# ---------------------------------------------------------------------------


def t1_f6_boss_counts_tiers_unique_ids(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        bosses = data[key]["bosses"]
        assert len(bosses) == 4, f"{key}: expected 4 bosses, got {len(bosses)}"
        ids = [b["id"] for b in bosses]
        assert len(ids) == len(set(ids)), f"{key}: duplicate boss IDs {ids}"
        tiers = {b["tier"] for b in bosses}
        assert tiers == {1, 2, 3, 4}, f"{key}: expected boss tiers {{1,2,3,4}}, got {tiers}"
    return "4 unique bosses with tiers {1,2,3,4} per course"


def t1_f6_boss_required_theorems_valid(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        theorems = {cd["id"] for cd in c["cards"] if not cd.get("isStarter") and cd.get("category") == "theorem"}
        for b in c["bosses"]:
            reqs = b["requiredTheoremIds"]
            assert reqs, f"{c['courseId']}:{b['id']} empty requiredTheoremIds"
            for r in reqs:
                assert r in theorems, f"{c['courseId']}:{b['id']} invalid requiredTheoremId {r}"
    return "All boss requiredTheoremIds resolve to valid discoverable theorems"


def t1_f6_boss_phase1_to_3_integrity(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        cid = c["courseId"]
        stages = c["chapterStages"]
        stage_of = get_stage_index_map(c)
        auxiliaries = {cd["id"] for cd in c["cards"] if cd.get("category") == "auxiliary"}
        for b in c["bosses"]:
            bid = b["id"]
            hyps = b["phase1Hypotheses"]
            hyp_ids = {h["cardId"] for h in hyps}
            assert len(hyps) >= 2 and len(hyp_ids) == len(hyps), f"{cid}:{bid} invalid hypotheses"
            reqs = set(b["requiredTheoremIds"])
            max_stage = max(stage_of[r] for r in reqs)
            avail = set(hyp_ids) | reqs
            for s_i in range(max_stage + 1):
                avail.update(stages[s_i]["starterCardIds"])
            p2a, p2b = b["phase2Target"]["inputs"]
            assert p2a in avail and p2b in avail, f"{cid}:{bid} Phase 2 inputs {(p2a, p2b)} unavailable at S{max_stage}"
            assert (p2a in hyp_ids) != (p2b in hyp_ids), f"{cid}:{bid} Phase 2 must combine 1 hyp + 1 deck card"
            aux_id = b["phase2Target"]["auxiliaryCardId"]
            assert aux_id in auxiliaries, f"{cid}:{bid} invalid auxiliaryCardId {aux_id}"
            p3a, p3b = b["phase3Strike"]["inputs"]
            assert aux_id in (p3a, p3b), f"{cid}:{bid} Phase 3 must use {aux_id}"
            other = p3b if p3a == aux_id else p3a
            assert other in reqs, f"{cid}:{bid} Phase 3 theorem {other} not in requiredTheoremIds"
    return "All 8 bosses pass Phase 1-3 structural and campaign availability checks"


def t1_f6_near_misses_valid_and_disjoint(data: dict[str, Any], _browser: Any) -> str:
    counts: list[str] = []
    for key in ("analysis1", "linalg1"):
        c = data[key]
        cid = c["courseId"]
        card_map = {cd["id"]: cd for cd in c["cards"]}
        recipe_pairs = {tuple(sorted(r["inputs"])) for r in c["recipes"]}
        nms = c["nearMisses"]
        assert len(nms) >= 9, f"{cid}: expected >=9 nearMisses, got {len(nms)}"
        seen: set[tuple[str, str]] = set()
        for idx, nm in enumerate(nms):
            a, b = nm["inputs"]
            assert a in card_map and b in card_map, f"{cid}: nearMiss #{idx} dangling ID {(a, b)}"
            pair = tuple(sorted((a, b)))
            assert pair not in recipe_pairs, f"{cid}: nearMiss #{idx} collides with recipe {pair}"
            assert pair not in seen, f"{cid}: duplicate nearMiss {pair}"
            seen.add(pair)
        counts.append(f"{cid}={len(nms)}")
    return "Disjoint valid near-misses: " + ", ".join(counts)


def t1_f6_near_misses_latex_and_text_valid(data: dict[str, Any], _browser: Any) -> str:
    issues: list[str] = []
    for key in ("analysis1", "linalg1"):
        c = data[key]
        for idx, nm in enumerate(c["nearMisses"]):
            ce = nm.get("counterexampleLatex", "")
            assert isinstance(ce, str) and ce.strip(), f"{c['courseId']}: nearMiss #{idx} empty counterexampleLatex"
            from course_loader import check_latex_braces
            issues.extend(check_latex_braces(ce))
            de_exp = nm.get("explanation", {}).get("de", "")
            assert isinstance(de_exp, str) and de_exp.strip(), f"{c['courseId']}: nearMiss #{idx} empty de explanation"
            issues.extend(check_math_delimiters(de_exp))
    assert not issues, f"Near-miss LaTeX issues: {issues[:5]}"
    return "All near-miss counterexamples and explanations valid"


# ---------------------------------------------------------------------------
# F7: Companion Docs & verify_trivial.py Parity (5 tests)
# ---------------------------------------------------------------------------


def _has_stale_doc_status(status: str) -> bool:
    if any(tok in status for tok in ("Not Yet Carded", "Merged", "Referenced in", "Near-Miss (")):
        return True
    if "Near-Miss" in status and "Starter" not in status and "Theorem Card" not in status:
        return True
    return False


def t1_f7_analysis1_statements_md_1to1(data: dict[str, Any], _browser: Any) -> str:
    md = parse_analysis1_statements()
    rows = md["rows"]
    assert len(rows) == 172, f"Expected 172 rows in ANALYSIS1_STATEMENTS.md, got {len(rows)}"
    bad_status = [r for r in rows if _has_stale_doc_status(r["status"])]
    assert not bad_status, f"ANALYSIS1_STATEMENTS.md still has stale/uncarded/merged rows ({len(bad_status)}): {bad_status[:3]}"
    valid_ids = {c["id"] for c in data["analysis1"]["cards"]} | {b["id"] for b in data["analysis1"]["bosses"]}
    dangling = [
        (r["ref"], cid)
        for r in rows
        for cid in re.findall(r"`(ana_[a-z0-9_]+)`", r["status"])
        if cid not in valid_ids
    ]
    assert not dangling, f"ANALYSIS1_STATEMENTS.md Game Status references unknown card IDs: {dangling[:5]}"
    ana_by_ref, _ = _count_by_ref([c for c in data["analysis1"]["cards"] if c.get("category") in ("axiom", "theorem")])
    missing_in_app = [r["ref"] for r in rows if r["ref"] not in ana_by_ref]
    assert not missing_in_app, f"ANALYSIS1_STATEMENTS.md refs missing in index.html: {missing_in_app[:10]}"
    return "ANALYSIS1_STATEMENTS.md 172 rows 1-to-1 aligned with index.html"


def t1_f7_linalg1_statements_md_1to1(data: dict[str, Any], _browser: Any) -> str:
    md = parse_linalg1_statements()
    rows = md["rows"]
    assert len(rows) == 60, f"Expected 60 result rows in LINALG1_STATEMENTS.md, got {len(rows)}"
    assert {r["ref"] for r in rows} == LA1_RESULT_NUMS, "LINALG1_STATEMENTS.md result refs != LA1_RESULT_NUMS"
    bad_status = [r for r in rows if _has_stale_doc_status(r["status"])]
    assert not bad_status, f"LINALG1_STATEMENTS.md still has stale/uncarded/merged rows ({len(bad_status)}): {bad_status[:3]}"
    valid_ids = {c["id"] for c in data["linalg1"]["cards"]} | {b["id"] for b in data["linalg1"]["bosses"]}
    dangling = [
        (r["ref"], cid)
        for r in rows + md.get("def_rows", [])
        for cid in re.findall(r"`(la_[a-z0-9_]+)`", r["status"])
        if cid not in valid_ids
    ]
    assert not dangling, f"LINALG1_STATEMENTS.md Game Status references unknown card IDs: {dangling[:5]}"
    declared_defs_total = sum(ch["declared_defs"] or 0 for ch in md["chapters"])
    assert declared_defs_total == 53 or len(md.get("def_rows", [])) == 53, (
        f"LINALG1_STATEMENTS.md must document 53 Definitions (declared={declared_defs_total}, def_rows={len(md.get('def_rows', []))})"
    )
    la_by_ref, _ = _count_by_ref([c for c in data["linalg1"]["cards"] if c.get("category") == "theorem"])
    missing_in_app = [r["ref"] for r in rows if r["ref"] not in la_by_ref]
    assert not missing_in_app, f"LINALG1_STATEMENTS.md refs missing in index.html: {missing_in_app[:10]}"
    return "LINALG1_STATEMENTS.md 60 results + 53 defs aligned with index.html"


def t1_f7_curriculum_audit_md_parity(data: dict[str, Any], _browser: Any) -> str:
    ca = parse_curriculum_audit()
    raw = ca["raw"]
    assert "46" in raw and "126" in raw and "53" in raw and "60" in raw, "CURRICULUM_AUDIT.md missing 1-to-1 totals"
    assert "ana_stage_8" in raw or "Chapter 8" in raw or "Ch. 8" in raw, "CURRICULUM_AUDIT.md missing Ana1 stage 8"
    assert "la_stage_6" in raw or "App. B" in raw, "CURRICULUM_AUDIT.md missing LA1 stage 6 / App. B"
    # Verify stale pre-expansion starter/theorem inventory numbers are not declared in active sections
    ana_section = "\n".join(v for k, v in ca["sections"].items() if k.startswith("analysis1::"))
    la_section = "\n".join(v for k, v in ca["sections"].items() if k.startswith("linalg1::"))
    assert "126" in ana_section and "50" in ana_section, "CURRICULUM_AUDIT Course 1 missing 50 starters / 126 theorems"
    assert "60" in la_section and "57" in la_section, "CURRICULUM_AUDIT Course 2 missing 57 starters / 60 theorems"
    stale_ana = [tok for tok in ("19 Theorems", "7 Stages") if tok in ana_section]
    stale_la = [tok for tok in ("19 Theorems", "4 Stages") if tok in la_section]
    assert not stale_ana, f"CURRICULUM_AUDIT Course 1 still contains stale pre-expansion counts: {stale_ana}"
    assert not stale_la, f"CURRICULUM_AUDIT Course 2 still contains stale pre-expansion counts: {stale_la}"
    return "CURRICULUM_AUDIT.md matches 50/126 and 57/60 counts without stale pre-expansion headings"


def t1_f7_verify_trivial_expected_counts(_data: dict[str, Any], _browser: Any) -> str:
    try:
        src = VERIFY_TRIVIAL_PATH.read_text(encoding="utf-8")
    except PermissionError as exc:
        raise AssertionError(f"Cannot read verify_trivial.py (sandbox blocked?): {exc}") from exc
    ana_ok = (
        re.search(r"""['"]def_starters['"]\s*:\s*46\b""", src)
        and re.search(r"""['"]theorems['"]\s*:\s*126\b""", src)
        and re.search(r"""['"]stages['"]\s*:\s*8\b""", src)
    )
    assert ana_ok, "verify_trivial.py EXPECTED_COUNTS not updated for Analysis 1 (46/126/8)"
    la_ok = (
        re.search(r"""['"]def_starters['"]\s*:\s*53\b""", src)
        and re.search(r"""['"]theorems['"]\s*:\s*60\b""", src)
        and re.search(r"""['"]stages['"]\s*:\s*6\b""", src)
    )
    assert la_ok, "verify_trivial.py EXPECTED_COUNTS not updated for LinAlg 1 (53/60/6)"
    assert re.search(r"""missing required locale ['"]de['"]""", src), "verify_trivial.py missing de-required locale rule"
    return "verify_trivial.py EXPECTED_COUNTS and de-locale rule verified"


def t1_f7_companion_docs_zero_eszett(_data: dict[str, Any], _browser: Any) -> str:
    for p in (ANALYSIS1_MD_PATH, LINALG1_MD_PATH, CURRICULUM_AUDIT_PATH):
        txt = p.read_text(encoding="utf-8")
        if p == CURRICULUM_AUDIT_PATH:
            txt = _strip_audit_meta_eszett(txt)
        assert "ß" not in txt and "ẞ" not in txt, f"Found Eszett in {p.name}"
    return "0 Eszett in ANALYSIS1_STATEMENTS.md, LINALG1_STATEMENTS.md, CURRICULUM_AUDIT.md"


# ---------------------------------------------------------------------------
# F8: Single-File Runtime, Babel tsx, KaTeX, Synthesis, Switch, Boss Arena (5 tests)
# ---------------------------------------------------------------------------


def t1_f8_cdp_babel_compile_and_katex_mount(_data: dict[str, Any], browser: Any) -> str:
    info = browser.new_clean_session()
    assert info["readyState"] == "complete"
    assert info["rootChildren"] >= 1
    assert info["hasReact"] and info["hasReactDOM"] and info["hasKatex"] and info["babelVersion"]
    stats = browser.assert_katex_clean("f8_mount")
    browser.assert_runtime_clean("f8_mount")
    return f"Babel {info['babelVersion']}, {info['mathCards']} cards, {stats['katex']} KaTeX nodes, 0 errors"


def t1_f8_cdp_ana1_synthesis_and_drawer(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in ana["cards"]}
    recipe = find_craftable_recipe(ana, stage_limit=0)
    assert recipe is not None, "No craftable Stage 1 recipe in ANALYSIS1_COURSE"

    res = browser.synthesize_pair(
        card_map[recipe["inputs"][0]],
        card_map[recipe["inputs"][1]],
        ui,
        "de",
        close_drawer_if_opened=False,
    )
    assert res["kind"] == "new_discovery", f"Expected new_discovery, got {res['kind']}"
    assert res["hasPop"], "Expected .animate-pop on new_discovery banner"
    assert res["drawerOpened"], "Expected DiscoveryDrawer to auto-open"
    assert res["drawerKatexCount"] > 0 and res["drawerKatexErrors"] == 0, f"Drawer KaTeX invalid: {res}"
    browser.close_drawer(ui, "de")

    ls = browser.get_local_storage_state(ana["courseId"])
    assert ls["progress"] and recipe["outputCardId"] in ls["progress"]["unlockedIds"], (
        f"Output {recipe['outputCardId']} not persisted in localStorage"
    )
    browser.assert_katex_clean("f8_ana1_synth")
    browser.assert_runtime_clean("f8_ana1_synth")
    return f"Synthesized {recipe['outputCardId']} via Tap-to-Slot + verified DiscoveryDrawer & localStorage"


def t1_f8_cdp_course_switch_and_la1_synthesis(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    la = data["linalg1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in la["cards"]}

    browser.select_course(la, "de")
    recipe = find_craftable_recipe(la, stage_limit=0)
    assert recipe is not None, "No craftable Stage 1 recipe in LINALG1_COURSE"

    res = browser.synthesize_pair(card_map[recipe["inputs"][0]], card_map[recipe["inputs"][1]], ui, "de")
    assert res["kind"] == "new_discovery", f"Expected new_discovery in LA1, got {res['kind']}"
    ls = browser.get_local_storage_state(la["courseId"])
    assert ls["activeCourse"] == la["courseId"]
    assert recipe["outputCardId"] in ls["progress"]["unlockedIds"]
    browser.assert_katex_clean("f8_la1_synth")
    browser.assert_runtime_clean("f8_la1_synth")
    return f"Switched to {la['courseId']} and synthesized {recipe['outputCardId']}"


def t1_f8_cdp_boss_arena_launch_both_courses(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ui = data["ui_text"]
    for key in ("analysis1", "linalg1"):
        course = data[key]
        browser.select_course(course, "de")
        browser.set_sandbox_mode(True, ui, "de", course["courseId"])
        boss = course["bosses"][0]
        browser.unlock_targets_via_ui(course, boss["requiredTheoremIds"], ui, "de")
        browser.enter_boss_arena(boss, ui, "de")
        browser.assert_katex_clean(f"f8_boss_{course['courseId']}")
        browser.assert_runtime_clean(f"f8_boss_{course['courseId']}")
        browser.open_tab("atelier", ui, "de")
    return "Launched Tier 1 Boss Arena in both Analysis 1 and Lineare Algebra I cleanly"


def t1_f8_cdp_hint_and_chapter_filter(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    hint = browser.click_hint(ui, "de")
    assert hint["hintGlowCount"] >= 1, f"Expected >=1 .hint-glow card, got {hint}"

    stage1_title = resolve_localized(ana["chapterStages"][0]["shortTitle"], "de")
    browser.select_stage_filter(stage1_title, ui, "de", sandbox_mode=False)
    browser.select_category_filter("axiom", ui, "de")
    visible = browser.eval_js("return document.querySelectorAll('.math-card').length;")
    assert visible > 0, "Expected visible Stage 1 axiom cards after filtering"
    browser.assert_katex_clean("f8_hint_filter")
    browser.assert_runtime_clean("f8_hint_filter")
    return f"Hint glowed ({hint['hintGlowCount']} card) & Stage 1 axiom filter rendered {visible} cards"


def get_tests() -> list[tuple[str, str, bool, TestFn]]:
    """Return list of (test_id, feature, needs_browser, fn)."""
    return [
        # F1 (5)
        ("t1_f1_ana_card_and_recipe_counts", "F1", False, t1_f1_ana_card_and_recipe_counts),
        ("t1_f1_ana_all_46_defs_1to1", "F1", False, t1_f1_ana_all_46_defs_1to1),
        ("t1_f1_ana_all_126_stmts_1to1", "F1", False, t1_f1_ana_all_126_stmts_1to1),
        ("t1_f1_ana_zero_merged_cards", "F1", False, t1_f1_ana_zero_merged_cards),
        ("t1_f1_ana_catalysts_decoupled", "F1", False, t1_f1_ana_catalysts_decoupled),
        # F2 (5)
        ("t1_f2_la_card_and_recipe_counts", "F2", False, t1_f2_la_card_and_recipe_counts),
        ("t1_f2_la_all_60_results_1to1", "F2", False, t1_f2_la_all_60_results_1to1),
        ("t1_f2_la_53_defs_chapter_distribution", "F2", False, t1_f2_la_53_defs_chapter_distribution),
        ("t1_f2_la_zero_merged_cards", "F2", False, t1_f2_la_zero_merged_cards),
        ("t1_f2_la_app_b_chapter_and_stage", "F2", False, t1_f2_la_app_b_chapter_and_stage),
        # F3 (6)
        ("t1_f3_ana_recipes_valid_unique", "F3", False, t1_f3_ana_recipes_valid_unique),
        ("t1_f3_la_recipes_valid_unique", "F3", False, t1_f3_la_recipes_valid_unique),
        ("t1_f3_dag_reachability_both_courses", "F3", False, t1_f3_dag_reachability_both_courses),
        ("t1_f3_stage_counts_and_partition", "F3", False, t1_f3_stage_counts_and_partition),
        ("t1_f3_strict_chapter_monotonicity", "F3", False, t1_f3_strict_chapter_monotonicity),
        ("t1_f3_sequential_campaign_deadlock_free", "F3", False, t1_f3_sequential_campaign_deadlock_free),
        # F4 (5)
        ("t1_f4_zero_eszett_anywhere", "F4", False, t1_f4_zero_eszett_anywhere),
        ("t1_f4_de_required_nonempty_all_cards_recipes", "F4", False, t1_f4_de_required_nonempty_all_cards_recipes),
        ("t1_f4_schlein_notation_conventions", "F4", False, t1_f4_schlein_notation_conventions),
        ("t1_f4_kresch_notation_conventions", "F4", False, t1_f4_kresch_notation_conventions),
        ("t1_f4_clean_room_no_stubs_or_todos", "F4", False, t1_f4_clean_room_no_stubs_or_todos),
        # F5 (5)
        ("t1_f5_ui_text_exact_parity", "F5", False, t1_f5_ui_text_exact_parity),
        ("t1_f5_course_meta_and_stages_trilingual", "F5", False, t1_f5_course_meta_and_stages_trilingual),
        ("t1_f5_near_misses_and_bosses_localized", "F5", False, t1_f5_near_misses_and_bosses_localized),
        ("t1_f5_default_locale_is_de", "F5", False, t1_f5_default_locale_is_de),
        ("t1_f5_cdp_locale_switch_and_fallback", "F5", True, t1_f5_cdp_locale_switch_and_fallback),
        # F6 (5)
        ("t1_f6_boss_counts_tiers_unique_ids", "F6", False, t1_f6_boss_counts_tiers_unique_ids),
        ("t1_f6_boss_required_theorems_valid", "F6", False, t1_f6_boss_required_theorems_valid),
        ("t1_f6_boss_phase1_to_3_integrity", "F6", False, t1_f6_boss_phase1_to_3_integrity),
        ("t1_f6_near_misses_valid_and_disjoint", "F6", False, t1_f6_near_misses_valid_and_disjoint),
        ("t1_f6_near_misses_latex_and_text_valid", "F6", False, t1_f6_near_misses_latex_and_text_valid),
        # F7 (5)
        ("t1_f7_analysis1_statements_md_1to1", "F7", False, t1_f7_analysis1_statements_md_1to1),
        ("t1_f7_linalg1_statements_md_1to1", "F7", False, t1_f7_linalg1_statements_md_1to1),
        ("t1_f7_curriculum_audit_md_parity", "F7", False, t1_f7_curriculum_audit_md_parity),
        ("t1_f7_verify_trivial_expected_counts", "F7", False, t1_f7_verify_trivial_expected_counts),
        ("t1_f7_companion_docs_zero_eszett", "F7", False, t1_f7_companion_docs_zero_eszett),
        # F8 (5)
        ("t1_f8_cdp_babel_compile_and_katex_mount", "F8", True, t1_f8_cdp_babel_compile_and_katex_mount),
        ("t1_f8_cdp_ana1_synthesis_and_drawer", "F8", True, t1_f8_cdp_ana1_synthesis_and_drawer),
        ("t1_f8_cdp_course_switch_and_la1_synthesis", "F8", True, t1_f8_cdp_course_switch_and_la1_synthesis),
        ("t1_f8_cdp_boss_arena_launch_both_courses", "F8", True, t1_f8_cdp_boss_arena_launch_both_courses),
        ("t1_f8_cdp_hint_and_chapter_filter", "F8", True, t1_f8_cdp_hint_and_chapter_filter),
    ]
