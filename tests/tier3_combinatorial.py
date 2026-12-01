"""Tier 3: Combinatorial & Cross-Feature Pairwise Tests (>= 8 tests).

Exercises pairwise combinations across (Course x Locale x Mode x Action)
plus full multi-stage Campaign + Boss 1-4 simulations.
"""

from __future__ import annotations

import json
import re
from typing import Any, Callable

from course_loader import (
    check_math_delimiters,
    extract_card_citations,
    find_craftable_recipe,
    find_easiest_near_miss,
    get_stage_index_map,
    resolve_card_text,
    resolve_localized,
)

TestFn = Callable[[dict[str, Any], Any], str]


def _simulate_full_campaign_and_bosses(
    course: dict[str, Any],
    expected_stages: int,
    expected_starters: int,
    expected_theorems: int,
) -> str:
    cid = course["courseId"]
    stages = course["chapterStages"]
    assert len(stages) == expected_stages, f"{cid}: expected {expected_stages} stages, got {len(stages)}"
    stage_of = get_stage_index_map(course)
    starters = {c["id"] for c in course["cards"] if c.get("isStarter")}
    theorems = {c["id"] for c in course["cards"] if not c.get("isStarter") and c.get("category") == "theorem"}
    auxiliaries = {c["id"] for c in course["cards"] if c.get("category") == "auxiliary"}
    assert len(starters) == expected_starters, f"{cid}: expected {expected_starters} starters, got {len(starters)}"
    assert len(theorems) == expected_theorems, f"{cid}: expected {expected_theorems} theorems, got {len(theorems)}"

    unlocked: set[str] = set()
    defeated_bosses: set[str] = set()
    recipes_crafted = 0

    for s_idx, st in enumerate(stages):
        unlocked.update(st["starterCardIds"])
        prog = True
        while prog:
            prog = False
            for r in course["recipes"]:
                a, b = r["inputs"]
                out = r["outputCardId"]
                if stage_of[out] <= s_idx and a in unlocked and b in unlocked and out not in unlocked:
                    unlocked.add(out)
                    recipes_crafted += 1
                    prog = True
        missing = set(st["theoremIds"]) - unlocked
        assert not missing, f"{cid}: deadlock at stage {s_idx} ({st['id']}): {sorted(missing)[:5]}"

        # Any boss whose required theorems are all unlocked by stage s_idx must be solvable here
        for b in course["bosses"]:
            if b["id"] in defeated_bosses:
                continue
            if all(req in unlocked for req in b["requiredTheoremIds"]):
                hyp_ids = {h["cardId"] for h in b["phase1Hypotheses"]}
                p2a, p2b = b["phase2Target"]["inputs"]
                avail_p2 = unlocked | hyp_ids
                assert p2a in avail_p2 and p2b in avail_p2, f"{cid}:{b['id']} P2 unavailable at stage {s_idx}"
                aux = b["phase2Target"]["auxiliaryCardId"]
                assert aux in auxiliaries
                p3a, p3b = b["phase3Strike"]["inputs"]
                assert aux in (p3a, p3b)
                other = p3b if p3a == aux else p3a
                assert other in unlocked, f"{cid}:{b['id']} P3 theorem {other} not unlocked"
                defeated_bosses.add(b["id"])

    assert recipes_crafted == expected_theorems, f"{cid}: crafted {recipes_crafted} != {expected_theorems}"
    assert len(defeated_bosses) == 4, f"{cid}: only defeated {len(defeated_bosses)}/4 bosses in campaign"
    return f"{cid}: {expected_stages} stages, {recipes_crafted}/{expected_theorems} theorems, 4/4 bosses cleared"


def t3_ana1_full_8stage_campaign_and_all_4_bosses_sim(data: dict[str, Any], _browser: Any) -> str:
    return _simulate_full_campaign_and_bosses(data["analysis1"], 8, 50, 126)


def t3_la1_full_6stage_campaign_and_all_4_bosses_sim(data: dict[str, Any], _browser: Any) -> str:
    return _simulate_full_campaign_and_bosses(data["linalg1"], 6, 57, 60)


def t3_cross_course_disjointness_and_id_namespaces(data: dict[str, Any], _browser: Any) -> str:
    ana = data["analysis1"]
    la = data["linalg1"]
    assert ana["courseId"] != la["courseId"]
    ana_card_ids = {c["id"] for c in ana["cards"]}
    la_card_ids = {c["id"] for c in la["cards"]}
    assert not (ana_card_ids & la_card_ids), f"Overlapping card IDs: {ana_card_ids & la_card_ids}"
    ana_boss_ids = {b["id"] for b in ana["bosses"]}
    la_boss_ids = {b["id"] for b in la["bosses"]}
    assert not (ana_boss_ids & la_boss_ids)
    ana_stage_ids = {s["id"] for s in ana["chapterStages"]}
    la_stage_ids = {s["id"] for s in la["chapterStages"]}
    assert not (ana_stage_ids & la_stage_ids)
    return f"Disjoint namespaces verified ({len(ana_card_ids)} Ana vs {len(la_card_ids)} LA cards)"


def t3_f4_f5_locale_fallback_and_notation_matrix(data: dict[str, Any], _browser: Any) -> str:
    checked = 0

    def _assert_no_eszett(ctx: str, val: str) -> None:
        assert "ß" not in val and "ẞ" not in val, f"{ctx} contains forbidden Eszett (ß/ẞ): {val[:80]!r}"

    for key in ("analysis1", "linalg1"):
        c = data[key]
        cid = c["courseId"]
        for loc in ("de", "en", "fr"):
            title = resolve_localized(c["title"], loc)
            short_lbl = resolve_localized(c["shortLabel"], loc)
            subtitle = resolve_localized(c.get("subtitle", {}), loc)
            assert title and short_lbl
            _assert_no_eszett(f"{cid}.title.{loc}", title)
            _assert_no_eszett(f"{cid}.shortLabel.{loc}", short_lbl)
            _assert_no_eszett(f"{cid}.subtitle.{loc}", subtitle)
            for card in c["cards"]:
                txt = resolve_card_text(card, loc)
                assert txt["title"].strip() and txt["shortDesc"].strip() and txt["intuition"].strip(), (
                    f"{cid}:{card['id']} blank resolved field in {loc}"
                )
                _assert_no_eszett(f"{cid}:{card['id']}.title.{loc}", txt["title"])
                _assert_no_eszett(f"{cid}:{card['id']}.shortDesc.{loc}", txt["shortDesc"])
                _assert_no_eszett(f"{cid}:{card['id']}.intuition.{loc}", txt["intuition"])
                assert not check_math_delimiters(txt["title"])
                assert not check_math_delimiters(txt["shortDesc"])
                checked += 1
            for r in c["recipes"]:
                rexp = resolve_localized(r["reactionExplanation"], loc)
                assert rexp.strip(), f"{cid}:{r['id']} blank resolved reactionExplanation in {loc}"
                _assert_no_eszett(f"{cid}:{r['id']}.{loc}", rexp)
                assert not check_math_delimiters(rexp)
                checked += 1
            for st in c["chapterStages"]:
                for fld in ("shortTitle", "label"):
                    sval = resolve_localized(st[fld], loc)
                    assert sval.strip(), f"{cid}:{st['id']}.{fld}.{loc} blank"
                    _assert_no_eszett(f"{cid}:{st['id']}.{fld}.{loc}", sval)
                checked += 1
            for idx, nm in enumerate(c["nearMisses"]):
                nval = resolve_localized(nm["explanation"], loc)
                assert nval.strip(), f"{cid}:nearMiss#{idx}.{loc} blank"
                _assert_no_eszett(f"{cid}:nearMiss#{idx}.{loc}", nval)
                checked += 1
            for b in c["bosses"]:
                for fld, mp in (
                    ("title", b["title"]),
                    ("problemStatement", b["problemStatement"]),
                    ("p2", b["phase2Target"]["explanation"]),
                    ("p3", b["phase3Strike"]["victoryProofSkeleton"]),
                ):
                    bval = resolve_localized(mp, loc)
                    assert bval.strip(), f"{cid}:{b['id']}.{fld}.{loc} blank"
                    _assert_no_eszett(f"{cid}:{b['id']}.{fld}.{loc}", bval)
                for h in b["phase1Hypotheses"]:
                    hval = resolve_localized(h["text"], loc)
                    assert hval.strip(), f"{cid}:{b['id']}.{h['id']}.{loc} blank"
                    _assert_no_eszett(f"{cid}:{b['id']}.{h['id']}.{loc}", hval)
                checked += 1
    return f"Resolved & validated {checked} (course x locale x card/recipe/stage/nearMiss/boss) matrix entries"


def t3_f6_f3_nearmiss_recipe_and_boss_disjointness_matrix(data: dict[str, Any], _browser: Any) -> str:
    for key in ("analysis1", "linalg1"):
        c = data[key]
        recipe_pairs = {tuple(sorted(r["inputs"])) for r in c["recipes"]}
        nm_pairs = {tuple(sorted(nm["inputs"])) for nm in c["nearMisses"]}
        assert not (recipe_pairs & nm_pairs), f"{key}: overlap between recipes and nearMisses"
        for b in c["bosses"]:
            p2_pair = tuple(sorted(b["phase2Target"]["inputs"]))
            p3_pair = tuple(sorted(b["phase3Strike"]["inputs"]))
            assert p2_pair not in recipe_pairs and p3_pair not in recipe_pairs
            assert p2_pair not in nm_pairs and p3_pair not in nm_pairs
    return "Zero pairwise collisions across recipes, nearMisses, and Boss Phase 2/3 pairs"


def t3_cdp_ana1_en_free_search_synthesize(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in ana["cards"]}

    browser.select_course(ana, "de")
    browser.set_locale("en")
    browser.set_sandbox_mode(True, ui, "en", ana["courseId"])
    browser.select_category_filter("axiom", ui, "en")
    browser.select_category_filter("ALL", ui, "en")

    # Pick a Stage 2+ recipe unlocked by Free Mode
    stage_of = get_stage_index_map(ana)
    all_starters = {c["id"] for c in ana["cards"] if c.get("isStarter")}
    recipe = next(
        (r for r in ana["recipes"] if stage_of[r["outputCardId"]] >= 1 and r["inputs"][0] in all_starters and r["inputs"][1] in all_starters),
        None,
    ) or find_craftable_recipe(ana, unlocked_ids=all_starters)
    assert recipe is not None, "No craftable recipe from all starters in Ana1"

    res = browser.synthesize_pair(card_map[recipe["inputs"][0]], card_map[recipe["inputs"][1]], ui, "en")
    assert res["kind"] == "new_discovery"
    browser.assert_katex_clean("t3_ana1_en_free")
    browser.assert_runtime_clean("t3_ana1_en_free")
    return f"(Ana1, en, Free) synthesized {recipe['outputCardId']}"


def t3_cdp_la1_fr_campaign_app_b_and_synthesize(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    la = data["linalg1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in la["cards"]}

    browser.select_course(la, "de")
    browser.set_locale("fr")

    # Stage 1 synthesis in French Campaign mode
    recipe = find_craftable_recipe(la, stage_limit=0)
    assert recipe is not None, "No craftable Stage 1 recipe in LINALG1_COURSE"
    res = browser.synthesize_pair(card_map[recipe["inputs"][0]], card_map[recipe["inputs"][1]], ui, "fr")
    assert res["kind"] == "new_discovery"

    # Switch to Free Mode, unlock B.1 via synthesis, filter by App. B stage, and verify B.1 card renders
    b1 = next((c for c in la["cards"] if "B.1" in extract_card_citations(c)), None)
    assert b1 is not None, "Missing B.1 card in LINALG1_COURSE"
    stage_of = get_stage_index_map(la)
    b1_stage = la["chapterStages"][stage_of[b1["id"]]]
    browser.set_sandbox_mode(True, ui, "fr", la["courseId"])
    browser.unlock_targets_via_ui(la, [b1["id"]], ui, "fr")
    browser.select_stage_filter(resolve_localized(b1_stage["shortTitle"], "fr"), ui, "fr", sandbox_mode=True)
    visible_b = browser.eval_js(
        f"return Array.from(document.querySelectorAll('.math-card')).some(c => c.textContent.includes({json.dumps(b1['chapterRef'])}));"
    )
    assert visible_b, f"Expected B.1 ({b1['chapterRef']}) visible in App. B stage filter"
    browser.assert_katex_clean("t3_la1_fr_appb")
    browser.assert_runtime_clean("t3_la1_fr_appb")
    return f"(LA1, fr, Campaign->Free) synthesized {recipe['outputCardId']} + verified App. B ({b1['id']})"


def t3_cdp_ana1_de_campaign_nearmiss_and_hint(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    ui = data["ui_text"]

    hint = browser.click_hint(ui, "de")
    assert hint["hintGlowCount"] >= 1, f"Expected >=1 .hint-glow card in Ana1 de Campaign, got {hint}"
    browser.set_sandbox_mode(True, ui, "de", ana["courseId"])
    starters = {c["id"] for c in ana["cards"] if c.get("isStarter")}
    nm, nm_chain, a, b = find_easiest_near_miss(ana, starters)
    if nm_chain:
        browser.unlock_targets_via_ui(ana, nm["inputs"], ui, "de")
    nm_res = browser.synthesize_pair(a, b, ui, "de")
    assert nm_res["kind"] == "near_miss" and nm_res["hasShake"]
    browser.set_sandbox_mode(False, ui, "de", ana["courseId"])
    browser.assert_runtime_clean("t3_ana1_de_hint_nm")
    return "(Ana1, de) Hint + Near-Miss shake + Campaign toggle back verified"


def t3_cdp_la1_en_free_boss_phase2_wrong_then_solve(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    la = data["linalg1"]
    ui = data["ui_text"]
    card_map = {c["id"]: c for c in la["cards"]}

    browser.select_course(la, "de")
    browser.set_locale("en")
    browser.set_sandbox_mode(True, ui, "en", la["courseId"])
    boss = la["bosses"][0]
    browser.unlock_targets_via_ui(la, boss["requiredTheoremIds"], ui, "en")
    browser.enter_boss_arena(boss, ui, "en")

    # Phase 1: Extract hypotheses
    extract_lbl = ui["en"]["clickToExtract"]
    for _ in boss["phase1Hypotheses"]:
        ok = browser.eval_js(
            f"""
            const btn = Array.from(document.querySelectorAll('button')).find(b => !b.disabled && b.textContent.includes({json.dumps(extract_lbl)}));
            if (!btn) return false; btn.click(); return true;
            """
        )
        assert ok
    browser.wait_until(
        f"return document.body.innerText.includes({json.dumps(ui['en']['phase2Instruction'])});",
        timeout=5.0,
        desc="Boss Phase 2",
    )

    # Deliberately trigger wrong Phase 2 combination (H1 + non-matching deck card)
    hyp_ids = [h["cardId"] for h in boss["phase1Hypotheses"]]
    p2_set = set(boss["phase2Target"]["inputs"])
    wrong_deck = next(
        c for c in la["cards"]
        if c.get("isStarter") and c.get("category") != "auxiliary" and c["id"] not in p2_set and c["id"] not in hyp_ids
    )
    browser.eval_js(
        """
        const c = Array.from(document.querySelectorAll('.math-card')).find(el => el.textContent.includes('H1'));
        if (!c) throw new Error('H1 not found');
        c.click();
        """
    )
    browser.click_card(card_map[wrong_deck["id"]], ui, "en")
    browser.wait_until(
        f"return document.body.innerText.includes({json.dumps(ui['en']['bossWrongPhase2'])});",
        timeout=5.0,
        desc="bossWrongPhase2 shake feedback",
    )

    # Go back to bosses and solve cleanly end-to-end
    browser.eval_js(
        f"""
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes({json.dumps(ui['en']['backToBosses'])}));
        if (btn) btn.click();
        """
    )
    browser.solve_boss(boss, la, ui, "en")
    ls = browser.get_local_storage_state(la["courseId"])
    assert boss["id"] in ls["progress"]["defeatedBossIds"]
    browser.assert_runtime_clean("t3_la1_en_boss_recover")
    return f"(LA1, en, Free) Boss Phase 2 wrong recovery + defeat {boss['id']}"


def t3_cdp_cross_course_locale_persistence_matrix(data: dict[str, Any], browser: Any) -> str:
    browser.new_clean_session()
    ana = data["analysis1"]
    la = data["linalg1"]
    ui = data["ui_text"]

    browser.set_locale("fr")
    browser.select_course(la, "fr")
    browser.set_locale("en")
    browser.reload_keeping_storage()

    ls_la = browser.get_local_storage_state(la["courseId"])
    ls_ana = browser.get_local_storage_state(ana["courseId"])
    assert ls_la["activeCourse"] == la["courseId"]
    assert ls_la["progress"]["locale"] == "en"
    assert ls_ana["progress"]["locale"] == "en"
    # Verify UI actually rendered in English after reload
    has_en_tab = browser.eval_js(f"return document.body.innerText.includes({json.dumps(ui['en']['atelierTab'])});")
    assert has_en_tab, "Expected English UI after reload"
    browser.assert_runtime_clean("t3_cross_course_persist")
    return "Active course (LA1) and synced locale (en) persisted across reload"


def get_tests() -> list[tuple[str, str, bool, TestFn]]:
    return [
        ("t3_ana1_full_8stage_campaign_and_all_4_bosses_sim", "F1+F3+F6", False, t3_ana1_full_8stage_campaign_and_all_4_bosses_sim),
        ("t3_la1_full_6stage_campaign_and_all_4_bosses_sim", "F2+F3+F6", False, t3_la1_full_6stage_campaign_and_all_4_bosses_sim),
        ("t3_cross_course_disjointness_and_id_namespaces", "F1+F2", False, t3_cross_course_disjointness_and_id_namespaces),
        ("t3_f4_f5_locale_fallback_and_notation_matrix", "F4+F5", False, t3_f4_f5_locale_fallback_and_notation_matrix),
        ("t3_f6_f3_nearmiss_recipe_and_boss_disjointness_matrix", "F3+F6", False, t3_f6_f3_nearmiss_recipe_and_boss_disjointness_matrix),
        ("t3_cdp_ana1_en_free_search_synthesize", "F1+F5+F8", True, t3_cdp_ana1_en_free_search_synthesize),
        ("t3_cdp_la1_fr_campaign_app_b_and_synthesize", "F2+F5+F8", True, t3_cdp_la1_fr_campaign_app_b_and_synthesize),
        ("t3_cdp_ana1_de_campaign_nearmiss_and_hint", "F3+F6+F8", True, t3_cdp_ana1_de_campaign_nearmiss_and_hint),
        ("t3_cdp_la1_en_free_boss_phase2_wrong_then_solve", "F2+F6+F8", True, t3_cdp_la1_en_free_boss_phase2_wrong_then_solve),
        ("t3_cdp_cross_course_locale_persistence_matrix", "F5+F8", True, t3_cdp_cross_course_locale_persistence_matrix),
    ]
