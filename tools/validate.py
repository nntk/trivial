"""Fast static validator for Trivial's modular content/ and src/i18n/ files.

Checks in milliseconds (no browser required):
  - Schema & unique IDs (cards, recipes, stages, bosses)
  - DAG acyclicity & full reachability from starter cards
  - Chapter-by-chapter monotonicity (no forward chapter dependencies)
  - Near-miss disjointness from all recipes
  - Proof Boss integrity (required theorems, phase 1/2/3 wiring)
  - Balanced LaTeX delimiters ($ / $$) and braces ({ / })
  - Swiss German orthography (no Eszett 'ß') & course notation conventions
  - UI i18n key & interpolation placeholder parity across de/en/fr/it

Usage:
  python tools/validate.py
  python tools/validate.py --course analysis1
  python tools/validate.py --stats
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from typing import Any

from trivial_content import (
    LOCALES,
    ROOT,
    assemble_course,
    course_names,
    load_course_files,
    pair_key,
    read_json,
)

SRC_I18N_DIR = ROOT / "src" / "i18n"


def check_math_delimiters(text: str) -> list[str]:
    issues: list[str] = []
    if not isinstance(text, str):
        return issues
    # Strip escaped \$ ONLY when preceded by an even number of backslashes (so `\\$` is preserved)
    cleaned = re.sub(r"(?<!\\)((?:\\\\)*)\\\$", r"\1", text)
    # Count $$ pairs first
    parts = cleaned.split("$$")
    if len(parts) % 2 == 0:
        issues.append("unbalanced '$$' delimiter")
        return issues
    # Outside $$...$$ blocks, single $ must be balanced
    for idx in range(0, len(parts), 2):
        if parts[idx].count("$") % 2 != 0:
            issues.append("unbalanced '$' delimiter")
            break
    return issues


def check_latex_braces(latex: str) -> list[str]:
    depth = 0
    i = 0
    n = len(latex)
    while i < n:
        ch = latex[i]
        if ch == "\\" and i + 1 < n:
            i += 2
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                return ["extra closing '}' in LaTeX"]
        i += 1
    return ["unclosed '{' in LaTeX"] if depth != 0 else []


def check_inline_math_braces(text: str) -> list[str]:
    issues: list[str] = []
    # Mask escaped \$ so literal dollar signs don't mis-pair math delimiters
    masked = text.replace("\\$", "\u0000")
    for m in re.finditer(r"\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$", masked):
        tok = m.group(0)
        body = tok[2:-2] if tok.startswith("$$") else tok[1:-1]
        issues.extend(check_latex_braces(body))
    return issues


def _iter_strings(obj: Any, path: str = ""):
    if isinstance(obj, str):
        yield path, obj
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from _iter_strings(v, f"{path}.{k}" if path else k)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from _iter_strings(v, f"{path}[{i}]")


def validate_ui_i18n() -> list[str]:
    errors: list[str] = []
    maps: dict[str, dict[str, str]] = {}
    for loc in LOCALES:
        p = SRC_I18N_DIR / f"{loc}.json"
        if not p.exists():
            errors.append(f"i18n: missing {p}")
            continue
        data = read_json(p)
        maps[loc] = data
        for k, v in data.items():
            if not isinstance(v, str) or not v.strip():
                errors.append(f"i18n.{loc}.{k}: empty string")
                continue
            if "ß" in v or "ẞ" in v:
                errors.append(f"i18n.{loc}.{k}: contains Eszett 'ß'/'ẞ' (use 'ss'/'SS')")
    if len(maps) == len(LOCALES):
        base = set(maps["de"].keys())
        placeholder_re = re.compile(r"(?<!\\)\{([a-zA-Z_][a-zA-Z0-9_]*)\}")
        for loc in [l for l in LOCALES if l != "de"]:
            missing = sorted(base - set(maps[loc].keys()))
            extra = sorted(set(maps[loc].keys()) - base)
            if missing:
                errors.append(f"i18n.{loc}: missing keys {missing[:8]}")
            if extra:
                errors.append(f"i18n.{loc}: extra keys {extra[:8]}")
            for k in sorted(base & set(maps[loc].keys())):
                base_ph = sorted(placeholder_re.findall(maps["de"][k]))
                loc_ph = sorted(placeholder_re.findall(maps[loc][k]))
                if base_ph != loc_ph:
                    errors.append(
                        f"i18n.{loc}.{k}: placeholder mismatch {loc_ph} != {base_ph}"
                    )
    return errors


def validate_course(name: str) -> tuple[list[str], dict[str, Any]]:
    errors: list[str] = []
    files = load_course_files(name)
    course = assemble_course(files)
    meta = files["meta"]

    # 0. Check for orphaned stage or exercise JSON files unlisted in course.json stageFiles
    listed_stage_files = set(meta.get("stageFiles", []))
    course_root = ROOT / "content" / name
    for sub in ("stages", "exercises"):
        sub_dir = course_root / sub
        if sub_dir.exists():
            on_disk = {p.name for p in sub_dir.glob("*.json")}
            orphans = sorted(on_disk - listed_stage_files)
            if orphans:
                errors.append(f"{name}/{sub}: orphan JSON file(s) not in stageFiles: {orphans}")

    # 1. Card & stage integrity
    card_by_id: dict[str, dict[str, Any]] = {}
    stage_of: dict[str, int] = {}
    stage_ids: set[str] = set()

    for s_idx, (fn, st) in enumerate(files["stages"]):
        sid = st.get("id", "")
        if sid in stage_ids:
            errors.append(f"{name}/{fn}: duplicate stage id {sid!r}")
        stage_ids.add(sid)
        for c in st.get("cards", []):
            cid = c.get("id", "")
            if not cid:
                errors.append(f"{name}/{fn}: card missing id")
                continue
            if cid in card_by_id:
                errors.append(f"{name}/{fn}: duplicate card id {cid!r}")
            card_by_id[cid] = c
            stage_of[cid] = s_idx
            cat = c.get("category")
            if cat not in ("axiom", "catalyst", "theorem"):
                errors.append(f"{name}/{fn}: card {cid!r} has invalid stage category {cat!r}")
            if cat == "theorem" and c.get("isStarter"):
                errors.append(f"{name}/{fn}: theorem {cid!r} must have isStarter=false")
            if cat in ("axiom", "catalyst") and not c.get("isStarter"):
                errors.append(f"{name}/{fn}: {cat} {cid!r} must have isStarter=true")

    for c in files["bosses"].get("auxiliaryCards", []):
        cid = c.get("id", "")
        if cid in card_by_id:
            errors.append(f"{name}/bosses.json: duplicate card id {cid!r}")
        card_by_id[cid] = c
        if c.get("category") != "auxiliary" or c.get("isStarter"):
            errors.append(f"{name}/bosses.json: auxiliary card {cid!r} must have category='auxiliary', isStarter=false")

    # Card text & formula checks
    for cid, c in card_by_id.items():
        text = c.get("text", {})
        if not isinstance(text, dict) or "de" not in text:
            errors.append(f"{name}: card {cid!r} missing required 'de' text")
            continue
        for loc, entry in text.items():
            if loc not in LOCALES:
                errors.append(f"{name}: card {cid!r} unexpected locale {loc!r}")
                continue
            for fld in ("title", "shortDesc", "intuition"):
                val = entry.get(fld, "") if isinstance(entry, dict) else ""
                if not isinstance(val, str) or not val.strip():
                    errors.append(f"{name}: card {cid!r}.text.{loc}.{fld} is empty")
                else:
                    for iss in check_math_delimiters(val) + check_inline_math_braces(val):
                        errors.append(f"{name}: card {cid!r}.text.{loc}.{fld}: {iss}")
        fl = c.get("formulaLatex")
        if isinstance(fl, str) and fl.strip():
            for iss in check_latex_braces(fl):
                errors.append(f"{name}: card {cid!r}.formulaLatex: {iss}")
        op = c.get("operational")
        if op is not None:
            if not isinstance(op, dict):
                errors.append(f"{name}: card {cid!r}.operational must be an object")
            else:
                po = op.get("proofOpener")
                if not isinstance(po, dict) or not str(po.get("de", "")).strip():
                    errors.append(f"{name}: card {cid!r}.operational.proofOpener missing required 'de' text")
                for op_fld in ("proofOpener", "negationNote", "boundaryExample", "boundaryNonExample"):
                    lmap = op.get(op_fld)
                    if lmap is None:
                        continue
                    if not isinstance(lmap, dict):
                        errors.append(f"{name}: card {cid!r}.operational.{op_fld} must be a locale map")
                        continue
                    for loc, val in lmap.items():
                        if loc not in LOCALES:
                            errors.append(f"{name}: card {cid!r}.operational.{op_fld} unexpected locale {loc!r}")
                            continue
                        if not isinstance(val, str) or not val.strip():
                            errors.append(f"{name}: card {cid!r}.operational.{op_fld}.{loc} is empty")
                        else:
                            for iss in check_math_delimiters(val) + check_inline_math_braces(val):
                                errors.append(f"{name}: card {cid!r}.operational.{op_fld}.{loc}: {iss}")
                fnl = op.get("formalNegationLatex")
                if fnl is not None:
                    if not isinstance(fnl, str) or not fnl.strip():
                        errors.append(f"{name}: card {cid!r}.operational.formalNegationLatex must be non-empty string")
                    else:
                        for iss in check_latex_braces(fnl):
                            errors.append(f"{name}: card {cid!r}.operational.formalNegationLatex: {iss}")

    # 2. Recipes, DAG acyclicity, reachability & chapter monotonicity
    recipe_ids: set[str] = set()
    recipe_pairs: dict[tuple[str, str], str] = {}
    outputs_with_recipe: set[str] = set()

    for s_idx, (fn, st) in enumerate(files["stages"]):
        for r in st.get("recipes", []):
            rid = r.get("id", "")
            if rid in recipe_ids:
                errors.append(f"{name}/{fn}: duplicate recipe id {rid!r}")
            recipe_ids.add(rid)
            inps = r.get("inputs", [])
            out_id = r.get("outputCardId", "")
            if len(inps) != 2:
                errors.append(f"{name}/{fn}: recipe {rid!r} must have exactly 2 inputs")
                continue
            a, b = inps
            if a == b:
                errors.append(f"{name}/{fn}: recipe {rid!r} self-combines {a!r}")
            for x in (a, b, out_id):
                if x not in card_by_id:
                    errors.append(f"{name}/{fn}: recipe {rid!r} references unknown card {x!r}")
            if out_id in card_by_id:
                oc = card_by_id[out_id]
                if oc.get("isStarter") or oc.get("category") != "theorem":
                    errors.append(f"{name}/{fn}: recipe {rid!r} output {out_id!r} is not a discoverable theorem")
                if stage_of.get(out_id) != s_idx:
                    errors.append(
                        f"{name}/{fn}: recipe {rid!r} output {out_id!r} belongs to stage {stage_of.get(out_id)}, not {s_idx}"
                    )
            if a in stage_of and b in stage_of and out_id in stage_of:
                out_stage = stage_of[out_id]
                if stage_of[a] > out_stage or stage_of[b] > out_stage:
                    errors.append(
                        f"{name}/{fn}: recipe {rid!r} violates chapter order: "
                        f"{a}(st.{stage_of[a]}) + {b}(st.{stage_of[b]}) -> {out_id}(st.{out_stage})"
                    )
            pk = pair_key(a, b)
            if pk in recipe_pairs:
                errors.append(f"{name}/{fn}: recipe {rid!r} duplicates input pair {pk} (also in {recipe_pairs[pk]!r})")
            recipe_pairs[pk] = rid
            outputs_with_recipe.add(out_id)

            rexp = r.get("reactionExplanation", {})
            if not isinstance(rexp, dict) or not str(rexp.get("de", "")).strip():
                errors.append(f"{name}/{fn}: recipe {rid!r} missing 'de' reactionExplanation")
            else:
                for loc, val in rexp.items():
                    if loc not in LOCALES:
                        errors.append(f"{name}/{fn}: recipe {rid!r} unexpected locale {loc!r}")
                    elif not isinstance(val, str) or not val.strip():
                        errors.append(f"{name}/{fn}: recipe {rid!r}.reactionExplanation.{loc} empty")
                    else:
                        for iss in check_math_delimiters(val) + check_inline_math_braces(val):
                            errors.append(f"{name}/{fn}: recipe {rid!r}.reactionExplanation.{loc}: {iss}")

    # Reachability BFS (simulating chapter-by-chapter unlock)
    reachable: set[str] = {c["id"] for c in course["cards"] if c.get("isStarter")}
    changed = True
    while changed:
        changed = False
        for r in course["recipes"]:
            inps = r.get("inputs", [])
            if len(inps) != 2:
                continue
            a, b = inps
            out_id = r["outputCardId"]
            if a in reachable and b in reachable and out_id not in reachable:
                reachable.add(out_id)
                changed = True

    all_theorems = {c["id"] for c in course["cards"] if not c.get("isStarter") and c.get("category") == "theorem"}
    missing_recipe = sorted(all_theorems - outputs_with_recipe)
    if missing_recipe:
        errors.append(f"{name}: theorems with no recipe: {missing_recipe[:10]}")
    unreachable = sorted(all_theorems - reachable)
    if unreachable:
        errors.append(f"{name}: unreachable theorems (cycle or missing prereq): {unreachable[:10]}")

    # 3. Near-miss counterexamples
    nm_pairs: set[tuple[str, str]] = set()
    for s_idx, (fn, st) in enumerate(files["stages"]):
        for idx, nm in enumerate(st.get("nearMisses", [])):
            inps = nm.get("inputs", [])
            if len(inps) != 2:
                errors.append(f"{name}/{fn}: nearMiss[{idx}] must have 2 inputs")
                continue
            a, b = inps
            for x in (a, b):
                if x not in card_by_id:
                    errors.append(f"{name}/{fn}: nearMiss[{idx}] unknown card {x!r}")
            pk = pair_key(a, b)
            if pk in recipe_pairs:
                errors.append(f"{name}/{fn}: nearMiss {pk} collides with recipe {recipe_pairs[pk]!r}")
            if pk in nm_pairs:
                errors.append(f"{name}/{fn}: duplicate nearMiss pair {pk}")
            nm_pairs.add(pk)
            ce = nm.get("counterexampleLatex")
            if isinstance(ce, str) and ce.strip():
                for iss in check_latex_braces(ce):
                    errors.append(f"{name}/{fn}: nearMiss[{idx}].counterexampleLatex: {iss}")
            exp = nm.get("explanation", {})
            if not isinstance(exp, dict) or not str(exp.get("de", "")).strip():
                errors.append(f"{name}/{fn}: nearMiss[{idx}] missing 'de' explanation")
            else:
                for loc, val in exp.items():
                    if isinstance(val, str):
                        for iss in check_math_delimiters(val) + check_inline_math_braces(val):
                            errors.append(f"{name}/{fn}: nearMiss[{idx}].explanation.{loc}: {iss}")

    # 4. Proof Bosses
    boss_ids: set[str] = set()
    for b in course["bosses"]:
        bid = b.get("id", "")
        if bid in boss_ids:
            errors.append(f"{name}/bosses.json: duplicate boss id {bid!r}")
        boss_ids.add(bid)
        for req in b.get("requiredTheoremIds", []):
            if req not in all_theorems:
                errors.append(f"{name}/bosses.json: boss {bid!r} requires unknown theorem {req!r}")
        hyp_cards = {h["cardId"] for h in b.get("phase1Hypotheses", [])}
        p2 = b.get("phase2Target", {})
        aux_id = p2.get("auxiliaryCardId", "")
        if aux_id not in card_by_id or card_by_id[aux_id].get("category") != "auxiliary":
            errors.append(f"{name}/bosses.json: boss {bid!r} unknown auxiliaryCardId {aux_id!r}")
        p2_inputs = p2.get("inputs", [])
        if len(p2_inputs) != 2:
            errors.append(f"{name}/bosses.json: boss {bid!r} phase2Target.inputs must have 2 items")
        for x in p2_inputs:
            if x not in hyp_cards and x not in card_by_id:
                errors.append(f"{name}/bosses.json: boss {bid!r} phase2 input {x!r} not in hypotheses or deck")
        p3 = b.get("phase3Strike", {})
        p3_inputs = p3.get("inputs", [])
        if len(p3_inputs) != 2:
            errors.append(f"{name}/bosses.json: boss {bid!r} phase3Strike.inputs must have 2 items")
        if aux_id not in p3_inputs:
            errors.append(f"{name}/bosses.json: boss {bid!r} phase3 inputs must include {aux_id!r}")
        for x in p3_inputs:
            if x != aux_id and x not in card_by_id:
                errors.append(f"{name}/bosses.json: boss {bid!r} phase3 input {x!r} unknown")
        for bfld, bmap in (
            ("title", b.get("title")),
            ("problemStatement", b.get("problemStatement")),
            ("phase2Target.explanation", p2.get("explanation")),
            ("phase3Strike.victoryProofSkeleton", p3.get("victoryProofSkeleton")),
        ):
            if not isinstance(bmap, dict) or not str(bmap.get("de", "")).strip():
                errors.append(f"{name}/bosses.json: boss {bid!r}.{bfld} missing 'de'")
            else:
                for loc, val in bmap.items():
                    if isinstance(val, str):
                        for iss in check_math_delimiters(val) + check_inline_math_braces(val):
                            errors.append(f"{name}/bosses.json: boss {bid!r}.{bfld}.{loc}: {iss}")
        for h_i, hyp in enumerate(b.get("phase1Hypotheses", [])):
            htext = hyp.get("text")
            if not isinstance(htext, dict) or not str(htext.get("de", "")).strip():
                errors.append(f"{name}/bosses.json: boss {bid!r}.phase1Hypotheses[{h_i}].text missing 'de'")
            else:
                for loc, val in htext.items():
                    if isinstance(val, str):
                        for iss in check_math_delimiters(val) + check_inline_math_braces(val):
                            errors.append(f"{name}/bosses.json: boss {bid!r}.phase1Hypotheses[{h_i}].text.{loc}: {iss}")

    # 4b. Practice Exercises (optional per stage)
    ex_ids: set[str] = set()
    valid_stage_ids = set(stage_ids)
    for fn, ex_file in files.get("exercises", []):
        for ex in ex_file.get("exercises", []):
            eid = ex.get("id", "")
            if not eid:
                errors.append(f"{name}/exercises/{fn}: exercise missing id")
                continue
            if eid in ex_ids:
                errors.append(f"{name}/exercises/{fn}: duplicate exercise id {eid!r}")
            ex_ids.add(eid)
            if ex.get("stageId") not in valid_stage_ids:
                errors.append(f"{name}/exercises/{fn}: {eid!r} unknown stageId {ex.get('stageId')!r}")
            if ex.get("difficulty") not in ("warmup", "standard", "exam"):
                errors.append(f"{name}/exercises/{fn}: {eid!r} invalid difficulty {ex.get('difficulty')!r}")
            kind = ex.get("kind")
            if kind not in ("true_false", "multiple_choice", "self_check", "guided_proof"):
                errors.append(f"{name}/exercises/{fn}: {eid!r} invalid kind {kind!r}")
            if kind == "true_false" and not isinstance(ex.get("correctBool"), bool):
                errors.append(f"{name}/exercises/{fn}: {eid!r} true_false missing boolean correctBool")
            if kind == "multiple_choice":
                opts = ex.get("options", [])
                opt_ids = {o.get("id") for o in opts if isinstance(o, dict)}
                if len(opts) < 2 or ex.get("correctOptionId") not in opt_ids:
                    errors.append(f"{name}/exercises/{fn}: {eid!r} invalid multiple_choice options/correctOptionId")
            if kind == "guided_proof":
                gsteps = ex.get("guidedSteps", [])
                if not isinstance(gsteps, list) or len(gsteps) == 0:
                    errors.append(f"{name}/exercises/{fn}: {eid!r} guided_proof must define non-empty guidedSteps")
                else:
                    step_ids: set[str] = set()
                    for s_i, stp in enumerate(gsteps):
                        if not isinstance(stp, dict):
                            errors.append(f"{name}/exercises/{fn}: {eid!r} guidedSteps[{s_i}] must be an object")
                            continue
                        sid = stp.get("id", "")
                        if not sid or sid in step_ids:
                            errors.append(f"{name}/exercises/{fn}: {eid!r} guidedSteps[{s_i}] missing or duplicate id")
                        step_ids.add(sid)
                        if stp.get("role") not in ("select_block", "unfold_def", "adapt_step", "conclude"):
                            errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} invalid role {stp.get('role')!r}")
                        mech = stp.get("mechanic")
                        if mech not in ("select_blocks", "fill_template", "freeform_step", "choice"):
                            errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} invalid mechanic {mech!r}")
                        for sfld in ("prompt", "canonicalProofLine"):
                            sm = stp.get(sfld, {})
                            if not isinstance(sm, dict) or not str(sm.get("de", "")).strip():
                                errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} missing 'de' {sfld}")
                        if mech == "select_blocks":
                            pool = stp.get("poolCardIds", [])
                            req = stp.get("requiredCardIds", [])
                            if not pool or not req or not set(req).issubset(set(pool)):
                                errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} invalid poolCardIds/requiredCardIds")
                            for cid in pool:
                                if cid not in card_by_id:
                                    errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} unknown card {cid!r}")
                        elif mech == "fill_template":
                            blanks = stp.get("blanks", [])
                            imode = stp.get("inputMode")
                            if imode not in ("tokens", "freeform") or not blanks:
                                errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} invalid fill_template inputMode/blanks")
                            tpl_map = stp.get("template", {})
                            blank_ids = {blk.get("id", "") for blk in blanks if isinstance(blk, dict)}
                            if not isinstance(tpl_map, dict) or not str(tpl_map.get("de", "")).strip():
                                errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} fill_template missing 'de' template")
                            else:
                                for tloc, tval in tpl_map.items():
                                    if isinstance(tval, str):
                                        refs = set(re.findall(r"\{\{([a-zA-Z0-9_-]+)\}\}", tval))
                                        unknown_refs = sorted(refs - blank_ids)
                                        if unknown_refs:
                                            errors.append(
                                                f"{name}/exercises/{fn}: {eid!r} step {sid!r}.template.{tloc} references unknown blank(s) {unknown_refs}"
                                            )
                                        missing_refs = sorted(blank_ids - refs)
                                        if missing_refs:
                                            errors.append(
                                                f"{name}/exercises/{fn}: {eid!r} step {sid!r}.template.{tloc} omits blank(s) {missing_refs}"
                                            )
                            tok_ids = {tk.get("id") for tk in stp.get("tokens", []) if isinstance(tk, dict)}
                            for blk in blanks:
                                bid = blk.get("id", "")
                                if imode == "tokens":
                                    acc = blk.get("acceptedTokenIds", [])
                                    if not acc or not set(acc).issubset(tok_ids):
                                        errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} blank {bid!r} invalid acceptedTokenIds")
                                else:
                                    if not blk.get("acceptedExpressions"):
                                        errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} blank {bid!r} missing acceptedExpressions")
                        elif mech == "freeform_step":
                            if not isinstance(stp.get("checklist"), list) or len(stp.get("checklist", [])) == 0:
                                errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} freeform_step missing checklist")
                        elif mech == "choice":
                            copts = stp.get("options", [])
                            cids = {o.get("id") for o in copts if isinstance(o, dict)}
                            if len(copts) < 2 or stp.get("correctOptionId") not in cids:
                                errors.append(f"{name}/exercises/{fn}: {eid!r} step {sid!r} invalid choice options/correctOptionId")
            for cid in ex.get("relatedCardIds", []):
                if cid not in card_by_id:
                    errors.append(f"{name}/exercises/{fn}: {eid!r} unknown relatedCardId {cid!r}")
            for fld in ("title", "prompt", "solution"):
                m = ex.get(fld, {})
                if not isinstance(m, dict) or not str(m.get("de", "")).strip():
                    errors.append(f"{name}/exercises/{fn}: {eid!r}.{fld} missing 'de'")
                else:
                    for loc, val in m.items():
                        if isinstance(val, str):
                            for iss in check_math_delimiters(val) + check_inline_math_braces(val):
                                errors.append(f"{name}/exercises/{fn}: {eid!r}.{fld}.{loc}: {iss}")
            ver = ex.get("verification")
            if ver is not None:
                allowed_axioms = {"propext", "Classical.choice", "Quot.sound"}
                for req_k in ("engine", "theoremName", "leanSource", "verifiedAt"):
                    if not isinstance(ver.get(req_k), str) or not ver[req_k].strip():
                        errors.append(f"{name}/exercises/{fn}: {eid!r}.verification.{req_k} missing/empty")
                axs = ver.get("axioms")
                if not isinstance(axs, list) or not set(axs).issubset(allowed_axioms):
                    errors.append(f"{name}/exercises/{fn}: {eid!r}.verification.axioms invalid: {axs!r}")
                src_code = str(ver.get("leanSource", ""))
                # Strip `--` line comments and `/- ... -/` block comments before checking banned constructs
                cleaned_lean = re.sub(r"/-.*?-/", "", src_code, flags=re.S)
                cleaned_lean = re.sub(r"--[^\n]*", "", cleaned_lean)
                banned_lean_re = re.compile(
                    r"\b(?:sorry|sorryAx|admit|native_decide|unsafe)\b"
                    r"|(?:^|;)\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|local|scoped|noncomputable)\s+)*axiom\b"
                    r"|\bset_option\s+(?:warningAsError|linter\.)"
                    r"|(?:^|;)\s*#eval\b"
                    r"|@\[(?:[^\]]*\b)?(?:implemented_by|extern)\b",
                    re.M,
                )
                if banned_lean_re.search(cleaned_lean):
                    errors.append(f"{name}/exercises/{fn}: {eid!r}.verification.leanSource contains banned construct")

    # 4c. Counterexample drills validation (if present)
    ce_seen: set[str] = set()
    for drill in course.get("counterexampleDrills", []):
        did = drill.get("id", "<missing>")
        if did in ce_seen:
            errors.append(f"{name}/counterexamples.json: duplicate drill id {did!r}")
        ce_seen.add(did)
        if drill.get("courseId") != meta.get("courseId"):
            errors.append(f"{name}/counterexamples.json: {did!r} has wrong courseId {drill.get('courseId')!r}")
        cid = drill.get("cardId")
        if cid not in card_by_id:
            errors.append(f"{name}/counterexamples.json: {did!r} references unknown cardId {cid!r}")
        for field in ("theoremTitle", "theoremStatement"):
            for loc in LOCALES:
                txt = (drill.get(field) or {}).get(loc, "")
                if not isinstance(txt, str) or not txt.strip():
                    errors.append(f"{name}/counterexamples.json: {did!r}.{field}.{loc} missing/empty")
                for iss in check_math_delimiters(txt) + check_inline_math_braces(txt):
                    errors.append(f"{name}/counterexamples.json: {did!r}.{field}.{loc}: {iss}")
        hyps = drill.get("hypotheses") or []
        if not hyps:
            errors.append(f"{name}/counterexamples.json: {did!r} has no hypotheses")
        for hyp in hyps:
            hid = hyp.get("id", "<missing>")
            opts = hyp.get("options") or []
            if len(opts) < 2 or not any(o.get("isCorrect") for o in opts):
                errors.append(f"{name}/counterexamples.json: {did!r}.{hid} must have >=2 options with >=1 correct")
            for field in ("hypothesisLabel", "prompt"):
                for loc in LOCALES:
                    txt = (hyp.get(field) or {}).get(loc, "")
                    if not isinstance(txt, str) or not txt.strip():
                        errors.append(f"{name}/counterexamples.json: {did!r}.{hid}.{field}.{loc} missing/empty")
                    for iss in check_math_delimiters(txt) + check_inline_math_braces(txt):
                        errors.append(f"{name}/counterexamples.json: {did!r}.{hid}.{field}.{loc}: {iss}")
            for opt in opts:
                oid = opt.get("id", "<missing>")
                for field in ("text", "explanation"):
                    for loc in LOCALES:
                        txt = (opt.get(field) or {}).get(loc, "")
                        if not isinstance(txt, str) or not txt.strip():
                            errors.append(f"{name}/counterexamples.json: {did!r}.{hid}.{oid}.{field}.{loc} missing/empty")
                        for iss in check_math_delimiters(txt) + check_inline_math_braces(txt):
                            errors.append(f"{name}/counterexamples.json: {did!r}.{hid}.{oid}.{field}.{loc}: {iss}")

    # 5. Swiss German (no Eszett) & course-specific professor notation
    for path, val in _iter_strings(course):
        if "ß" in val or "ẞ" in val:
            errors.append(f"{name}: Eszett 'ß'/'ẞ' found at {path}")
        if meta.get("courseId") == "trivial_analysis1_v1":
            if re.search(r"\\ln\b", val):
                errors.append(f"{name}: Schlein notation uses \\log, not \\ln (at {path})")
            if re.search(r"\\(?:operatorname|mathrm)\{Bild\}", val):
                errors.append(f"{name}: Schlein notation uses \\operatorname{{Ran}}, not Bild (at {path})")
        elif meta.get("courseId") == "trivial_linalg1_v1":
            for label, pat in (
                (r"\mathbb{K}", r"\\mathbb\{K\}"),
                (r"\dim_K", r"\\dim_K"),
                ("Bild", r"\\(?:operatorname|mathrm)\{Bild\}"),
                ("Rang", r"\\(?:operatorname|mathrm)\{Rang\}"),
                (r"A^T/A^\top", r"\^T\b|\^\\top"),
                ("I_n", r"(?<![A-Za-z])I_n\b"),
            ):
                if re.search(pat, val):
                    errors.append(f"{name}: Kresch notation bans {label} (at {path})")

    # Stats summary
    en_cards = sum(1 for c in course["cards"] if "en" in c.get("text", {}))
    fr_cards = sum(1 for c in course["cards"] if "fr" in c.get("text", {}))
    it_cards = sum(1 for c in course["cards"] if "it" in c.get("text", {}))
    stats = {
        "name": name,
        "stages": len(files["stages"]),
        "cards": len(course["cards"]),
        "starters": sum(1 for c in course["cards"] if c.get("isStarter")),
        "theorems": len(all_theorems),
        "recipes": len(course["recipes"]),
        "nearMisses": len(course["nearMisses"]),
        "bosses": len(course["bosses"]),
        "exercises": len(course.get("exercises", [])),
        "en_cards": en_cards,
        "fr_cards": fr_cards,
        "it_cards": it_cards,
        "per_stage": [
            {
                "file": fn,
                "key": st["key"],
                "starters": sum(1 for c in st["cards"] if c.get("isStarter")),
                "theorems": sum(1 for c in st["cards"] if not c.get("isStarter")),
                "recipes": len(st.get("recipes", [])),
                "nearMisses": len(st.get("nearMisses", [])),
                "en": sum(1 for c in st["cards"] if "en" in c.get("text", {})),
            }
            for fn, st in files["stages"]
        ],
    }
    return errors, stats


def validate_all(courses: list[str] | None = None, show_stats: bool = False) -> int:
    all_errors = validate_ui_i18n()
    targets = courses or course_names()
    for name in targets:
        errs, stats = validate_course(name)
        all_errors.extend(errs)
        if show_stats:
            print(
                f"[{name}] {stats['stages']} stages | {stats['cards']} cards "
                f"({stats['starters']} starters, {stats['theorems']} theorems, "
                f"en={stats['en_cards']}/{stats['cards']}, fr={stats['fr_cards']}/{stats['cards']}, it={stats['it_cards']}/{stats['cards']}) | "
                f"{stats['recipes']} recipes | {stats['nearMisses']} near-misses | {stats['bosses']} bosses | {stats['exercises']} exercises"
            )
            for s in stats["per_stage"]:
                print(
                    f"  {s['file']:14s} ({s['key']:5s}): "
                    f"{s['starters']:2d} starters, {s['theorems']:2d} thms, "
                    f"{s['recipes']:2d} recipes, {s['nearMisses']:1d} nm, en={s['en']}/{s['starters']+s['theorems']}"
                )
    if all_errors:
        print(f"[FAIL] {len(all_errors)} validation error(s):", file=sys.stderr)
        for e in all_errors[:40]:
            print(f"  - {e}", file=sys.stderr)
        if len(all_errors) > 40:
            print(f"  ... and {len(all_errors) - 40} more", file=sys.stderr)
        return 1
    print(f"[OK] Validated UI i18n + {len(targets)} course(s) ({', '.join(targets)}) with 0 errors")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--course", action="append", help="Validate only the given course folder name (repeatable)")
    ap.add_argument("--stats", action="store_true", help="Print per-chapter card/recipe/locale stats")
    cli_args = ap.parse_args()
    sys.exit(validate_all(cli_args.course, show_stats=cli_args.stats))
