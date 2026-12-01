"""Tier 4: Realistic Student Study Workflows & Full Verifier/Docs Audit (>= 5 workflows)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from typing import Any, Callable

from course_loader import (
    ANA1_DEF_NUMS,
    ANA1_STMT_NUMS,
    LA1_RESULT_NUMS,
    VERIFY_TRIVIAL_PATH,
    extract_card_citations,
    find_craftable_recipe,
    find_easiest_near_miss,
    find_non_recipe_pair,
    parse_analysis1_statements,
    parse_curriculum_audit,
    parse_linalg1_statements,
    resolve_card_text,
)

TestFn = Callable[[dict[str, Any], Any], str]


def _count_discovered_in_browser(
    browser: Any,
    course: dict[str, Any],
    ui: dict[str, Any],
    locale: str,
    max_recipes: int = 3,
) -> list[str]:
    card_map = {c["id"]: c for c in course["cards"]}
    ls = browser.get_local_storage_state(course["courseId"])
    unlocked = set(ls["progress"]["unlockedIds"]) if ls["progress"] else set(course["chapterStages"][0]["starterCardIds"])
    crafted: list[str] = []
    for _ in range(max_recipes):
        rec = find_craftable_recipe(course, unlocked_ids=unlocked)
        if not rec:
            break
        res = browser.synthesize_pair(
            card_map[rec["inputs"][0]],
            card_map[rec["inputs"][1]],
            ui,
            locale,
            close_drawer_if_opened=(len(crafted) > 0),
        )
        assert res["kind"] == "new_discovery", f"Expected new_discovery, got {res}"
        if res["drawerOpened"]:
            assert res["drawerKatexCount"] > 0 and res["drawerKatexErrors"] == 0
            browser.close_drawer(ui, locale)
        unlocked.add(rec["outputCardId"])
        crafted.append(rec["outputCardId"])
    return crafted


def t4_wf1_ana1_student_study_and_boss_clear(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]

    crafted = _count_discovered_in_browser(browser, ana, ui, "de", max_recipes=2)
    assert len(crafted) >= 1, "Expected >=1 theorem synthesized in Ana1 study session"

    # Unlock Free Mode & synthesize boss prerequisites in full study session
    browser.set_sandbox_mode(True, ui, "de", ana["courseId"])
    boss = ana["bosses"][0]
    browser.unlock_targets_via_ui(ana, boss["requiredTheoremIds"], ui, "de")
    k_stats = browser.solve_boss(boss, ana, ui, "de")
    assert k_stats["katex"] > 0 and k_stats["katexError"] == 0

    ls = browser.get_local_storage_state(ana["courseId"])
    assert boss["id"] in ls["progress"]["defeatedBossIds"]
    browser.assert_runtime_clean("t4_wf1_ana1")
    return f"Ana1 study: synthesized {crafted}, cleared {boss['id']}"


def t4_wf2_la1_student_study_app_b_and_boss_clear(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    la = data["linalg1"]
    ui = data["ui_text"]

    browser.select_course(la, "de")
    crafted = _count_discovered_in_browser(browser, la, ui, "de", max_recipes=2)
    assert len(crafted) >= 1, "Expected >=1 theorem synthesized in LA1 study session"

    browser.set_sandbox_mode(True, ui, "de", la["courseId"])
    # Unlock & inspect B.1 card in DiscoveryDrawer, and unlock Tier 1 Boss prerequisites
    b1 = next((c for c in la["cards"] if "B.1" in extract_card_citations(c)), None)
    assert b1 is not None, "Missing B.1 card in LINALG1_COURSE"
    boss = la["bosses"][0]
    browser.unlock_targets_via_ui(la, [b1["id"]] + list(boss["requiredTheoremIds"]), ui, "de")
    drawer = browser.inspect_card(b1, ui, "de")
    assert drawer["katexCount"] > 0 and drawer["katexErrorCount"] == 0
    browser.close_drawer(ui, "de")

    browser.solve_boss(boss, la, ui, "de")
    ls = browser.get_local_storage_state(la["courseId"])
    assert boss["id"] in ls["progress"]["defeatedBossIds"]
    browser.assert_runtime_clean("t4_wf2_la1")
    return f"LA1 study: synthesized {crafted}, inspected {b1['id']} (B.1), cleared {boss['id']}"


def t4_wf3_multilingual_study_and_persistence_reload(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in ana["cards"]}

    # 1. Synthesize first card in de
    r1 = find_craftable_recipe(ana, stage_limit=0)
    assert r1 is not None, "No craftable Stage 1 recipe in ANALYSIS1_COURSE for multilingual workflow"
    res1 = browser.synthesize_pair(card_map[r1["inputs"][0]], card_map[r1["inputs"][1]], ui, "de")
    assert res1["kind"] == "new_discovery"

    # 2. Switch to en, inspect a de-only card if present (fallback check)
    browser.set_locale("en")
    de_only = next(
        (c for c in ana["cards"] if c.get("category") != "auxiliary" and "en" not in c["text"]),
        None,
    )
    if de_only and de_only.get("isStarter") and de_only["id"] in ana["chapterStages"][0]["starterCardIds"]:
        d_info = browser.inspect_card(de_only, ui, "en")
        assert resolve_card_text(de_only, "de")["title"][:10] in d_info["text"] or d_info["katexCount"] > 0
        browser.close_drawer(ui, "en")

    # 3. Switch to fr and synthesize second recipe
    browser.set_locale("fr")
    unlocked = set(browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"])
    r2 = find_craftable_recipe(ana, unlocked_ids=unlocked, stage_limit=0)
    if r2 is not None:
        res2 = browser.synthesize_pair(card_map[r2["inputs"][0]], card_map[r2["inputs"][1]], ui, "fr")
        assert res2["kind"] == "new_discovery"

    # 4. Reload browser and verify localStorage persistence & UI locale
    browser.reload_keeping_storage()
    ls = browser.get_local_storage_state(ana["courseId"])
    assert ls["progress"]["locale"] == "fr"
    assert r1["outputCardId"] in ls["progress"]["unlockedIds"]
    if r2 is not None:
        assert r2["outputCardId"] in ls["progress"]["unlockedIds"]
    assert browser.eval_js(f"return document.body.innerText.includes({json.dumps(ui['fr']['atelierTab'])});")
    browser.assert_katex_clean("t4_wf3_reload")
    browser.assert_runtime_clean("t4_wf3_reload")
    return "Multilingual de->en->fr study + reload persistence verified"


def t4_wf4_nearmiss_invalid_and_reset_recovery(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in ana["cards"]}

    browser.set_sandbox_mode(True, ui, "de", ana["courseId"])
    starters = {c["id"] for c in ana["cards"] if c.get("isStarter")}
    nm, nm_chain, nm_a, nm_b = find_easiest_near_miss(ana, starters)
    if nm_chain:
        browser.unlock_targets_via_ui(ana, nm["inputs"], ui, "de")
    before_ids = set(browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"])

    # Trigger near-miss
    nm_res = browser.synthesize_pair(nm_a, nm_b, ui, "de")
    assert nm_res["kind"] == "near_miss" and nm_res["hasShake"]

    # Trigger invalid non-recipe
    nr_a, nr_b = find_non_recipe_pair(ana, before_ids)
    nr_res = browser.synthesize_pair(nr_a, nr_b, ui, "de")
    assert nr_res["kind"] == "no_reaction" and nr_res["hasShake"]
    assert set(browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"]) == before_ids

    # Recover with valid synthesis (pick a recipe whose output is not yet in before_ids)
    rec = find_craftable_recipe(ana, unlocked_ids=before_ids)
    assert rec is not None
    ok_res = browser.synthesize_pair(card_map[rec["inputs"][0]], card_map[rec["inputs"][1]], ui, "de")
    assert ok_res["kind"] == "new_discovery"

    # Reset Cancel -> keeps discovery; Reset Confirm -> wipes discovery
    browser.reset_progress(ui, "de", confirm=False)
    assert rec["outputCardId"] in browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"]
    browser.reset_progress(ui, "de", confirm=True)
    assert rec["outputCardId"] not in browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"]
    browser.assert_runtime_clean("t4_wf4_recovery")
    return "Near-miss + no-reaction + recovery synthesis + Reset Cancel/Confirm verified"


def t4_wf5_full_verify_trivial_and_companion_docs_audit(data: dict[str, Any], _browser: Any) -> str:
    if not VERIFY_TRIVIAL_PATH.exists():
        raise AssertionError(f"verify_trivial.py not accessible at {VERIFY_TRIVIAL_PATH}")
    env = dict(os.environ)
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    proc = subprocess.run(
        [sys.executable, str(VERIFY_TRIVIAL_PATH)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=30,
    )
    out = (proc.stdout or "") + "\n" + (proc.stderr or "")
    assert proc.returncode == 0, f"verify_trivial.py exited {proc.returncode}:\n{out}"
    assert "[FAIL]" not in out, f"verify_trivial.py reported failures:\n{out}"
    assert "50 starters, 126/126 reachable theorems" in out, f"Ana1 1-to-1 summary missing in verify_trivial output:\n{out}"
    assert "57 starters, 60/60 reachable theorems" in out, f"LA1 1-to-1 summary missing in verify_trivial output:\n{out}"

    # Cross-check companion docs against index.html
    a1_md = parse_analysis1_statements()
    l1_md = parse_linalg1_statements()
    ca_md = parse_curriculum_audit()
    assert {r["ref"] for r in a1_md["rows"]} == (ANA1_DEF_NUMS | ANA1_STMT_NUMS)
    assert {r["ref"] for r in l1_md["rows"]} == LA1_RESULT_NUMS
    assert len(ca_md["ana_backticked_ids"]) > 0 and len(ca_md["la_backticked_ids"]) > 0
    return "verify_trivial.py exited 0 with 126/126 + 60/60 & companion .md parity verified"


def get_tests() -> list[tuple[str, str, bool, TestFn]]:
    return [
        ("t4_wf1_ana1_student_study_and_boss_clear", "F1+F3+F5+F6+F8", True, t4_wf1_ana1_student_study_and_boss_clear),
        ("t4_wf2_la1_student_study_app_b_and_boss_clear", "F2+F3+F5+F6+F8", True, t4_wf2_la1_student_study_app_b_and_boss_clear),
        ("t4_wf3_multilingual_study_and_persistence_reload", "F4+F5+F8", True, t4_wf3_multilingual_study_and_persistence_reload),
        ("t4_wf4_nearmiss_invalid_and_reset_recovery", "F3+F5+F6+F8", True, t4_wf4_nearmiss_invalid_and_reset_recovery),
        ("t4_wf5_full_verify_trivial_and_companion_docs_audit", "F1+F2+F3+F4+F6+F7", False, t4_wf5_full_verify_trivial_and_companion_docs_audit),
    ]
