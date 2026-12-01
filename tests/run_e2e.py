"""Unified CLI runner for Trivial opaque-box 4-tier E2E & headless Edge CDP suite.

Usage:
  python D:\\wengm\\Documents\\workspace\\Trivial\\tests\\run_e2e.py --self-check -v
  python D:\\wengm\\Documents\\workspace\\Trivial\\tests\\run_e2e.py --tier all
  python D:\\wengm\\Documents\\workspace\\Trivial\\tests\\run_e2e.py --tier 1 -v
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

TESTS_DIR = Path(__file__).resolve().parent
if str(TESTS_DIR) not in sys.path:
    sys.path.insert(0, str(TESTS_DIR))

from cdp_harness import EdgeBrowserSession, PreflightError  # noqa: E402
from course_loader import (  # noqa: E402
    VERIFY_TRIVIAL_PATH,
    find_craftable_recipe,
    find_easiest_near_miss,
    find_non_recipe_pair,
    load_index_data,
    run_self_check as loader_self_check,
)
import tier1_feature_coverage as tier1  # noqa: E402
import tier2_boundary_corner as tier2  # noqa: E402
import tier3_combinatorial as tier3  # noqa: E402
import tier4_workflows as tier4  # noqa: E402


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def _run_verify_trivial_subprocess() -> tuple[bool, str]:
    try:
        if not VERIFY_TRIVIAL_PATH.exists():
            return False, f"verify_trivial.py not found/accessible at {VERIFY_TRIVIAL_PATH}"
    except PermissionError as exc:
        return False, f"Sandbox blocked access to {VERIFY_TRIVIAL_PATH}: {exc}"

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
    out = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
    ok = proc.returncode == 0 and "[FAIL]" not in out
    summary_lines = [ln for ln in out.splitlines() if ln.strip().startswith("[OK]") or ln.strip().startswith("[FAIL]")]
    detail = " | ".join(summary_lines) if summary_lines else out[-200:]
    return ok, detail


def run_self_check_suite(verbose: bool = False) -> int:
    print("=== Trivial E2E Runner --self-check ===")
    results: list[tuple[str, bool, str]] = []

    # 1. course_loader read-only parser checks
    results.extend(loader_self_check())

    # 2. verify_trivial.py current baseline check
    vt_ok, vt_detail = _run_verify_trivial_subprocess()
    results.append(("verify_trivial_subprocess", vt_ok, vt_detail))

    # 3. Load current workspace index.html
    data = load_index_data()
    ui = data["ui_text"]
    ana = data["analysis1"]
    la = data["linalg1"]

    # 4. Interactive Headless Edge CDP smoke & workflow verification (pre-expansion safe)
    try:
        with EdgeBrowserSession() as browser:
            # 4a. Mount, Babel compile, KaTeX render
            info = browser.new_clean_session()
            k_stats = browser.assert_katex_clean("self_check_mount")
            browser.assert_runtime_clean("self_check_mount")
            results.append((
                "cdp_mount_babel_katex",
                info["hasReact"] and info["hasKatex"] and bool(info["babelVersion"]),
                f"Babel {info['babelVersion']}, {info['mathCards']} cards, {k_stats['katex']} KaTeX nodes",
            ))

            # 4b. Locale switching de -> en -> fr in Free Mode across both courses
            for cname, course in (("ana1", ana), ("la1", la)):
                browser.new_clean_session()
                browser.select_course(course, "de")
                browser.set_sandbox_mode(True, ui, "de", course["courseId"])
                expected_vis = len([c for c in course["cards"] if c.get("isStarter")])
                for loc in ("de", "en", "fr"):
                    browser.set_locale(loc)
                    cnt = browser.eval_js("return document.querySelectorAll('.math-card').length;")
                    assert cnt == expected_vis, f"{cname} ({loc}): expected {expected_vis}, got {cnt}"
                browser.assert_katex_clean(f"self_check_locales_{cname}")
                browser.assert_runtime_clean(f"self_check_locales_{cname}")
            results.append(("cdp_course_switch_and_locales", True, "Ana1 & LA1 switched across de/en/fr cleanly"))

            # 4c. Synthesis + DiscoveryDrawer + alreadyKnown + reload + reset (Ana1 & LA1)
            browser.new_clean_session()
            for cname, course in (("ana1", ana), ("la1", la)):
                browser.select_course(course, "de")
                cmap = {c["id"]: c for c in course["cards"]}
                rec = find_craftable_recipe(course, stage_limit=0)
                assert rec is not None, f"No Stage 1 recipe in {cname}"
                r1 = browser.synthesize_pair(cmap[rec["inputs"][0]], cmap[rec["inputs"][1]], ui, "de", close_drawer_if_opened=False)
                assert r1["kind"] == "new_discovery", f"{cname} r1 kind={r1}"
                assert r1["drawerOpened"], f"{cname} r1 drawer not opened: {r1}"
                assert r1["drawerKatexErrors"] == 0, f"{cname} r1 drawer KaTeX errors: {r1}"
                browser.close_drawer(ui, "de")
                r2 = browser.synthesize_pair(cmap[rec["inputs"][0]], cmap[rec["inputs"][1]], ui, "de", close_drawer_if_opened=False)
                assert r2["kind"] == "already_known", f"{cname} r2 kind={r2['kind']}: {r2['bannerText'][:120]}"
                assert not r2["drawerOpened"], f"{cname} r2 drawer unexpectedly opened"
            browser.reload_keeping_storage()
            ls_ana = browser.get_local_storage_state(ana["courseId"])
            assert len(ls_ana["progress"]["unlockedIds"]) > len(ana["chapterStages"][0]["starterCardIds"]), f"ls_ana={ls_ana}"
            browser.assert_runtime_clean("self_check_synth_reload")
            results.append(("cdp_synthesis_drawer_and_reload", True, "Synthesized Stage 1 theorems in both courses + persisted"))

            # 4d. Near-miss & invalid non-recipe negative checks + Reset Cancel/Confirm
            browser.new_clean_session()
            browser.set_sandbox_mode(True, ui, "de", ana["courseId"])
            starters_ana = {c["id"] for c in ana["cards"] if c.get("isStarter")}
            nm, nm_chain, nma, nmb = find_easiest_near_miss(ana, starters_ana)
            if nm_chain:
                browser.unlock_targets_via_ui(ana, nm["inputs"], ui, "de")
            out_nm = browser.synthesize_pair(nma, nmb, ui, "de")
            assert out_nm["kind"] == "near_miss" and out_nm["hasShake"], f"out_nm={out_nm}"
            unlocked_now = set(browser.get_local_storage_state(ana["courseId"])["progress"]["unlockedIds"])
            nr_pair = find_non_recipe_pair(ana, unlocked_now)
            assert nr_pair is not None, "No non-recipe pair found"
            nra, nrb = nr_pair
            out_nr = browser.synthesize_pair(nra, nrb, ui, "de")
            assert out_nr["kind"] == "no_reaction" and out_nr["hasShake"], f"out_nr={out_nr}"
            browser.reset_progress(ui, "de", confirm=False)
            browser.reset_progress(ui, "de", confirm=True)
            browser.assert_runtime_clean("self_check_negative_reset")
            results.append(("cdp_nearmiss_noreaction_reset", True, "Near-miss, no-reaction, and reset modal verified"))

            # 4e. Boss Arena full solve (Phase 1 -> 4) in both courses
            for cname, course in (("ana1", ana), ("la1", la)):
                browser.new_clean_session()
                browser.select_course(course, "de")
                browser.set_sandbox_mode(True, ui, "de", course["courseId"])
                boss = course["bosses"][0]
                browser.unlock_targets_via_ui(course, boss["requiredTheoremIds"], ui, "de")
                browser.solve_boss(boss, course, ui, "de")
                ls = browser.get_local_storage_state(course["courseId"])
                assert boss["id"] in ls["progress"]["defeatedBossIds"], f"{cname} boss not defeated: {ls}"
                browser.assert_runtime_clean(f"self_check_boss_{cname}")
            results.append(("cdp_boss_arena_both_courses", True, "Cleared Tier 1 Boss in both Ana1 and LA1"))

    except PreflightError as exc:
        print(f"[ENV ERROR] {exc}")
        return 2
    except Exception as exc:
        results.append(("cdp_self_check_suite", False, f"{type(exc).__name__}: {exc}"))

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    for name, ok, detail in results:
        tag = "PASS" if ok else "FAIL"
        if verbose or not ok:
            print(f"  [{tag}] {name}: {detail}")
    print(f"Self-Check Summary: {passed}/{total} passed")
    return 0 if passed == total else 1


def run_tiers(selected: list[str], verbose: bool = False) -> int:
    tier_modules = {
        "1": ("Tier 1 (Feature Coverage)", tier1.get_tests()),
        "2": ("Tier 2 (Boundary & Negative)", tier2.get_tests()),
        "3": ("Tier 3 (Combinatorial Pairwise)", tier3.get_tests()),
        "4": ("Tier 4 (Real-World Workflows)", tier4.get_tests()),
    }

    data = load_index_data()
    needs_browser = any(
        req_b
        for tkey in selected
        for _, _, req_b, _ in tier_modules[tkey][1]
    )

    grand_pass = 0
    grand_total = 0
    browser_ctx: EdgeBrowserSession | None = None

    try:
        if needs_browser:
            browser_ctx = EdgeBrowserSession()
            browser_ctx.start()

        for tkey in selected:
            label, tests = tier_modules[tkey]
            print(f"\n=== {label} ({len(tests)} tests) ===")
            t_pass = 0
            t0 = time.monotonic()
            for test_id, feat, req_b, fn in tests:
                try:
                    detail = fn(data, browser_ctx if req_b else None)
                    t_pass += 1
                    if verbose:
                        print(f"  [PASS] [{feat}] {test_id}: {detail}")
                except AssertionError as exc:
                    print(f"  [FAIL] [{feat}] {test_id}: {exc}")
                except Exception as exc:
                    print(f"  [FAIL] [{feat}] {test_id}: {type(exc).__name__}: {exc}")
            elapsed = time.monotonic() - t0
            grand_pass += t_pass
            grand_total += len(tests)
            print(f"{label} Summary: {t_pass}/{len(tests)} passed ({elapsed:.2f}s)")

    except PreflightError as exc:
        print(f"[ENV ERROR] {exc}")
        return 2
    finally:
        if browser_ctx is not None:
            browser_ctx.close()

    print(f"\n=== GRAND TOTAL: {grand_pass}/{grand_total} passed ===")
    return 0 if grand_pass == grand_total else 1


def main(argv: list[str] | None = None) -> int:
    _configure_stdio()
    parser = argparse.ArgumentParser(description="Trivial Opaque-Box 4-Tier E2E Test Runner")
    parser.add_argument(
        "--tier",
        choices=("all", "1", "2", "3", "4"),
        default="all",
        help="Run strict 1-to-1 E2E tier(s) (default: all)",
    )
    parser.add_argument(
        "--self-check",
        action="store_true",
        help="Verify parser, verify_trivial.py, and headless Edge CDP harness against current index.html",
    )
    parser.add_argument("-v", "--verbose", action="store_true", help="Print per-test PASS lines")
    args = parser.parse_args(argv)

    if args.self_check:
        return run_self_check_suite(verbose=args.verbose)
    selected = ["1", "2", "3", "4"] if args.tier == "all" else [args.tier]
    return run_tiers(selected, verbose=args.verbose)


if __name__ == "__main__":
    raise SystemExit(main())
