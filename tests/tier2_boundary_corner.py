"""Tier 2: Boundary, Corner-Case & Negative/Robustness Tests (F1-F8, >=5 per area, >=40 total).

Opaque-box BVA, LaTeX/TS syntax checks, split-card distinctness, and browser negative tests.
"""

from __future__ import annotations

import json
import re
from typing import Any, Callable

from cdp_harness import _normalize_plain
from course_loader import (
    ANA1_ALL_NUMS,
    ANA1_DEF_NUMS,
    CURRICULUM_AUDIT_PATH,
    LA1_DEF_COUNTS_BY_CHAPTER,
    LA1_RESULT_NUMS,
    WORKSPACE_ROOT,
    check_inline_math_braces,
    check_latex_braces,
    check_math_delimiters,
    extract_card_citations,
    find_craftable_recipe,
    find_disallowed_ts_data_syntax,
    find_easiest_near_miss,
    find_merged_citation_reasons,
    find_non_recipe_pair,
    minimal_recipe_chain,
    parse_analysis1_statements,
    parse_curriculum_audit,
    parse_linalg1_statements,
    parse_ts_object_literal,
    resolve_card_text,
)

TestFn = Callable[[dict[str, Any], Any], str]


# ---------------------------------------------------------------------------
# F1: Analysis 1 Boundary & Split Checks (5 tests)
# ---------------------------------------------------------------------------


def t2_f1_ana_chapter_breakdown_exact(data: dict[str, Any], _browser: Any) -> str:
    expected_defs = {1: 9, 2: 9, 3: 10, 4: 4, 5: 7, 6: 1, 7: 4, 8: 2}
    expected_stmts = {1: 3, 2: 23, 3: 15, 4: 18, 5: 16, 6: 6, 7: 31, 8: 14}
    got_defs = {ch: 0 for ch in range(1, 9)}
    got_stmts = {ch: 0 for ch in range(1, 9)}

    for c in data["analysis1"]["cards"]:
        ref = str(c.get("chapterRef", ""))
        m = re.match(r"^Ch\.\s*(\d+)\b", ref)
        if c.get("category") == "axiom" and c.get("isStarter"):
            assert m and int(m.group(1)) in got_defs, f"Unexpected Ana1 axiom chapterRef {ref!r} on {c['id']}"
            got_defs[int(m.group(1))] += 1
        elif c.get("category") == "theorem" and not c.get("isStarter"):
            assert m and int(m.group(1)) in got_stmts, f"Unexpected Ana1 theorem chapterRef {ref!r} on {c['id']}"
            got_stmts[int(m.group(1))] += 1

    assert got_defs == expected_defs, f"Ana1 Def chapter counts {got_defs} != {expected_defs}"
    assert got_stmts == expected_stmts, f"Ana1 Stmt chapter counts {got_stmts} != {expected_stmts}"
    return "Ana1 Defs (9,9,10,4,7,1,4,2) and Stmts (3,23,15,18,16,6,31,14) exact"


def t2_f1_ana_chapter_ref_prefixes_valid(data: dict[str, Any], _browser: Any) -> str:
    ana = data["analysis1"]
    ch_keys = [ch["key"] for ch in ana["chapters"]]
    bad = [
        f"{c['id']}:{c.get('chapterRef')!r}"
        for c in ana["cards"]
        if c.get("category") != "auxiliary" and not any(str(c.get("chapterRef", "")).startswith(k) for k in ch_keys)
    ]
    assert not bad, f"Ana1 cards with unmatched chapterRef prefix: {bad[:10]}"
    return f"All non-auxiliary Ana1 cards match chapter keys {ch_keys}"


def t2_f1_ana_unique_ids_and_formula_latex(data: dict[str, Any], _browser: Any) -> str:
    cards = data["analysis1"]["cards"]
    ids = [c["id"] for c in cards]
    dups = [cid for cid in set(ids) if ids.count(cid) > 1]
    assert not dups, f"Duplicate Ana1 card IDs: {dups}"
    issues: list[str] = []
    for c in cards:
        if c.get("category") in ("axiom", "theorem"):
            fl = c.get("formulaLatex", "")
            if not isinstance(fl, str) or not fl.strip():
                issues.append(f"{c['id']} empty formulaLatex")
            else:
                issues.extend(check_latex_braces(fl))
    assert not issues, f"Ana1 formulaLatex issues: {issues[:5]}"
    return f"{len(cards)} unique IDs and balanced formulaLatex braces"


def t2_f1_ana_no_phantom_numbers(data: dict[str, Any], _browser: Any) -> str:
    bad: list[str] = []
    for c in data["analysis1"]["cards"]:
        if c.get("category") in ("axiom", "theorem"):
            for ref in extract_card_citations(c):
                if ref not in ANA1_ALL_NUMS:
                    bad.append(f"{c['id']}:{ref}")
    assert not bad, f"Ana1 cards citing numbers outside 1.1-8.16: {bad}"
    return "0 out-of-range statement citations in Analysis 1"


def t2_f1_ana_split_groups_distinct_ids(data: dict[str, Any], _browser: Any) -> str:
    split_groups = [
        ("2.9", "2.10"),
        ("2.11", "2.12"),
        ("2.13", "2.14"),
        ("3.22", "3.23"),
        ("4.5", "4.7", "4.8"),
        ("4.11", "4.12"),
        ("5.19", "5.20"),
        ("5.21", "5.22"),
        ("6.1", "6.2"),
        ("8.1", "8.2", "8.3"),
    ]
    ref_to_ids: dict[str, set[str]] = {}
    for c in data["analysis1"]["cards"]:
        if c.get("category") in ("axiom", "theorem"):
            for r in extract_card_citations(c):
                ref_to_ids.setdefault(r, set()).add(c["id"])

    for grp in split_groups:
        mapped: list[str] = []
        for r in grp:
            ids = ref_to_ids.get(r, set())
            assert len(ids) == 1, f"Ana1 split ref {r} expected 1 card, got {ids}"
            mapped.append(next(iter(ids)))
        assert len(set(mapped)) == len(grp), f"Ana1 split group {grp} still shares card IDs: {mapped}"
    return f"All {len(split_groups)} previously merged Ana1 groups map to distinct card IDs"


# ---------------------------------------------------------------------------
# F2: Lineare Algebra I Boundary & Split Checks (5 tests)
# ---------------------------------------------------------------------------


def t2_f2_la_starters_no_result_claims(data: dict[str, Any], _browser: Any) -> str:
    violations: list[str] = []
    for c in data["linalg1"]["cards"]:
        if c.get("isStarter"):
            cits = [r for r in extract_card_citations(c) if r in LA1_RESULT_NUMS]
            if cits:
                violations.append(f"{c['id']}:{cits}")
    assert not violations, f"LA1 starter cards still claim numbered results: {violations}"
    return "0 LA1 starters claim numbered result citations"


def t2_f2_la_chapter_breakdown_results(data: dict[str, Any], _browser: Any) -> str:
    expected = {"Ch. 1": 18, "Ch. 2": 17, "Ch. 3": 14, "Ch. 4": 10, "App. B": 1}
    got = {k: 0 for k in expected}
    unknown: list[str] = []
    for c in data["linalg1"]["cards"]:
        if c.get("category") == "theorem" and not c.get("isStarter"):
            ref = str(c.get("chapterRef", ""))
            matched = [k for k in expected if ref.startswith(k)]
            if len(matched) == 1:
                got[matched[0]] += 1
            else:
                unknown.append(f"{c['id']}:{ref!r}")
    assert not unknown, f"LA1 theorem cards with unexpected chapterRef: {unknown}"
    assert got == expected, f"LA1 theorem counts {got} != {expected}"
    return "LA1 results distributed exactly (18, 17, 14, 10, 1 B.1)"


def t2_f2_la_unique_ids_and_formula_latex(data: dict[str, Any], _browser: Any) -> str:
    cards = data["linalg1"]["cards"]
    ids = [c["id"] for c in cards]
    dups = [cid for cid in set(ids) if ids.count(cid) > 1]
    assert not dups, f"Duplicate LA1 card IDs: {dups}"
    issues: list[str] = []
    for c in cards:
        if c.get("category") in ("axiom", "theorem"):
            fl = c.get("formulaLatex", "")
            if not isinstance(fl, str) or not fl.strip():
                issues.append(f"{c['id']} empty formulaLatex")
            else:
                issues.extend(check_latex_braces(fl))
    assert not issues, f"LA1 formulaLatex issues: {issues[:5]}"
    return f"{len(cards)} unique IDs and balanced formulaLatex braces"


def t2_f2_la_split_pairs_distinct_ids(data: dict[str, Any], _browser: Any) -> str:
    split_groups = [
        ("1.12", "1.13"),
        ("1.14", "1.15", "1.16"),
        ("2.2", "2.3"),
        ("2.6", "2.7"),
        ("2.12", "2.13"),
        ("2.15", "2.16"),
        ("3.5", "3.6"),
        ("3.8", "3.9"),
        ("4.2", "4.3"),
        ("4.4", "4.5"),
        ("4.9", "4.10"),
    ]
    ref_to_ids: dict[str, set[str]] = {}
    for c in data["linalg1"]["cards"]:
        if c.get("category") == "theorem":
            for r in extract_card_citations(c):
                ref_to_ids.setdefault(r, set()).add(c["id"])

    for grp in split_groups:
        mapped: list[str] = []
        for r in grp:
            ids = ref_to_ids.get(r, set())
            assert len(ids) == 1, f"LA1 split ref {r} expected 1 theorem card, got {ids}"
            mapped.append(next(iter(ids)))
        assert len(set(mapped)) == len(grp), f"LA1 split group {grp} shares card IDs: {mapped}"
    return f"All {len(split_groups)} previously merged LA1 groups map to distinct card IDs"


def t2_f2_la_no_fake_app_a_results(data: dict[str, Any], _browser: Any) -> str:
    bad: list[str] = []
    for c in data["linalg1"]["cards"]:
        if c.get("category") == "theorem":
            txt = resolve_card_text(c, "de")
            combined = f"{c.get('chapterRef', '')} {txt['title']} {txt['shortDesc']}"
            if re.search(r"\bA\.\d+\b", combined):
                bad.append(f"{c['id']}:{combined[:60]}")
    assert not bad, f"Unexpected Appendix A numbered theorem cards: {bad}"
    return "0 phantom Appendix A numbered results in LA1"


# ---------------------------------------------------------------------------
# F3: Synthesis DAG & TS Syntax Boundary Checks (5 tests)
# ---------------------------------------------------------------------------


def t2_f3_order_independence_and_no_starter_outputs(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        non_thms = {cd["id"] for cd in c["cards"] if cd.get("isStarter") or cd.get("category") == "auxiliary"}
        seen: set[tuple[str, str]] = set()
        for r in c["recipes"]:
            assert r["outputCardId"] not in non_thms, f"{key}: recipe {r['id']} outputs starter/aux"
            p = tuple(sorted(r["inputs"]))
            assert p not in seen, f"{key}: order-swapped duplicate recipe {p}"
            seen.add(p)
    return "All recipes symmetric/order-independent with zero starter/auxiliary outputs"


def t2_f3_stage_1_immediately_solvable(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        st1 = c["chapterStages"][0]
        s1_starters = set(st1["starterCardIds"])
        s1_thms = set(st1["theoremIds"])
        assert len(s1_starters) >= 1, f"{key}: Stage 1 has 0 starters"
        depth1 = [
            r["outputCardId"] for r in c["recipes"]
            if r["inputs"][0] in s1_starters and r["inputs"][1] in s1_starters and r["outputCardId"] in s1_thms
        ]
        assert len(depth1) >= 1, f"{key}: no Stage 1 theorem is craftable directly from Stage 1 starters"
    return "Stage 1 has immediate depth-1 craftable theorems in both courses"


def t2_f3_no_empty_stages(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        empty = [st["id"] for st in c["chapterStages"] if len(st.get("theoremIds", [])) == 0]
        assert not empty, f"{key}: stages with 0 theorems: {empty}"
    return "Every stage in both courses has >=1 theorem"


def t2_f3_recipe_math_delimiters_balanced(data: dict[str, Any], _browser: Any) -> str:
    issues: list[str] = []
    for key in ("analysis1", "linalg1"):
        for r in data[key]["recipes"]:
            for loc, val in r.get("reactionExplanation", {}).items():
                issues.extend(f"{r['id']}.{loc}: {m}" for m in check_math_delimiters(val))
    assert not issues, f"Unbalanced math delimiters in recipes: {issues[:5]}"
    return "All recipe reactionExplanations have balanced $ / $$ delimiters"


def t2_f3_ts_data_block_syntax_for_verifier(data: dict[str, Any], _browser: Any) -> str:
    all_issues: list[str] = []
    for name, block in data["raw_blocks"].items():
        for iss in find_disallowed_ts_data_syntax(block):
            all_issues.append(f"{name}: {iss}")
    for lineno, line in enumerate(data["script"].splitlines(), 1):
        if re.match(r"^(?:import|export)\s+", line.strip()):
            all_issues.append(f"Script line {lineno}: ES module statement")
    assert not all_issues, f"TS/verifier syntax violations: {all_issues[:5]}"
    return "Zero backticks, /* */ comments, or ES import/export in TS data blocks"


# ---------------------------------------------------------------------------
# F4: Locale, Notation & HTML Safety Boundary Checks (5 tests)
# ---------------------------------------------------------------------------


def t2_f4_optional_en_fr_well_formed(data: dict[str, Any], _browser: Any) -> str:
    issues: list[str] = []
    for key in ("analysis1", "linalg1"):
        for c in data[key]["cards"]:
            extra = set(c["text"]) - {"de", "en", "fr"}
            if extra:
                issues.append(f"{c['id']} unexpected locales {extra}")
            for loc in ("en", "fr"):
                if loc in c["text"]:
                    entry = c["text"][loc]
                    for fld in ("title", "shortDesc", "intuition"):
                        val = entry.get(fld, "")
                        if not isinstance(val, str) or not val.strip():
                            issues.append(f"{c['id']}.{loc}.{fld} empty")
                        else:
                            issues.extend(check_math_delimiters(val))
                            issues.extend(check_inline_math_braces(val))
        for r in data[key]["recipes"]:
            rexp = r["reactionExplanation"]
            extra = set(rexp) - {"de", "en", "fr"}
            if extra:
                issues.append(f"{r['id']} unexpected locales {extra}")
            for loc in ("en", "fr"):
                if loc in rexp:
                    val = rexp[loc]
                    if not isinstance(val, str) or not val.strip():
                        issues.append(f"{r['id']}.{loc} empty")
                    else:
                        issues.extend(check_math_delimiters(val))
                        issues.extend(check_inline_math_braces(val))
    assert not issues, f"Malformed optional en/fr fields: {issues[:5]}"
    return "All optional en/fr card and recipe fields well-formed"


def t2_f4_analysis1_semicolon_intervals(data: dict[str, Any], _browser: Any) -> str:
    raw = data["raw_blocks"]["ANALYSIS1_COURSE"]
    assert re.search(r"[\[(][^\]\)\n;]+;[^\]\)\n;]+[\])]", raw), (
        "Expected semicolon interval notation (a; b) / [a; b] in ANALYSIS1_COURSE"
    )
    french_open = re.findall(r"\][A-Za-z0-9\\]+\s*,\s*[A-Za-z0-9\\]+\[", raw)
    assert not french_open, f"Unexpected French-style ]a,b[ intervals in Ana1: {french_open[:5]}"
    return "Semicolon interval notation present with 0 French ]a,b[ intervals"


def t2_f4_kresch_charpoly_and_adjugate(data: dict[str, Any], _browser: Any) -> str:
    raw = data["raw_blocks"]["LINALG1_COURSE"]
    assert re.search(r"T\s*E_n\s*-\s*A|T\s*\\operatorname\{id\}", raw), (
        "Expected Kresch characteristic polynomial convention TE_n - A"
    )
    assert not re.search(r"\\lambda\s*I_n\s*-\s*A|\\operatorname\{adj\}", raw), (
        "Found non-Kresch \\lambda I_n - A or \\operatorname{adj} in LINALG1_COURSE"
    )
    assert "#" in raw, "Expected Kresch adjugate A^# notation in LINALG1_COURSE"
    return "Kresch P_A = det(TE_n - A) and A^# conventions verified"


def t2_f4_all_text_fields_math_delimiters(data: dict[str, Any], _browser: Any) -> str:
    issues: list[str] = []

    def _check_text(ctx: str, val: Any) -> None:
        for msg in check_math_delimiters(val):
            issues.append(f"{ctx}: {msg}")
        for msg in check_inline_math_braces(val):
            issues.append(f"{ctx}: {msg}")

    for key in ("analysis1", "linalg1"):
        c = data[key]
        for card in c["cards"]:
            for loc, txt in card.get("text", {}).items():
                for fld in ("title", "shortDesc", "intuition"):
                    _check_text(f"{card['id']}.{loc}.{fld}", txt.get(fld, ""))
        for r in c["recipes"]:
            for loc, val in r.get("reactionExplanation", {}).items():
                _check_text(f"{r['id']}.{loc}", val)
        for st in c["chapterStages"]:
            for loc, val in st["shortTitle"].items():
                _check_text(f"{st['id']}.shortTitle.{loc}", val)
            for loc, val in st["label"].items():
                _check_text(f"{st['id']}.label.{loc}", val)
        for nm in c["nearMisses"]:
            for loc, val in nm["explanation"].items():
                _check_text(f"nearMiss.{loc}", val)
        for b in c["bosses"]:
            for loc, val in b["title"].items():
                _check_text(f"{b['id']}.title.{loc}", val)
            for loc, val in b["problemStatement"].items():
                _check_text(f"{b['id']}.problem.{loc}", val)
            for h in b["phase1Hypotheses"]:
                for loc, val in h["text"].items():
                    _check_text(f"{b['id']}.{h['id']}.{loc}", val)
            for loc, val in b["phase2Target"]["explanation"].items():
                _check_text(f"{b['id']}.p2.{loc}", val)
            for loc, val in b["phase3Strike"]["victoryProofSkeleton"].items():
                _check_text(f"{b['id']}.p3.{loc}", val)
    assert not issues, f"Unbalanced math delimiters or inline braces across cards/recipes/stages/bosses/nearMisses: {issues[:5]}"
    return "All card, recipe, stage, boss, and near-miss texts have balanced $ / $$ delimiters and inline LaTeX braces"


def t2_f4_no_raw_html_or_script_in_cards(data: dict[str, Any], _browser: Any) -> str:
    bad: list[str] = []
    tag_re = re.compile(r"<\s*/?\s*(?:script|iframe|img|svg|div|span)\b", re.IGNORECASE)
    for key in ("analysis1", "linalg1"):
        for c in data[key]["cards"]:
            if tag_re.search(c.get("formulaLatex", "")):
                bad.append(f"{c['id']}.formulaLatex")
            for loc, txt in c["text"].items():
                for fld in ("title", "shortDesc", "intuition"):
                    if tag_re.search(txt.get(fld, "")):
                        bad.append(f"{c['id']}.{loc}.{fld}")
    assert not bad, f"Unexpected raw HTML/script tags in card fields: {bad}"
    return "0 raw HTML/script tag injections in card texts or formulas"


# ---------------------------------------------------------------------------
# F5: Multi-Language & Fallback Boundary / CDP Negative Tests (5 tests)
# ---------------------------------------------------------------------------


def t2_f5_ui_text_no_eszett_or_stub_markers(data: dict[str, Any], _browser: Any) -> str:
    ui = data["ui_text"]
    stub_re = re.compile(r"\b(?:TODO|FIXME|TBD)\b", re.IGNORECASE)
    for loc in ("de", "en", "fr"):
        for k, v in ui[loc].items():
            assert "ß" not in v and "ẞ" not in v, f"Eszett in UI_TEXT.{loc}.{k}"
            assert not stub_re.search(v), f"Stub marker in UI_TEXT.{loc}.{k}: {v!r}"
    return "UI_TEXT clean across de/en/fr (0 Eszett, 0 stubs)"


def t2_f5_no_duplicate_ui_text_keys(data: dict[str, Any], _browser: Any) -> str:
    parsed = parse_ts_object_literal(data["raw_blocks"]["UI_TEXT"], check_duplicate_keys=True)
    assert set(parsed) == {"de", "en", "fr"}
    return "Zero duplicate object keys in UI_TEXT"


def t2_f5_existing_translated_bosses_nearmisses_preserved(data: dict[str, Any], _browser: Any) -> str:
    preserved_core_ids = {
        "analysis1": [
            "ana_def_seq", "ana_def_series", "ana_def_cont", "ana_def_diff", "ana_def_riemann",
            "ana_cat_contra", "ana_cat_eps", "ana_cat_subseq", "ana_cat_aux",
            "ana_b1_aux", "ana_b2_aux", "ana_b3_aux", "ana_b4_aux",
        ],
        "linalg1": [
            "la_def_vs", "la_def_linmap", "la_def_basis", "la_def_eigen",
            "la_cat_induction", "la_cat_gauss", "la_cat_dim_count", "la_cat_poly",
            "la_b1_aux", "la_b2_aux", "la_b3_aux", "la_b4_aux",
        ],
    }
    for key in ("analysis1", "linalg1"):
        c = data[key]
        card_map = {cd["id"]: cd for cd in c["cards"]}
        for cid in preserved_core_ids[key]:
            assert cid in card_map, f"{key}: missing preserved core card {cid}"
            txt = card_map[cid].get("text", {})
            for loc in ("de", "en", "fr"):
                assert loc in txt, f"{key}: core card {cid} lost {loc} translation"
                for fld in ("title", "shortDesc", "intuition"):
                    assert str(txt[loc].get(fld, "")).strip(), f"{key}: core card {cid}.{loc}.{fld} empty"
        trilingual_cards = sum(
            1 for cd in c["cards"] if all(loc in cd.get("text", {}) for loc in ("de", "en", "fr"))
        )
        assert trilingual_cards >= 20, f"{key}: expected >=20 trilingual preserved cards, got {trilingual_cards}"
        for idx, nm in enumerate(c["nearMisses"]):
            for loc in ("de", "en", "fr"):
                assert nm["explanation"].get(loc, "").strip(), f"{key}: nearMiss #{idx} missing {loc}"
        for b in c["bosses"]:
            for loc in ("de", "en", "fr"):
                assert b["title"].get(loc, "").strip(), f"{key}:{b['id']} missing title.{loc}"
                assert b["problemStatement"].get(loc, "").strip(), f"{key}:{b['id']} missing problemStatement.{loc}"
                for h in b["phase1Hypotheses"]:
                    assert h["text"].get(loc, "").strip(), f"{key}:{b['id']}.{h['id']} missing {loc}"
                assert b["phase2Target"]["explanation"].get(loc, "").strip(), f"{key}:{b['id']} missing p2.{loc}"
                assert b["phase3Strike"]["victoryProofSkeleton"].get(loc, "").strip(), f"{key}:{b['id']} missing p3.{loc}"
    return "All core preserved cards, bosses, and near-misses retain full de/en/fr translations"


def t2_f5_cdp_search_de_card_under_en_fr(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ui = data["ui_text"]
    ana = data["analysis1"]
    de_only = [
        c for c in ana["cards"]
        if c.get("category") != "auxiliary" and "en" not in c.get("text", {}) and "fr" not in c.get("text", {})
    ]
    assert de_only, "Expected de-only expanded cards in ANALYSIS1_COURSE for fallback search check"
    de_starters = [c for c in de_only if c.get("isStarter")]
    target = de_starters[0] if de_starters else de_only[0]
    de_title = resolve_card_text(target, "de")["title"]

    browser.set_sandbox_mode(True, ui, "de", ana["courseId"])
    if not target.get("isStarter"):
        browser.unlock_targets_via_ui(ana, [target["id"]], ui, "de")
    for loc in ("en", "fr"):
        browser.set_locale(loc)
        browser.set_react_input(ui[loc]["searchPlaceholder"], de_title)
        browser.wait_until(
            f"""
            const ref = {json.dumps(target['chapterRef'])};
            return Array.from(document.querySelectorAll('.math-card')).some(c => c.textContent.includes(ref));
            """,
            timeout=5.0,
            desc=f"de-only card {target['id']} found under {loc}",
        )
        browser.set_react_input(ui[loc]["searchPlaceholder"], "")
        browser.assert_katex_clean(f"t2_f5_search_{loc}")
        browser.assert_runtime_clean(f"t2_f5_search_{loc}")
    return f"Searched de-only card {target['id']} under en & fr cleanly"


def t2_f5_cdp_discovery_drawer_de_fallback(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ui = data["ui_text"]
    ana = data["analysis1"]
    de_only_thms = [
        c for c in ana["cards"]
        if c.get("category") == "theorem" and "en" not in c.get("text", {}) and "fr" not in c.get("text", {})
    ]
    assert de_only_thms, "Expected de-only expanded theorem cards in ANALYSIS1_COURSE"
    starters = {c["id"] for c in ana["cards"] if c.get("isStarter")}
    target = min(de_only_thms, key=lambda c: len(minimal_recipe_chain(ana, [c["id"]], starters)))
    de_txt = resolve_card_text(target, "de")

    browser.set_sandbox_mode(True, ui, "de", ana["courseId"])
    browser.unlock_targets_via_ui(ana, [target["id"]], ui, "de")
    for loc in ("en", "fr"):
        browser.set_locale(loc)
        drawer = browser.inspect_card(target, ui, loc)
        assert drawer["katexCount"] > 0 and drawer["katexErrorCount"] == 0, f"Drawer KaTeX error under {loc}: {drawer}"
        norm_drawer = _normalize_plain(drawer.get("cleanText") or drawer["text"])
        norm_title = _normalize_plain(de_txt["title"])
        assert norm_title and norm_title in norm_drawer, (
            f"Expected de fallback title {de_txt['title']!r} in drawer under {loc}"
        )
        prose_chunks = [
            _normalize_plain(seg)
            for seg in re.split(r"\$\$[\s\S]*?\$\$|\$[^$\n]*?\$", de_txt["intuition"])
            if len(_normalize_plain(seg)) >= 8
        ]
        probe = max(prose_chunks, key=len) if prose_chunks else _normalize_plain(de_txt["intuition"])[:16]
        assert probe in norm_drawer, (
            f"Expected de fallback intuition segment {probe!r} in drawer under {loc}"
        )
        browser.close_drawer(ui, loc)
        browser.assert_runtime_clean(f"t2_f5_drawer_{loc}")
    return f"DiscoveryDrawer rendered de fallback for {target['id']} under en & fr"


# ---------------------------------------------------------------------------
# F6: Boss & Near-Miss Boundary / Negative CDP Tests (5 tests)
# ---------------------------------------------------------------------------


def t2_f6_ana_boss_4_citation_consistency(data: dict[str, Any], _browser: Any) -> str:
    ana = data["analysis1"]
    card_map = {c["id"]: c for c in ana["cards"]}
    boss4 = next((b for b in ana["bosses"] if b["id"] == "ana_boss_4"), None)
    assert boss4 is not None, "Missing ana_boss_4"
    cits = []
    for req_id in boss4["requiredTheoremIds"]:
        assert req_id in card_map and card_map[req_id]["category"] == "theorem", f"Invalid req {req_id}"
        cits.extend(extract_card_citations(card_map[req_id]))
    assert "6.1" in cits, f"Expected ana_boss_4 to reference Satz 6.1 (got citations {cits})"
    return f"ana_boss_4 references valid theorem IDs with citations {cits}"


def t2_f6_la_bosses_1_and_2_valid_split_ids(data: dict[str, Any], _browser: Any) -> str:
    la = data["linalg1"]
    card_map = {c["id"]: c for c in la["cards"]}
    for bid in ("la_boss_1", "la_boss_2"):
        b = next((x for x in la["bosses"] if x["id"] == bid), None)
        assert b is not None, f"Missing {bid}"
        for req_id in b["requiredTheoremIds"]:
            assert req_id in card_map and card_map[req_id]["category"] == "theorem", f"{bid}: invalid req {req_id}"
            reasons = find_merged_citation_reasons(card_map[req_id])
            assert not reasons, f"{bid}: required theorem {req_id} is still merged: {reasons}"
    return "la_boss_1 and la_boss_2 reference valid non-merged theorem IDs"


def t2_f6_near_misses_no_self_or_duplicate_pairs(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        card_map = {cd["id"]: cd for cd in c["cards"]}
        seen: set[tuple[str, str]] = set()
        for idx, nm in enumerate(c["nearMisses"]):
            a, b = nm["inputs"]
            assert a != b, f"{key}: nearMiss #{idx} is self-pair {a}"
            assert a in card_map and b in card_map, f"{key}: nearMiss #{idx} invalid ID {(a, b)}"
            pair = tuple(sorted((a, b)))
            assert pair not in seen, f"{key}: duplicate nearMiss pair {pair}"
            seen.add(pair)
    return "0 self-pairs or duplicate pairs across all near-misses"


def t2_f6_auxiliary_cards_excluded_from_recipes_and_stages(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        aux = {cd["id"] for cd in c["cards"] if cd.get("category") == "auxiliary"}
        for r in c["recipes"]:
            assert r["outputCardId"] not in aux and r["inputs"][0] not in aux and r["inputs"][1] not in aux, (
                f"{key}: auxiliary card used in recipe {r['id']}"
            )
        for st in c["chapterStages"]:
            assert not (set(st["starterCardIds"]) & aux) and not (set(st["theoremIds"]) & aux), (
                f"{key}: auxiliary card in stage {st['id']}"
            )
    return "All auxiliary cards strictly excluded from recipes and stages"


def t2_f6_cdp_near_miss_and_no_reaction_banners(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    browser.set_sandbox_mode(True, ui, "de", ana["courseId"])
    starters = {c["id"] for c in ana["cards"] if c.get("isStarter")}

    nm, nm_chain, nm_a, nm_b = find_easiest_near_miss(ana, starters)
    if nm_chain:
        browser.unlock_targets_via_ui(ana, nm["inputs"], ui, "de")
    before = browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"]

    nm_res = browser.synthesize_pair(nm_a, nm_b, ui, "de")
    assert nm_res["kind"] == "near_miss" and nm_res["hasShake"], f"Expected shake near_miss, got {nm_res}"
    assert nm_res["bannerKatexCount"] > 0, "Expected KaTeX counterexample in near-miss banner"
    after_nm = browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"]
    assert len(after_nm) == len(before), "Near-miss mutated unlockedIds!"

    nr_pair = find_non_recipe_pair(ana, set(after_nm))
    assert nr_pair is not None, "Could not find non-recipe pair"
    nr_res = browser.synthesize_pair(nr_pair[0], nr_pair[1], ui, "de")
    assert nr_res["kind"] == "no_reaction" and nr_res["hasShake"], f"Expected shake no_reaction, got {nr_res}"
    after_nr = browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"]
    assert len(after_nr) == len(before), "No-reaction mutated unlockedIds!"
    browser.assert_katex_clean("t2_f6_negative_banners")
    browser.assert_runtime_clean("t2_f6_negative_banners")
    return "Verified near_miss & no_reaction shake banners with unchanged unlockedIds"


# ---------------------------------------------------------------------------
# F7: Companion Docs & Parser Boundary Checks (5 tests)
# ---------------------------------------------------------------------------


def t2_f7_analysis1_md_per_chapter_counts(_data: dict[str, Any], _browser: Any) -> str:
    expected = {1: 12, 2: 32, 3: 25, 4: 22, 5: 23, 6: 7, 7: 35, 8: 16}
    md = parse_analysis1_statements()
    got = {ch["chapter"]: len(ch["rows"]) for ch in md["chapters"]}
    assert got == expected, f"ANALYSIS1_STATEMENTS.md chapter counts {got} != {expected}"
    return "ANALYSIS1_STATEMENTS.md per-chapter counts (12,32,25,22,23,7,35,16) exact"


def t2_f7_linalg1_md_per_chapter_counts(_data: dict[str, Any], _browser: Any) -> str:
    md = parse_linalg1_statements()
    got_res = {ch["chapter"]: len(ch["rows"]) for ch in md["chapters"]}
    expected_res: dict[int | str, int] = (
        {1: 18, 2: 17, 3: 14, 4: 10, "App. B": 1}
        if "App. B" in got_res
        else {1: 18, 2: 17, 3: 14, 4: 11}
    )
    assert got_res == expected_res, f"LINALG1_STATEMENTS.md chapter result counts {got_res} != {expected_res}"
    got_defs = {ch["chapter"]: ch["declared_defs"] for ch in md["chapters"] if isinstance(ch["chapter"], int)}
    assert got_defs == LA1_DEF_COUNTS_BY_CHAPTER, f"LINALG1_STATEMENTS.md declared defs {got_defs} != {LA1_DEF_COUNTS_BY_CHAPTER}"
    return f"LINALG1_STATEMENTS.md results {got_res} and defs {got_defs} exact"


def t2_f7_curriculum_audit_backticked_ids_exist(data: dict[str, Any], _browser: Any) -> str:
    ca = parse_curriculum_audit()
    ana_ids = (
        {c["id"] for c in data["analysis1"]["cards"]}
        | {b["id"] for b in data["analysis1"]["bosses"]}
        | {h["cardId"] for b in data["analysis1"]["bosses"] for h in b["phase1Hypotheses"]}
        | {h["id"] for b in data["analysis1"]["bosses"] for h in b["phase1Hypotheses"]}
        | {s["id"] for s in data["analysis1"]["chapterStages"]}
    )
    la_ids = (
        {c["id"] for c in data["linalg1"]["cards"]}
        | {b["id"] for b in data["linalg1"]["bosses"]}
        | {h["cardId"] for b in data["linalg1"]["bosses"] for h in b["phase1Hypotheses"]}
        | {h["id"] for b in data["linalg1"]["bosses"] for h in b["phase1Hypotheses"]}
        | {s["id"] for s in data["linalg1"]["chapterStages"]}
    )
    missing_ana = sorted(ca["ana_backticked_ids"] - ana_ids)
    missing_la = sorted(ca["la_backticked_ids"] - la_ids)
    assert not missing_ana and not missing_la, (
        f"CURRICULUM_AUDIT.md backticked IDs missing in index.html: ana={missing_ana}, la={missing_la}"
    )
    return f"All backticked IDs in CURRICULUM_AUDIT.md valid ({len(ca['ana_backticked_ids'])} Ana, {len(ca['la_backticked_ids'])} LA)"


def t2_f7_no_duplicate_keys_in_course_blocks(data: dict[str, Any], _browser: Any) -> str:
    for name in ("UI_TEXT", "ANALYSIS1_COURSE", "LINALG1_COURSE"):
        parse_ts_object_literal(data["raw_blocks"][name], check_duplicate_keys=True)
    # Adversarial LaTeX set-builder test ensuring lexer preserves `{A : ...}` inside strings
    adv = r"{ id: 'x', formula: '\\{A : A \\subset M\\}', trailing: [1,], }"
    parsed = parse_ts_object_literal(adv, check_duplicate_keys=True)
    assert parsed["formula"] == r"\{A : A \subset M\}" and parsed["trailing"] == [1], f"parsed={parsed}"
    return "0 duplicate keys in UI_TEXT/ANALYSIS1_COURSE/LINALG1_COURSE + lexer verified"


def t2_f7_no_teamwork_metadata_in_workspace(_data: dict[str, Any], _browser: Any) -> str:
    forbidden = WORKSPACE_ROOT / ".agents"
    assert not forbidden.exists(), f"Forbidden teamwork metadata folder inside workspace: {forbidden}"
    return "No .agents directory inside workspace"


# ---------------------------------------------------------------------------
# F8: Browser UI Boundary & Negative Robustness Tests (5 tests)
# ---------------------------------------------------------------------------


def t2_f8_cdp_tap_same_card_deselects_and_clear_slots(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    card0 = next(c for c in ana["cards"] if c["id"] in ana["chapterStages"][0]["starterCardIds"])

    browser.click_card(card0, ui, "de")
    rings = browser.eval_js("return document.querySelectorAll('.math-card.ring-2').length;")
    assert rings == 1, f"Expected 1 card selected in Slot A, got {rings}"

    # Clicking the same card again via Tap-to-Slot deselects it cleanly
    browser.click_card(card0, ui, "de")
    rings_after = browser.eval_js("return document.querySelectorAll('.math-card.ring-2').length;")
    assert rings_after == 0, f"Expected Slot A deselected on second click, got {rings_after}"

    # Fill Slot A, then click Clear button
    browser.click_card(card0, ui, "de")
    browser.clear_slots_if_needed(ui, "de")
    rings_cleared = browser.eval_js("return document.querySelectorAll('.math-card.ring-2').length;")
    assert rings_cleared == 0, f"Expected Clear button to clear Slot A, got {rings_cleared}"
    browser.assert_runtime_clean("t2_f8_deselect")
    return "Tap-same-card deselect and Clear button verified"


def t2_f8_cdp_already_known_banner_no_auto_drawer(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in ana["cards"]}
    recipe = find_craftable_recipe(ana, stage_limit=0)
    assert recipe is not None, "No craftable Stage 1 recipe in ANALYSIS1_COURSE for already_known test"
    a, b = card_map[recipe["inputs"][0]], card_map[recipe["inputs"][1]]

    first = browser.synthesize_pair(a, b, ui, "de", close_drawer_if_opened=True)
    assert first["kind"] == "new_discovery"
    second = browser.synthesize_pair(a, b, ui, "de", close_drawer_if_opened=False)
    assert second["kind"] == "already_known", f"Expected already_known on repeat synthesis, got {second}"
    assert second["hasPop"], "Expected .animate-pop on already_known"
    assert not second["drawerOpened"], "DiscoveryDrawer must NOT auto-open on already_known"
    browser.assert_runtime_clean("t2_f8_already_known")
    return "Repeat synthesis triggered alreadyKnown banner without auto-opening Drawer"


def t2_f8_cdp_zero_matches_search_state(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ui = data["ui_text"]
    ph = ui["de"]["searchPlaceholder"]
    no_matches = ui["de"]["noMatches"]

    before_count = browser.eval_js("return document.querySelectorAll('.math-card').length;")
    browser.set_react_input(ph, "zzzz_nonexistent_theorem_9999")
    browser.wait_until(
        f"return document.body.innerText.includes({json.dumps(no_matches)});",
        timeout=5.0,
        desc="noMatches empty state",
    )
    during_count = browser.eval_js("return document.querySelectorAll('.math-card').length;")
    assert during_count == 0
    browser.set_react_input(ph, "")
    browser.wait_until(
        f"return document.querySelectorAll('.math-card').length === {before_count};",
        timeout=5.0,
        desc="restored card grid",
    )
    browser.assert_runtime_clean("t2_f8_zero_matches")
    return f"Impossible search rendered noMatches & cleared back to {before_count} cards"


def t2_f8_cdp_reset_cancel_and_confirm(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in ana["cards"]}
    recipe = find_craftable_recipe(ana, stage_limit=0)
    assert recipe is not None, "No craftable Stage 1 recipe in ANALYSIS1_COURSE for reset_cancel_and_confirm test"

    browser.set_locale("en")
    browser.synthesize_pair(card_map[recipe["inputs"][0]], card_map[recipe["inputs"][1]], ui, "en")
    out_id = recipe["outputCardId"]

    # Cancel reset -> discovered theorem must remain
    browser.reset_progress(ui, "en", confirm=False)
    ls_cancel = browser.get_local_storage_state(ana["courseId"])
    assert out_id in ls_cancel["progress"]["unlockedIds"], "Cancel reset wiped progress!"

    # Confirm reset -> discovered theorem removed, locale preserved
    browser.reset_progress(ui, "en", confirm=True)
    ls_confirm = browser.get_local_storage_state(ana["courseId"])
    assert out_id not in ls_confirm["progress"]["unlockedIds"], "Confirm reset failed to clear discovered card!"
    assert ls_confirm["progress"]["locale"] == "en", "Confirm reset failed to preserve locale!"
    browser.assert_runtime_clean("t2_f8_reset")
    return "Reset Cancel preserved progress; Reset Confirm wiped discoveries while preserving locale"


def t2_f8_cdp_locked_stage_and_locked_boss_disabled(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    s2_title = ana["chapterStages"][1]["shortTitle"]["de"]
    s2_disabled = browser.eval_js(
        f"""
        const needle = {json.dumps(s2_title)};
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes(needle));
        return Boolean(btn && btn.disabled);
        """
    )
    assert s2_disabled, f"Expected Stage 2 filter pill ({s2_title}) to be disabled on fresh Campaign session"

    browser.open_tab("bosses", ui, "de")
    boss_locked_cnt = browser.eval_js(
        f"""
        const lbl = {json.dumps(ui['de']['bossLocked'])};
        return Array.from(document.querySelectorAll('main button')).filter(b => b.disabled && b.textContent.includes(lbl)).length;
        """
    )
    assert boss_locked_cnt == len(ana["bosses"]), f"Expected all {len(ana['bosses'])} bosses disabled on fresh start, got {boss_locked_cnt}"
    browser.assert_runtime_clean("t2_f8_locked")
    return f"Stage 2+ pill and all {boss_locked_cnt} Boss buttons disabled on fresh Campaign start"


def get_tests() -> list[tuple[str, str, bool, TestFn]]:
    return [
        # F1 (5)
        ("t2_f1_ana_chapter_breakdown_exact", "F1", False, t2_f1_ana_chapter_breakdown_exact),
        ("t2_f1_ana_chapter_ref_prefixes_valid", "F1", False, t2_f1_ana_chapter_ref_prefixes_valid),
        ("t2_f1_ana_unique_ids_and_formula_latex", "F1", False, t2_f1_ana_unique_ids_and_formula_latex),
        ("t2_f1_ana_no_phantom_numbers", "F1", False, t2_f1_ana_no_phantom_numbers),
        ("t2_f1_ana_split_groups_distinct_ids", "F1", False, t2_f1_ana_split_groups_distinct_ids),
        # F2 (5)
        ("t2_f2_la_starters_no_result_claims", "F2", False, t2_f2_la_starters_no_result_claims),
        ("t2_f2_la_chapter_breakdown_results", "F2", False, t2_f2_la_chapter_breakdown_results),
        ("t2_f2_la_unique_ids_and_formula_latex", "F2", False, t2_f2_la_unique_ids_and_formula_latex),
        ("t2_f2_la_split_pairs_distinct_ids", "F2", False, t2_f2_la_split_pairs_distinct_ids),
        ("t2_f2_la_no_fake_app_a_results", "F2", False, t2_f2_la_no_fake_app_a_results),
        # F3 (5)
        ("t2_f3_order_independence_and_no_starter_outputs", "F3", False, t2_f3_order_independence_and_no_starter_outputs),
        ("t2_f3_stage_1_immediately_solvable", "F3", False, t2_f3_stage_1_immediately_solvable),
        ("t2_f3_no_empty_stages", "F3", False, t2_f3_no_empty_stages),
        ("t2_f3_recipe_math_delimiters_balanced", "F3", False, t2_f3_recipe_math_delimiters_balanced),
        ("t2_f3_ts_data_block_syntax_for_verifier", "F3", False, t2_f3_ts_data_block_syntax_for_verifier),
        # F4 (5)
        ("t2_f4_optional_en_fr_well_formed", "F4", False, t2_f4_optional_en_fr_well_formed),
        ("t2_f4_analysis1_semicolon_intervals", "F4", False, t2_f4_analysis1_semicolon_intervals),
        ("t2_f4_kresch_charpoly_and_adjugate", "F4", False, t2_f4_kresch_charpoly_and_adjugate),
        ("t2_f4_all_text_fields_math_delimiters", "F4", False, t2_f4_all_text_fields_math_delimiters),
        ("t2_f4_no_raw_html_or_script_in_cards", "F4", False, t2_f4_no_raw_html_or_script_in_cards),
        # F5 (5)
        ("t2_f5_ui_text_no_eszett_or_stub_markers", "F5", False, t2_f5_ui_text_no_eszett_or_stub_markers),
        ("t2_f5_no_duplicate_ui_text_keys", "F5", False, t2_f5_no_duplicate_ui_text_keys),
        ("t2_f5_existing_translated_bosses_nearmisses_preserved", "F5", False, t2_f5_existing_translated_bosses_nearmisses_preserved),
        ("t2_f5_cdp_search_de_card_under_en_fr", "F5", True, t2_f5_cdp_search_de_card_under_en_fr),
        ("t2_f5_cdp_discovery_drawer_de_fallback", "F5", True, t2_f5_cdp_discovery_drawer_de_fallback),
        # F6 (5)
        ("t2_f6_ana_boss_4_citation_consistency", "F6", False, t2_f6_ana_boss_4_citation_consistency),
        ("t2_f6_la_bosses_1_and_2_valid_split_ids", "F6", False, t2_f6_la_bosses_1_and_2_valid_split_ids),
        ("t2_f6_near_misses_no_self_or_duplicate_pairs", "F6", False, t2_f6_near_misses_no_self_or_duplicate_pairs),
        ("t2_f6_auxiliary_cards_excluded_from_recipes_and_stages", "F6", False, t2_f6_auxiliary_cards_excluded_from_recipes_and_stages),
        ("t2_f6_cdp_near_miss_and_no_reaction_banners", "F6", True, t2_f6_cdp_near_miss_and_no_reaction_banners),
        # F7 (5)
        ("t2_f7_analysis1_md_per_chapter_counts", "F7", False, t2_f7_analysis1_md_per_chapter_counts),
        ("t2_f7_linalg1_md_per_chapter_counts", "F7", False, t2_f7_linalg1_md_per_chapter_counts),
        ("t2_f7_curriculum_audit_backticked_ids_exist", "F7", False, t2_f7_curriculum_audit_backticked_ids_exist),
        ("t2_f7_no_duplicate_keys_in_course_blocks", "F7", False, t2_f7_no_duplicate_keys_in_course_blocks),
        ("t2_f7_no_teamwork_metadata_in_workspace", "F7", False, t2_f7_no_teamwork_metadata_in_workspace),
        # F8 (5)
        ("t2_f8_cdp_tap_same_card_deselects_and_clear_slots", "F8", True, t2_f8_cdp_tap_same_card_deselects_and_clear_slots),
        ("t2_f8_cdp_already_known_banner_no_auto_drawer", "F8", True, t2_f8_cdp_already_known_banner_no_auto_drawer),
        ("t2_f8_cdp_zero_matches_search_state", "F8", True, t2_f8_cdp_zero_matches_search_state),
        ("t2_f8_cdp_reset_cancel_and_confirm", "F8", True, t2_f8_cdp_reset_cancel_and_confirm),
        ("t2_f8_cdp_locked_stage_and_locked_boss_disabled", "F8", True, t2_f8_cdp_locked_stage_and_locked_boss_disabled),
    ]
