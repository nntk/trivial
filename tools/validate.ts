/**
 * Fast static validator for Trivial's modular content/ (canonical DE + locales/{en,fr,it}/)
 * and src/i18n/ files. Runs natively on Node.js 22 with zero extra dependencies.
 *
 * Usage:
 *   node tools/validate.ts
 *   node tools/validate.ts --course analysis1
 *   node tools/validate.ts --stats
 *   node tools/validate.ts --missing-locales
 *   node tools/validate.ts --strict-locales
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_LOCALES,
  ROOT,
  TRANSLATION_LOCALES,
  assembleCourse,
  collectMissingLocales,
  courseNames,
  findInlineNonDeLocales,
  loadCourseFiles,
  readJson
} from './content-fs.ts';
import { pairKey, type TranslationLocale } from '../src/data/courseAssembly.ts';
import type { MathCard } from '../src/types.ts';

const SRC_I18N_DIR = path.join(ROOT, 'src', 'i18n');
const ALLOWED_LEAN_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
const VALID_MISCONCEPTION_TAGS = new Set([
  'quantifier_order',
  'missing_hypothesis',
  'domain_or_char_edge_case',
  'algebraic_bound',
  'converse_confusion',
  'logical_negation'
]);
const VALID_VISUAL_LAB_IDS = new Set(['eps_n', 'eps_delta_ivt', 'linmap_2d', 'deriv_integral']);
const BANNED_LEAN_RE =
  /\b(?:sorry|sorryAx|admit|native_decide|unsafe)\b|(?:^|;)\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|local|scoped|noncomputable)\s+)*axiom\b|\bset_option\s+(?:warningAsError|linter\.)|(?:^|;)\s*#eval\b|@\[(?:[^\]]*\b)?(?:implemented_by|extern)\b|(?:^|;)\s*(?:(?:private|protected|local|scoped)\s+)*(?:elab|elab_rules|macro|macro_rules|syntax|declare_syntax_cat|initialize|builtin_initialize|run_cmd)\b/m;

function stripLeanNestedComments(source: string): string {
  const out: string[] = [];
  let i = 0;
  let depth = 0;
  while (i < source.length) {
    const ch = source[i];
    const nxt = i + 1 < source.length ? source[i + 1] : '';
    if (depth > 0) {
      if (ch === '/' && nxt === '-') { depth += 1; i += 2; }
      else if (ch === '-' && nxt === '/') { depth -= 1; i += 2; }
      else { if (ch === '\n') out.push('\n'); i += 1; }
    } else if (ch === '-' && nxt === '-') {
      while (i < source.length && source[i] !== '\n') i += 1;
    } else if (ch === '/' && nxt === '-') {
      depth = 1; i += 2;
    } else {
      out.push(ch); i += 1;
    }
  }
  return out.join('');
}

function validateLeanReceipt(
  ver: { engine?: unknown; theoremName?: unknown; axioms?: unknown; leanSource?: unknown; verifiedAt?: unknown },
  ctx: string,
  errors: string[]
): void {
  for (const reqK of ['engine', 'theoremName', 'leanSource', 'verifiedAt'] as const) {
    if (!isNonEmptyString(ver[reqK])) {
      errors.push(`${ctx}.verification.${reqK} missing/empty`);
    }
  }
  if (!Array.isArray(ver.axioms) || !ver.axioms.every((ax) => ALLOWED_LEAN_AXIOMS.has(ax))) {
    errors.push(`${ctx}.verification.axioms invalid: ${JSON.stringify(ver.axioms)}`);
  }
  const cleanedLean = stripLeanNestedComments(String(ver.leanSource ?? ''));
  if (BANNED_LEAN_RE.test(cleanedLean)) {
    errors.push(`${ctx}.verification.leanSource contains banned construct`);
  }
}

function checkMathDelimiters(text: unknown): string[] {
  const issues: string[] = [];
  if (typeof text !== 'string') return issues;
  const cleaned = text.replace(/(?<!\\)((?:\\\\)*)\\\$/g, '$1');
  const parts = cleaned.split('$$');
  if (parts.length % 2 === 0) {
    issues.push("unbalanced '$$' delimiter");
    return issues;
  }
  for (let i = 0; i < parts.length; i += 2) {
    const dollarCount = (parts[i].match(/\$/g) ?? []).length;
    if (dollarCount % 2 !== 0) {
      issues.push("unbalanced '$' delimiter");
      break;
    }
  }
  return issues;
}

function checkLatexBraces(latex: string): string[] {
  let depth = 0;
  for (let i = 0; i < latex.length; i++) {
    const ch = latex[i];
    if (ch === '\\' && i + 1 < latex.length) {
      i += 1;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth < 0) return ["extra closing '}' in LaTeX"];
    }
  }
  return depth !== 0 ? ["unclosed '{' in LaTeX"] : [];
}

function checkInlineMathBraces(text: string): string[] {
  const issues: string[] = [];
  const masked = text.replace(/\\\$/g, '\u0000');
  const re = /\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$/g;
  for (const m of masked.matchAll(re)) {
    const tok = m[0];
    const body = tok.startsWith('$$') ? tok.slice(2, -2) : tok.slice(1, -1);
    issues.push(...checkLatexBraces(body));
  }
  return issues;
}

function walkStrings(obj: unknown, currentPath: string, cb: (p: string, v: string) => void): void {
  if (typeof obj === 'string') {
    cb(currentPath, obj);
  } else if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      walkStrings(obj[i], `${currentPath}[${i}]`, cb);
    }
  } else if (typeof obj === 'object' && obj !== null) {
    for (const [k, v] of Object.entries(obj)) {
      walkStrings(v, currentPath ? `${currentPath}.${k}` : k, cb);
    }
  }
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isLocaleRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function validateUiI18n(): string[] {
  const errors: string[] = [];
  const maps = new Map<string, Record<string, string>>();

  for (const loc of ALL_LOCALES) {
    const p = path.join(SRC_I18N_DIR, `${loc}.json`);
    if (!fs.existsSync(p)) {
      errors.push(`i18n: missing ${p}`);
      continue;
    }
    const data = readJson<Record<string, string>>(p);
    maps.set(loc, data);
    for (const [k, v] of Object.entries(data)) {
      if (!isNonEmptyString(v)) {
        errors.push(`i18n.${loc}.${k}: empty string`);
        continue;
      }
      if (v.includes('ß') || v.includes('ẞ')) {
        errors.push(`i18n.${loc}.${k}: contains Eszett 'ß'/'ẞ' (use 'ss'/'SS')`);
      }
    }
  }

  if (maps.size === ALL_LOCALES.length) {
    const deMap = maps.get('de')!;
    const baseKeys = new Set(Object.keys(deMap));
    const placeholderRe = /(?<!\\)\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;

    for (const loc of ALL_LOCALES) {
      if (loc === 'de') continue;
      const locMap = maps.get(loc)!;
      const locKeys = new Set(Object.keys(locMap));

      const missing = [...baseKeys].filter((k) => !locKeys.has(k)).sort();
      const extra = [...locKeys].filter((k) => !baseKeys.has(k)).sort();
      if (missing.length > 0) errors.push(`i18n.${loc}: missing keys ${JSON.stringify(missing.slice(0, 8))}`);
      if (extra.length > 0) errors.push(`i18n.${loc}: extra keys ${JSON.stringify(extra.slice(0, 8))}`);

      for (const k of [...baseKeys].filter((key) => locKeys.has(key)).sort()) {
        const basePh = [...deMap[k].matchAll(placeholderRe)].map((m) => m[1]).sort();
        const locPh = [...locMap[k].matchAll(placeholderRe)].map((m) => m[1]).sort();
        if (JSON.stringify(basePh) !== JSON.stringify(locPh)) {
          errors.push(`i18n.${loc}.${k}: placeholder mismatch ${JSON.stringify(locPh)} != ${JSON.stringify(basePh)}`);
        }
      }
    }
  }
  return errors;
}

interface StageStat {
  file: string;
  key: string;
  starters: number;
  theorems: number;
  recipes: number;
  nearMisses: number;
  en: number;
}

interface CourseStats {
  name: string;
  stages: number;
  cards: number;
  starters: number;
  theorems: number;
  recipes: number;
  nearMisses: number;
  bosses: number;
  exercises: number;
  enCards: number;
  frCards: number;
  itCards: number;
  perStage: StageStat[];
  missingByFile: Record<string, Record<TranslationLocale, string[]>>;
  missingTotals: Record<TranslationLocale, number>;
}

function validateCourse(name: string): { errors: string[]; stats: CourseStats } {
  const errors: string[] = [];
  const files = loadCourseFiles(name);
  const course = assembleCourse(files);
  const { meta } = files;
  const allLocaleSet = new Set<string>(ALL_LOCALES);

  errors.push(...files.overlayErrors);

  // 0a. Enforce canonical DE-only purity when locales/ directory is active
  if (files.hasLocalesDir) {
    const can = files.canonical;
    errors.push(...findInlineNonDeLocales(can.meta, `${name}/course.json`));
    errors.push(...findInlineNonDeLocales(can.bosses, `${name}/bosses.json`));
    errors.push(...findInlineNonDeLocales(can.counterexamples, `${name}/counterexamples.json`));
    for (const [fn, stCan] of can.stages) {
      errors.push(...findInlineNonDeLocales(stCan, `${name}/stages/${fn}`));
    }
    for (const [fn, exCan] of can.exercises) {
      errors.push(...findInlineNonDeLocales(exCan, `${name}/exercises/${fn}`));
    }
  }

  // 0. Check for orphaned stage or exercise JSON files unlisted in course.json stageFiles
  const listedStageFiles = new Set(meta.stageFiles ?? []);
  const courseRoot = path.join(ROOT, 'content', name);
  for (const sub of ['stages', 'exercises']) {
    const subDir = path.join(courseRoot, sub);
    if (fs.existsSync(subDir)) {
      const orphans = fs
        .readdirSync(subDir)
        .filter((f) => f.endsWith('.json') && !listedStageFiles.has(f))
        .sort();
      if (orphans.length > 0) {
        errors.push(`${name}/${sub}: orphan JSON file(s) not in stageFiles: ${JSON.stringify(orphans)}`);
      }
    }
  }

  // 1. Card & stage integrity
  const cardById = new Map<string, MathCard>();
  const stageOf = new Map<string, number>();
  const stageIds = new Set<string>();

  files.stages.forEach(([fn, st], sIdx) => {
    const sid = st.id || '';
    if (stageIds.has(sid)) errors.push(`${name}/${fn}: duplicate stage id '${sid}'`);
    stageIds.add(sid);
    if (st.semesterWeeks !== undefined) {
      if (
        !Array.isArray(st.semesterWeeks) ||
        st.semesterWeeks.length === 0 ||
        !st.semesterWeeks.every((w) => Number.isInteger(w) && w >= 1 && w <= 14)
      ) {
        errors.push(`${name}/${fn}: semesterWeeks must be a non-empty array of integers in 1..14`);
      }
    }
    for (const c of st.cards ?? []) {
      const cid = c.id || '';
      if (!cid) {
        errors.push(`${name}/${fn}: card missing id`);
        continue;
      }
      if (cardById.has(cid)) errors.push(`${name}/${fn}: duplicate card id '${cid}'`);
      cardById.set(cid, c);
      stageOf.set(cid, sIdx);
      if (c.category !== 'axiom' && c.category !== 'catalyst' && c.category !== 'theorem') {
        errors.push(`${name}/${fn}: card '${cid}' has invalid stage category '${String(c.category)}'`);
      }
      if (c.category === 'theorem' && c.isStarter) {
        errors.push(`${name}/${fn}: theorem '${cid}' must have isStarter=false`);
      }
      if ((c.category === 'axiom' || c.category === 'catalyst') && !c.isStarter) {
        errors.push(`${name}/${fn}: ${c.category} '${cid}' must have isStarter=true`);
      }
    }
  });

  for (const c of files.bosses.auxiliaryCards ?? []) {
    if (cardById.has(c.id)) errors.push(`${name}/bosses.json: duplicate card id '${c.id}'`);
    cardById.set(c.id, c);
    if (c.category !== 'auxiliary' || c.isStarter) {
      errors.push(`${name}/bosses.json: auxiliary card '${c.id}' must have category='auxiliary', isStarter=false`);
    }
  }

  // Card text & formula checks
  for (const [cid, c] of cardById.entries()) {
    const text = c.text as unknown;
    if (!isLocaleRecord(text) || !('de' in text)) {
      errors.push(`${name}: card '${cid}' missing required 'de' text`);
      continue;
    }
    for (const [loc, entry] of Object.entries(text)) {
      if (!allLocaleSet.has(loc)) {
        errors.push(`${name}: card '${cid}' unexpected locale '${loc}'`);
        continue;
      }
      for (const fld of ['title', 'shortDesc', 'intuition'] as const) {
        const val = isLocaleRecord(entry) ? entry[fld] : '';
        if (!isNonEmptyString(val)) {
          errors.push(`${name}: card '${cid}'.text.${loc}.${fld} is empty`);
        } else {
          for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
            errors.push(`${name}: card '${cid}'.text.${loc}.${fld}: ${iss}`);
          }
        }
      }
    }
    if (isNonEmptyString(c.formulaLatex)) {
      for (const iss of checkLatexBraces(c.formulaLatex)) {
        errors.push(`${name}: card '${cid}'.formulaLatex: ${iss}`);
      }
    }
    if (c.visualLabId !== undefined && !VALID_VISUAL_LAB_IDS.has(c.visualLabId)) {
      errors.push(`${name}: card '${cid}'.visualLabId invalid: '${String(c.visualLabId)}'`);
    }
    const op = c.operational as unknown;
    if (op !== undefined && op !== null) {
      if (!isLocaleRecord(op)) {
        errors.push(`${name}: card '${cid}'.operational must be an object`);
      } else {
        const opKeys = [
          'proofOpener',
          'formalNegationLatex',
          'negationNote',
          'boundaryExample',
          'boundaryNonExample',
          'whenToApply',
          'hypothesisChecklist',
          'typicalTrap'
        ];
        if (!opKeys.some((k) => op[k] !== undefined && op[k] !== null)) {
          errors.push(`${name}: card '${cid}'.operational must define at least one field`);
        }
        for (const opFld of [
          'proofOpener',
          'negationNote',
          'boundaryExample',
          'boundaryNonExample',
          'whenToApply',
          'typicalTrap'
        ]) {
          const lmap = op[opFld];
          if (lmap === undefined || lmap === null) continue;
          if (!isLocaleRecord(lmap) || !isNonEmptyString(lmap.de)) {
            errors.push(`${name}: card '${cid}'.operational.${opFld} missing required 'de' text`);
            continue;
          }
          for (const [loc, val] of Object.entries(lmap)) {
            if (!allLocaleSet.has(loc)) {
              errors.push(`${name}: card '${cid}'.operational.${opFld} unexpected locale '${loc}'`);
              continue;
            }
            if (!isNonEmptyString(val)) {
              errors.push(`${name}: card '${cid}'.operational.${opFld}.${loc} is empty`);
            } else {
              for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
                errors.push(`${name}: card '${cid}'.operational.${opFld}.${loc}: ${iss}`);
              }
            }
          }
        }
        if (op.hypothesisChecklist !== undefined && op.hypothesisChecklist !== null) {
          if (!Array.isArray(op.hypothesisChecklist) || op.hypothesisChecklist.length === 0) {
            errors.push(`${name}: card '${cid}'.operational.hypothesisChecklist must be a non-empty array`);
          } else {
            op.hypothesisChecklist.forEach((item, hIdx) => {
              if (!isLocaleRecord(item) || !isNonEmptyString(item.de)) {
                errors.push(`${name}: card '${cid}'.operational.hypothesisChecklist[${hIdx}] missing 'de'`);
              } else {
                for (const [loc, val] of Object.entries(item)) {
                  if (!allLocaleSet.has(loc)) {
                    errors.push(`${name}: card '${cid}'.operational.hypothesisChecklist[${hIdx}] unexpected locale '${loc}'`);
                  } else if (!isNonEmptyString(val)) {
                    errors.push(`${name}: card '${cid}'.operational.hypothesisChecklist[${hIdx}].${loc} is empty`);
                  } else {
                    for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
                      errors.push(`${name}: card '${cid}'.operational.hypothesisChecklist[${hIdx}].${loc}: ${iss}`);
                    }
                  }
                }
              }
            });
          }
        }
        const fnl = op.formalNegationLatex;
        if (fnl !== undefined && fnl !== null) {
          if (!isNonEmptyString(fnl)) {
            errors.push(`${name}: card '${cid}'.operational.formalNegationLatex must be non-empty string`);
          } else {
            for (const iss of checkLatexBraces(fnl)) {
              errors.push(`${name}: card '${cid}'.operational.formalNegationLatex: ${iss}`);
            }
          }
        }
      }
    }
  }

  // 2. Recipes, DAG acyclicity, reachability & chapter monotonicity
  const recipeIds = new Set<string>();
  const recipePairs = new Map<string, string>();
  const outputsWithRecipe = new Set<string>();

  files.stages.forEach(([fn, st], sIdx) => {
    for (const r of st.recipes ?? []) {
      const rid = r.id || '';
      if (recipeIds.has(rid)) errors.push(`${name}/${fn}: duplicate recipe id '${rid}'`);
      recipeIds.add(rid);
      const inps = r.inputs ?? [];
      const outId = r.outputCardId || '';
      if (inps.length !== 2) {
        errors.push(`${name}/${fn}: recipe '${rid}' must have exactly 2 inputs`);
        continue;
      }
      const [a, b] = inps;
      if (a === b) errors.push(`${name}/${fn}: recipe '${rid}' self-combines '${a}'`);
      for (const x of [a, b, outId]) {
        if (!cardById.has(x)) errors.push(`${name}/${fn}: recipe '${rid}' references unknown card '${x}'`);
      }
      const oc = cardById.get(outId);
      if (oc) {
        if (oc.isStarter || oc.category !== 'theorem') {
          errors.push(`${name}/${fn}: recipe '${rid}' output '${outId}' is not a discoverable theorem`);
        }
        if (stageOf.get(outId) !== sIdx) {
          errors.push(`${name}/${fn}: recipe '${rid}' output '${outId}' belongs to stage ${stageOf.get(outId)}, not ${sIdx}`);
        }
      }
      if (stageOf.has(a) && stageOf.has(b) && stageOf.has(outId)) {
        const outStage = stageOf.get(outId)!;
        if (stageOf.get(a)! > outStage || stageOf.get(b)! > outStage) {
          errors.push(
            `${name}/${fn}: recipe '${rid}' violates chapter order: ${a}(st.${stageOf.get(a)}) + ${b}(st.${stageOf.get(b)}) -> ${outId}(st.${outStage})`
          );
        }
      }
      const pk = pairKey(a, b).join('\u0000');
      if (recipePairs.has(pk)) {
        errors.push(`${name}/${fn}: recipe '${rid}' duplicates input pair (${a}, ${b}) (also in '${recipePairs.get(pk)}')`);
      }
      if (outputsWithRecipe.has(outId)) {
        errors.push(`${name}/${fn}: recipe '${rid}' duplicates outputCardId '${outId}' (recipeByOutput must be 1:1)`);
      }
      recipePairs.set(pk, rid);
      outputsWithRecipe.add(outId);

      const rexp = r.reactionExplanation as unknown;
      if (!isLocaleRecord(rexp) || !isNonEmptyString(rexp.de)) {
        errors.push(`${name}/${fn}: recipe '${rid}' missing 'de' reactionExplanation`);
      } else {
        for (const [loc, val] of Object.entries(rexp)) {
          if (!allLocaleSet.has(loc)) {
            errors.push(`${name}/${fn}: recipe '${rid}' unexpected locale '${loc}'`);
          } else if (!isNonEmptyString(val)) {
            errors.push(`${name}/${fn}: recipe '${rid}'.reactionExplanation.${loc} empty`);
          } else {
            for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
              errors.push(`${name}/${fn}: recipe '${rid}'.reactionExplanation.${loc}: ${iss}`);
            }
          }
        }
      }
      if (r.socraticHint !== undefined) {
        const sh = r.socraticHint as unknown;
        if (!isLocaleRecord(sh) || !isNonEmptyString(sh.de)) {
          errors.push(`${name}/${fn}: recipe '${rid}'.socraticHint missing 'de'`);
        }
      }
      if (r.justificationCheck !== undefined) {
        const jc = r.justificationCheck;
        if (!isLocaleRecord(jc.prompt) || !isNonEmptyString(jc.prompt.de)) {
          errors.push(`${name}/${fn}: recipe '${rid}'.justificationCheck.prompt missing 'de'`);
        }
        const jopts = jc.options ?? [];
        const jCorrect = jopts.filter((o) => o.isCorrect).length;
        const jIds = new Set<string>();
        if (jopts.length < 3 || jopts.length > 4 || jCorrect !== 1) {
          errors.push(
            `${name}/${fn}: recipe '${rid}'.justificationCheck.options must have 3-4 options with exactly 1 correct (found ${jopts.length}/${jCorrect})`
          );
        }
        for (const o of jopts) {
          if (!o.id || jIds.has(o.id)) {
            errors.push(`${name}/${fn}: recipe '${rid}'.justificationCheck duplicate/missing option id '${o.id}'`);
          }
          jIds.add(o.id);
          if (!isLocaleRecord(o.text) || !isNonEmptyString(o.text.de)) {
            errors.push(`${name}/${fn}: recipe '${rid}'.justificationCheck.options[${o.id}].text missing 'de'`);
          }
          if (!isLocaleRecord(o.feedback) || !isNonEmptyString(o.feedback.de)) {
            errors.push(`${name}/${fn}: recipe '${rid}'.justificationCheck.options[${o.id}].feedback missing 'de'`);
          }
          if (o.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(o.misconceptionTag)) {
            errors.push(`${name}/${fn}: recipe '${rid}'.justificationCheck.options[${o.id}] invalid misconceptionTag '${String(o.misconceptionTag)}'`);
          }
        }
      }
    }
  });

  // Reachability BFS
  const reachable = new Set(course.cards.filter((c) => c.isStarter).map((c) => c.id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of course.recipes) {
      if (r.inputs.length !== 2) continue;
      const [a, b] = r.inputs;
      if (reachable.has(a) && reachable.has(b) && !reachable.has(r.outputCardId)) {
        reachable.add(r.outputCardId);
        changed = true;
      }
    }
  }

  const allTheorems = new Set(
    course.cards.filter((c) => !c.isStarter && c.category === 'theorem').map((c) => c.id)
  );
  const missingRecipe = [...allTheorems].filter((id) => !outputsWithRecipe.has(id)).sort();
  if (missingRecipe.length > 0) {
    errors.push(`${name}: theorems with no recipe: ${JSON.stringify(missingRecipe.slice(0, 10))}`);
  }
  const unreachable = [...allTheorems].filter((id) => !reachable.has(id)).sort();
  if (unreachable.length > 0) {
    errors.push(`${name}: unreachable theorems (cycle or missing prereq): ${JSON.stringify(unreachable.slice(0, 10))}`);
  }

  // 3. Near-miss counterexamples
  const nmPairs = new Set<string>();
  for (const [fn, st] of files.stages) {
    (st.nearMisses ?? []).forEach((nm, idx) => {
      const inps = nm.inputs ?? [];
      if (inps.length !== 2) {
        errors.push(`${name}/${fn}: nearMiss[${idx}] must have 2 inputs`);
        return;
      }
      const [a, b] = inps;
      for (const x of [a, b]) {
        if (!cardById.has(x)) errors.push(`${name}/${fn}: nearMiss[${idx}] unknown card '${x}'`);
      }
      const pk = pairKey(a, b).join('\u0000');
      if (recipePairs.has(pk)) {
        errors.push(`${name}/${fn}: nearMiss (${a}, ${b}) collides with recipe '${recipePairs.get(pk)}'`);
      }
      if (nmPairs.has(pk)) {
        errors.push(`${name}/${fn}: duplicate nearMiss pair (${a}, ${b})`);
      }
      nmPairs.add(pk);
      if (isNonEmptyString(nm.counterexampleLatex)) {
        for (const iss of checkLatexBraces(nm.counterexampleLatex)) {
          errors.push(`${name}/${fn}: nearMiss[${idx}].counterexampleLatex: ${iss}`);
        }
      }
      const exp = nm.explanation as unknown;
      if (!isLocaleRecord(exp) || !isNonEmptyString(exp.de)) {
        errors.push(`${name}/${fn}: nearMiss[${idx}] missing 'de' explanation`);
      } else {
        for (const [loc, val] of Object.entries(exp)) {
          if (typeof val === 'string') {
            for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
              errors.push(`${name}/${fn}: nearMiss[${idx}].explanation.${loc}: ${iss}`);
            }
          }
        }
      }
    });
  }

  // 4. Proof Bosses
  const bossIds = new Set<string>();
  for (const b of course.bosses) {
    const bid = b.id || '';
    if (bossIds.has(bid)) errors.push(`${name}/bosses.json: duplicate boss id '${bid}'`);
    bossIds.add(bid);
    for (const req of b.requiredTheoremIds ?? []) {
      if (!allTheorems.has(req)) errors.push(`${name}/bosses.json: boss '${bid}' requires unknown theorem '${req}'`);
    }
    const hypCards = new Set((b.phase1Hypotheses ?? []).map((h) => h.cardId));
    const p2 = b.phase2Target;
    const auxId = p2?.auxiliaryCardId || '';
    const auxCard = cardById.get(auxId);
    if (!auxCard || auxCard.category !== 'auxiliary') {
      errors.push(`${name}/bosses.json: boss '${bid}' unknown auxiliaryCardId '${auxId}'`);
    }
    if ((p2?.inputs ?? []).length !== 2) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase2Target.inputs must have 2 items`);
    }
    for (const x of p2?.inputs ?? []) {
      if (!hypCards.has(x) && !cardById.has(x)) {
        errors.push(`${name}/bosses.json: boss '${bid}' phase2 input '${x}' not in hypotheses or deck`);
      }
    }
    const p3 = b.phase3Strike;
    if ((p3?.inputs ?? []).length !== 2) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase3Strike.inputs must have 2 items`);
    }
    if (!(p3?.inputs ?? []).includes(auxId)) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase3 inputs must include '${auxId}'`);
    }
    for (const x of p3?.inputs ?? []) {
      if (x !== auxId && !cardById.has(x)) {
        errors.push(`${name}/bosses.json: boss '${bid}' phase3 input '${x}' unknown`);
      }
    }
    for (const [bfld, bmap] of [
      ['title', b.title],
      ['problemStatement', b.problemStatement],
      ['phase2Target.explanation', p2?.explanation],
      ['phase3Strike.victoryProofSkeleton', p3?.victoryProofSkeleton]
    ] as const) {
      if (!isLocaleRecord(bmap) || !isNonEmptyString(bmap.de)) {
        errors.push(`${name}/bosses.json: boss '${bid}'.${bfld} missing 'de'`);
      } else {
        for (const [loc, val] of Object.entries(bmap)) {
          if (typeof val === 'string') {
            for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
              errors.push(`${name}/bosses.json: boss '${bid}'.${bfld}.${loc}: ${iss}`);
            }
          }
        }
      }
    }
    (b.phase1Hypotheses ?? []).forEach((hyp, hIdx) => {
      const htext = hyp.text as unknown;
      if (!isLocaleRecord(htext) || !isNonEmptyString(htext.de)) {
        errors.push(`${name}/bosses.json: boss '${bid}'.phase1Hypotheses[${hIdx}].text missing 'de'`);
      } else {
        for (const [loc, val] of Object.entries(htext)) {
          if (typeof val === 'string') {
            for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
              errors.push(`${name}/bosses.json: boss '${bid}'.phase1Hypotheses[${hIdx}].text.${loc}: ${iss}`);
            }
          }
        }
      }
    });
    if (b.phase1Distractors !== undefined) {
      const dIds = new Set<string>();
      for (const dist of b.phase1Distractors) {
        if (!dist.id || dIds.has(dist.id)) {
          errors.push(`${name}/bosses.json: boss '${bid}'.phase1Distractors missing/duplicate id '${dist.id}'`);
        }
        dIds.add(dist.id);
        if (!isLocaleRecord(dist.text) || !isNonEmptyString(dist.text.de)) {
          errors.push(`${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}].text missing 'de'`);
        }
        if (!isLocaleRecord(dist.rejectReason) || !isNonEmptyString(dist.rejectReason.de)) {
          errors.push(`${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}].rejectReason missing 'de'`);
        }
        if (dist.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(dist.misconceptionTag)) {
          errors.push(`${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}] invalid misconceptionTag '${String(dist.misconceptionTag)}'`);
        }
      }
    }
    for (const [hfld, hlist] of [
      ['phase2Hints', b.phase2Hints],
      ['phase3Hints', b.phase3Hints]
    ] as const) {
      if (hlist !== undefined) {
        if (!Array.isArray(hlist) || hlist.length === 0) {
          errors.push(`${name}/bosses.json: boss '${bid}'.${hfld} must be a non-empty array`);
        } else {
          hlist.forEach((h, hIdx) => {
            if (!isLocaleRecord(h) || !isNonEmptyString(h.de)) {
              errors.push(`${name}/bosses.json: boss '${bid}'.${hfld}[${hIdx}] missing 'de'`);
            }
          });
        }
      }
    }
    if (b.phase4Audit !== undefined) {
      const aIds = new Set<string>();
      for (const item of b.phase4Audit) {
        if (!item.id || aIds.has(item.id)) {
          errors.push(`${name}/bosses.json: boss '${bid}'.phase4Audit missing/duplicate id '${item.id}'`);
        }
        aIds.add(item.id);
        if (!isLocaleRecord(item.prompt) || !isNonEmptyString(item.prompt.de)) {
          errors.push(`${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].prompt missing 'de'`);
        }
        const aopts = item.options ?? [];
        const aCorrect = aopts.filter((o) => o.isCorrect).length;
        if (aopts.length < 2 || aCorrect !== 1) {
          errors.push(`${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}] must have >=2 options with exactly 1 correct`);
        }
        const aoIds = new Set<string>();
        for (const o of aopts) {
          if (!o.id || aoIds.has(o.id)) {
            errors.push(`${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}] duplicate/missing option id '${o.id}'`);
          }
          aoIds.add(o.id);
          if (!isLocaleRecord(o.text) || !isNonEmptyString(o.text.de)) {
            errors.push(`${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}].text missing 'de'`);
          }
          if (!isLocaleRecord(o.feedback) || !isNonEmptyString(o.feedback.de)) {
            errors.push(`${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}].feedback missing 'de'`);
          }
          if (o.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(o.misconceptionTag)) {
            errors.push(`${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}] invalid misconceptionTag`);
          }
        }
      }
    }
    if (b.verification) {
      validateLeanReceipt(b.verification, `${name}/bosses.json: boss '${bid}'`, errors);
    }
  }

  // 4b. Practice Exercises
  const stageIdByFile = new Map(files.stages.map(([sfn, st]) => [sfn, st.id]));
  const exIds = new Set<string>();
  const blankRefRe = /\{\{([a-zA-Z0-9_-]+)\}\}/g;
  for (const [fn, exFile] of files.exercises) {
    const expectedStageId = stageIdByFile.get(fn);
    for (const ex of exFile.exercises ?? []) {
      const eid = ex.id || '';
      if (!eid) {
        errors.push(`${name}/exercises/${fn}: exercise missing id`);
        continue;
      }
      if (exIds.has(eid)) errors.push(`${name}/exercises/${fn}: duplicate exercise id '${eid}'`);
      exIds.add(eid);
      if (!stageIds.has(ex.stageId)) {
        errors.push(`${name}/exercises/${fn}: '${eid}' unknown stageId '${ex.stageId}'`);
      } else if (expectedStageId && ex.stageId !== expectedStageId) {
        errors.push(`${name}/exercises/${fn}: '${eid}' stageId '${ex.stageId}' does not match stage file '${expectedStageId}'`);
      }
      if (ex.difficulty !== 'warmup' && ex.difficulty !== 'standard' && ex.difficulty !== 'exam') {
        errors.push(`${name}/exercises/${fn}: '${eid}' invalid difficulty '${String(ex.difficulty)}'`);
      }
      if (
        ex.kind !== 'true_false' &&
        ex.kind !== 'multiple_choice' &&
        ex.kind !== 'self_check' &&
        ex.kind !== 'guided_proof'
      ) {
        errors.push(`${name}/exercises/${fn}: '${eid}' invalid kind '${String(ex.kind)}'`);
      }
      if (ex.kind === 'true_false' && typeof ex.correctBool !== 'boolean') {
        errors.push(`${name}/exercises/${fn}: '${eid}' true_false missing boolean correctBool`);
      }
      if (ex.kind === 'multiple_choice') {
        const opts = ex.options ?? [];
        const optIds = new Set(opts.map((o) => o.id));
        if (opts.length < 2 || !ex.correctOptionId || !optIds.has(ex.correctOptionId)) {
          errors.push(`${name}/exercises/${fn}: '${eid}' invalid multiple_choice options/correctOptionId`);
        }
      }
      if (ex.kind === 'guided_proof') {
        const gsteps = ex.guidedSteps ?? [];
        if (!Array.isArray(gsteps) || gsteps.length === 0) {
          errors.push(`${name}/exercises/${fn}: '${eid}' guided_proof must define non-empty guidedSteps`);
        } else {
          const stepIds = new Set<string>();
          gsteps.forEach((stp, sIdx) => {
            const sid = stp?.id || '';
            if (!sid || stepIds.has(sid)) {
              errors.push(`${name}/exercises/${fn}: '${eid}' guidedSteps[${sIdx}] missing or duplicate id`);
            }
            stepIds.add(sid);
            if (!['select_block', 'unfold_def', 'adapt_step', 'conclude'].includes(stp.role)) {
              errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' invalid role '${String(stp.role)}'`);
            }
            if (!['select_blocks', 'fill_template', 'freeform_step', 'choice'].includes(stp.mechanic)) {
              errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' invalid mechanic '${String((stp as { mechanic?: string }).mechanic)}'`);
            }
            for (const sfld of ['prompt', 'canonicalProofLine'] as const) {
              const sm = stp[sfld] as unknown;
              if (!isLocaleRecord(sm) || !isNonEmptyString(sm.de)) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' missing 'de' ${sfld}`);
              }
            }
            if (stp.mechanic === 'select_blocks') {
              const pool = stp.poolCardIds ?? [];
              const req = stp.requiredCardIds ?? [];
              const poolSet = new Set(pool);
              if (pool.length === 0 || req.length === 0 || !req.every((id) => poolSet.has(id))) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' invalid poolCardIds/requiredCardIds`);
              }
              for (const cid of pool) {
                if (!cardById.has(cid)) {
                  errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' unknown card '${cid}'`);
                }
              }
            } else if (stp.mechanic === 'fill_template') {
              const blanks = stp.blanks ?? [];
              if ((stp.inputMode !== 'tokens' && stp.inputMode !== 'freeform') || blanks.length === 0) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' invalid fill_template inputMode/blanks`);
              }
              const blankIds = new Set(blanks.map((blk) => blk.id || ''));
              const tplMap = stp.template as unknown;
              if (!isLocaleRecord(tplMap) || !isNonEmptyString(tplMap.de)) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' fill_template missing 'de' template`);
              } else {
                for (const [tloc, tval] of Object.entries(tplMap)) {
                  if (typeof tval === 'string') {
                    const refs = new Set([...tval.matchAll(blankRefRe)].map((m) => m[1]));
                    const unknownRefs = [...refs].filter((r) => !blankIds.has(r)).sort();
                    const missingRefs = [...blankIds].filter((b) => !refs.has(b)).sort();
                    if (unknownRefs.length > 0) {
                      errors.push(
                        `${name}/exercises/${fn}: '${eid}' step '${sid}'.template.${tloc} references unknown blank(s) ${JSON.stringify(unknownRefs)}`
                      );
                    }
                    if (missingRefs.length > 0) {
                      errors.push(
                        `${name}/exercises/${fn}: '${eid}' step '${sid}'.template.${tloc} omits blank(s) ${JSON.stringify(missingRefs)}`
                      );
                    }
                  }
                }
              }
              const tokIds = new Set((stp.tokens ?? []).map((tk) => tk.id));
              for (const blk of blanks) {
                if (stp.inputMode === 'tokens') {
                  const acc = blk.acceptedTokenIds ?? [];
                  if (acc.length === 0 || !acc.every((id) => tokIds.has(id))) {
                    errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' invalid acceptedTokenIds`);
                  }
                } else if (!blk.acceptedExpressions || blk.acceptedExpressions.length === 0) {
                  errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' missing acceptedExpressions`);
                }
              }
            } else if (stp.mechanic === 'freeform_step') {
              if (!Array.isArray(stp.checklist) || stp.checklist.length === 0) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' freeform_step missing checklist`);
              }
            } else if (stp.mechanic === 'choice') {
              const copts = stp.options ?? [];
              const cids = new Set(copts.map((o) => o.id));
              if (copts.length < 2 || !cids.has(stp.correctOptionId)) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}' invalid choice options/correctOptionId`);
              }
            }
          });
        }
      }
      for (const cid of ex.relatedCardIds ?? []) {
        if (!cardById.has(cid)) {
          errors.push(`${name}/exercises/${fn}: '${eid}' unknown relatedCardId '${cid}'`);
        }
      }
      if (ex.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(ex.misconceptionTag)) {
        errors.push(`${name}/exercises/${fn}: '${eid}' invalid misconceptionTag '${String(ex.misconceptionTag)}'`);
      }
      if (ex.visualLabId !== undefined && !VALID_VISUAL_LAB_IDS.has(ex.visualLabId)) {
        errors.push(`${name}/exercises/${fn}: '${eid}' invalid visualLabId '${String(ex.visualLabId)}'`);
      }
      if (ex.rubric !== undefined) {
        const rb = ex.rubric;
        const crit = rb.criteria ?? [];
        if (!Number.isFinite(rb.maxPoints) || rb.maxPoints <= 0 || crit.length === 0) {
          errors.push(`${name}/exercises/${fn}: '${eid}'.rubric must have maxPoints > 0 and non-empty criteria`);
        } else {
          let sumPts = 0;
          const cIds = new Set<string>();
          for (const cr of crit) {
            if (!cr.id || cIds.has(cr.id)) {
              errors.push(`${name}/exercises/${fn}: '${eid}'.rubric duplicate/missing criterion id '${cr.id}'`);
            }
            cIds.add(cr.id);
            if (!Number.isFinite(cr.points) || cr.points <= 0) {
              errors.push(`${name}/exercises/${fn}: '${eid}'.rubric criterion '${cr.id}' points must be > 0`);
            } else {
              sumPts += cr.points;
            }
            if (!isLocaleRecord(cr.label) || !isNonEmptyString(cr.label.de)) {
              errors.push(`${name}/exercises/${fn}: '${eid}'.rubric criterion '${cr.id}' missing 'de' label`);
            }
            if (cr.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(cr.misconceptionTag)) {
              errors.push(`${name}/exercises/${fn}: '${eid}'.rubric criterion '${cr.id}' invalid misconceptionTag`);
            }
          }
          if (Math.abs(sumPts - rb.maxPoints) > 1e-6) {
            errors.push(`${name}/exercises/${fn}: '${eid}'.rubric criteria sum (${sumPts}) != maxPoints (${rb.maxPoints})`);
          }
          const mIds = new Set<string>();
          for (const mk of rb.commonMistakes ?? []) {
            if (!mk.id || mIds.has(mk.id)) {
              errors.push(`${name}/exercises/${fn}: '${eid}'.rubric duplicate/missing mistake id '${mk.id}'`);
            }
            mIds.add(mk.id);
            if (!isLocaleRecord(mk.label) || !isNonEmptyString(mk.label.de)) {
              errors.push(`${name}/exercises/${fn}: '${eid}'.rubric mistake '${mk.id}' missing 'de' label`);
            }
            if (!VALID_MISCONCEPTION_TAGS.has(mk.misconceptionTag)) {
              errors.push(`${name}/exercises/${fn}: '${eid}'.rubric mistake '${mk.id}' invalid misconceptionTag`);
            }
          }
        }
      }
      for (const fld of ['title', 'prompt', 'solution'] as const) {
        const m = ex[fld] as unknown;
        if (!isLocaleRecord(m) || !isNonEmptyString(m.de)) {
          errors.push(`${name}/exercises/${fn}: '${eid}'.${fld} missing 'de'`);
        } else {
          for (const [loc, val] of Object.entries(m)) {
            if (typeof val === 'string') {
              for (const iss of [...checkMathDelimiters(val), ...checkInlineMathBraces(val)]) {
                errors.push(`${name}/exercises/${fn}: '${eid}'.${fld}.${loc}: ${iss}`);
              }
            }
          }
        }
      }
      const ver = ex.verification;
      if (ver) {
        validateLeanReceipt(ver, `${name}/exercises/${fn}: '${eid}'`, errors);
      }
    }
  }

  // 4c. Counterexample drills validation (requires DE, validates any present locales)
  const ceSeen = new Set<string>();
  for (const drill of course.counterexampleDrills ?? []) {
    const did = drill.id || '<missing>';
    if (ceSeen.has(did)) errors.push(`${name}/counterexamples.json: duplicate drill id '${did}'`);
    ceSeen.add(did);
    if (drill.courseId !== meta.courseId) {
      errors.push(`${name}/counterexamples.json: '${did}' has wrong courseId '${drill.courseId}'`);
    }
    if (!cardById.has(drill.cardId)) {
      errors.push(`${name}/counterexamples.json: '${did}' references unknown cardId '${drill.cardId}'`);
    }
    const checkDrillMap = (fmap: unknown, label: string): void => {
      if (!isLocaleRecord(fmap) || !isNonEmptyString(fmap.de)) {
        errors.push(`${label} missing required 'de'`);
        return;
      }
      for (const [loc, txt] of Object.entries(fmap)) {
        if (!allLocaleSet.has(loc)) {
          errors.push(`${label} unexpected locale '${loc}'`);
        } else if (!isNonEmptyString(txt)) {
          errors.push(`${label}.${loc} empty`);
        } else {
          for (const iss of [...checkMathDelimiters(txt), ...checkInlineMathBraces(txt)]) {
            errors.push(`${label}.${loc}: ${iss}`);
          }
        }
      }
    };
    checkDrillMap(drill.theoremTitle, `${name}/counterexamples.json: '${did}'.theoremTitle`);
    checkDrillMap(drill.theoremStatement, `${name}/counterexamples.json: '${did}'.theoremStatement`);

    const hyps = drill.hypotheses ?? [];
    if (hyps.length === 0) errors.push(`${name}/counterexamples.json: '${did}' has no hypotheses`);
    for (const hyp of hyps) {
      const hid = hyp.id || '<missing>';
      if (hyp.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(hyp.misconceptionTag)) {
        errors.push(`${name}/counterexamples.json: '${did}'.${hid} invalid misconceptionTag '${String(hyp.misconceptionTag)}'`);
      }
      const opts = hyp.options ?? [];
      const correctCount = opts.filter((o) => o.isCorrect).length;
      if (opts.length < 2 || correctCount !== 1) {
        errors.push(`${name}/counterexamples.json: '${did}'.${hid} must have >=2 options with exactly 1 correct (found ${correctCount})`);
      }
      checkDrillMap(hyp.hypothesisLabel, `${name}/counterexamples.json: '${did}'.${hid}.hypothesisLabel`);
      checkDrillMap(hyp.prompt, `${name}/counterexamples.json: '${did}'.${hid}.prompt`);
      for (const opt of opts) {
        const oid = opt.id || '<missing>';
        checkDrillMap(opt.text, `${name}/counterexamples.json: '${did}'.${hid}.${oid}.text`);
        checkDrillMap(opt.explanation, `${name}/counterexamples.json: '${did}'.${hid}.${oid}.explanation`);
      }
    }
  }

  // 5. Raw LaTeX hygiene, Swiss German (no Eszett) & course-specific professor notation
  walkStrings(course, '', (p, val) => {
    if (/(?:^|\.)(?:formulaLatex|formalNegationLatex|counterexampleLatex)$/.test(p)) {
      if (/(?<!\\)\$/.test(val)) {
        errors.push(`${name}: stray unescaped '$' inside raw LaTeX field at ${p}`);
      }
    }
    if (val.includes('ß') || val.includes('ẞ')) {
      errors.push(`${name}: Eszett 'ß'/'ẞ' found at ${p}`);
    }
    if (meta.courseId === 'trivial_analysis1_v1') {
      if (/\\ln\b/.test(val)) {
        errors.push(`${name}: Schlein notation uses \\log, not \\ln (at ${p})`);
      }
      if (/\\(?:operatorname|mathrm)\{Bild\}/.test(val)) {
        errors.push(`${name}: Schlein notation uses \\operatorname{Ran}, not Bild (at ${p})`);
      }
      if (/\[[^[\]$;,\s]+,\s*[^[\]$;,\s]+\]/.test(val) && !/\\mathbb|\\mathrm|\\text/.test(val)) {
        // Check specifically for Schlein closed comma intervals inside math expressions
        for (const m of val.matchAll(/\$(?:\\.|[^$\\])+\$/g)) {
          const math = m[0];
          if (/\[(?:[a-zA-Z0-9_+-]+),\s*(?:[a-zA-Z0-9_+-]+)\]/.test(math) && !/\\begin|\\(?:gcd|lcm|binom|frac)/.test(math) && !/,[a-zA-Z]/.test(math) && !/a,\s*b|0,\s*1|0,\s*r/.test(math)) {
            continue;
          }
          if (/\[(?:0|a|c|x_0),\s*(?:1|b|r|x|d)\]/.test(math)) {
            errors.push(`${name}: Schlein notation uses semicolon intervals [a; b], not comma intervals (at ${p})`);
          }
        }
      }
    } else if (meta.courseId === 'trivial_linalg1_v1') {
      const checks: Array<[string, RegExp]> = [
        ['\\mathbb{K}', /\\mathbb\{K\}/],
        ['\\dim_K', /\\dim_K/],
        ['Bild', /\\(?:operatorname|mathrm)\{Bild\}/],
        ['Rang', /\\(?:operatorname|mathrm)\{Rang\}/],
        ['A^T/A^\\top', /\^T\b|\^\\top/],
        ['I_n', /(?<![A-Za-z])I_n\b/]
      ];
      for (const [label, pat] of checks) {
        if (pat.test(val)) {
          errors.push(`${name}: Kresch notation bans ${label} (at ${p})`);
        }
      }
    }
  });

  // Missing locales report
  const missingByFile: Record<string, Record<TranslationLocale, string[]>> = {};
  const payloads: Array<[string, unknown]> = [
    ['course.json', files.meta],
    ['bosses.json', files.bosses],
    ['counterexamples.json', files.counterexamples],
    ...files.stages.map(([fn, st]): [string, unknown] => [`stages/${fn}`, st]),
    ...files.exercises.map(([fn, ex]): [string, unknown] => [`exercises/${fn}`, ex])
  ];
  for (const [relLabel, payload] of payloads) {
    const m = collectMissingLocales(payload, TRANSLATION_LOCALES, relLabel);
    if (m.en.length > 0 || m.fr.length > 0 || m.it.length > 0) {
      missingByFile[relLabel] = m;
    }
  }
  const missingTotals: Record<TranslationLocale, number> = { en: 0, fr: 0, it: 0 };
  for (const m of Object.values(missingByFile)) {
    for (const loc of TRANSLATION_LOCALES) {
      missingTotals[loc] += m[loc].length;
    }
  }

  const stats: CourseStats = {
    name,
    stages: files.stages.length,
    cards: course.cards.length,
    starters: course.cards.filter((c) => c.isStarter).length,
    theorems: allTheorems.size,
    recipes: course.recipes.length,
    nearMisses: course.nearMisses.length,
    bosses: course.bosses.length,
    exercises: course.exercises.length,
    enCards: course.cards.filter((c) => 'en' in c.text).length,
    frCards: course.cards.filter((c) => 'fr' in c.text).length,
    itCards: course.cards.filter((c) => 'it' in c.text).length,
    perStage: files.stages.map(([fn, st]) => ({
      file: fn,
      key: st.key,
      starters: st.cards.filter((c) => c.isStarter).length,
      theorems: st.cards.filter((c) => !c.isStarter).length,
      recipes: (st.recipes ?? []).length,
      nearMisses: (st.nearMisses ?? []).length,
      en: st.cards.filter((c) => 'en' in c.text).length
    })),
    missingByFile,
    missingTotals
  };

  return { errors, stats };
}

function parseArgs(argv: string[]) {
  const courses: string[] = [];
  let showStats = false;
  let showMissingLocales = false;
  let strictLocales = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--course' && i + 1 < argv.length) {
      courses.push(argv[++i]);
    } else if (a === '--stats') {
      showStats = true;
    } else if (a === '--missing-locales') {
      showMissingLocales = true;
    } else if (a === '--strict-locales') {
      strictLocales = true;
    } else if (a === '-h' || a === '--help') {
      console.log('Usage: node tools/validate.ts [--course <name>] [--stats] [--missing-locales] [--strict-locales]');
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  return { courses, showStats, showMissingLocales, strictLocales };
}

function main(): number {
  const { courses, showStats, showMissingLocales, strictLocales } = parseArgs(process.argv.slice(2));
  const allErrors = validateUiI18n();
  const targets = courses.length > 0 ? courses : courseNames();

  for (const name of targets) {
    const { errors, stats } = validateCourse(name);
    allErrors.push(...errors);
    if (strictLocales) {
      for (const m of Object.values(stats.missingByFile)) {
        for (const loc of TRANSLATION_LOCALES) {
          for (const p of m[loc]) {
            allErrors.push(`${name}: missing '${loc}' translation at ${p}`);
          }
        }
      }
    }
    if (showStats) {
      const mt = stats.missingTotals;
      console.log(
        `[${name}] ${stats.stages} stages | ${stats.cards} cards ` +
          `(${stats.starters} starters, ${stats.theorems} theorems, ` +
          `en=${stats.enCards}/${stats.cards}, fr=${stats.frCards}/${stats.cards}, it=${stats.itCards}/${stats.cards}) | ` +
          `${stats.recipes} recipes | ${stats.nearMisses} near-misses | ${stats.bosses} bosses | ${stats.exercises} exercises | ` +
          `missing fields: en=${mt.en}, fr=${mt.fr}, it=${mt.it}`
      );
      for (const s of stats.perStage) {
        console.log(
          `  ${s.file.padEnd(14)} (${s.key.padEnd(5)}): ` +
            `${String(s.starters).padStart(2)} starters, ${String(s.theorems).padStart(2)} thms, ` +
            `${String(s.recipes).padStart(2)} recipes, ${s.nearMisses} nm, en=${s.en}/${s.starters + s.theorems}`
        );
      }
    }
    if (showMissingLocales) {
      const mt = stats.missingTotals;
      if (mt.en + mt.fr + mt.it === 0) {
        console.log(`[${name}] 100% translation coverage across en, fr, it (0 missing fields)`);
      } else {
        console.log(`[${name}] Missing translation fields (en=${mt.en}, fr=${mt.fr}, it=${mt.it}):`);
        for (const [relLabel, m] of Object.entries(stats.missingByFile)) {
          for (const loc of TRANSLATION_LOCALES) {
            const paths = m[loc];
            if (paths.length > 0) {
              const preview = paths.slice(0, 6).join(', ');
              const suffix = paths.length > 6 ? ` (+${paths.length - 6} more)` : '';
              console.log(`  ${relLabel} [${loc}] (${paths.length}): ${preview}${suffix}`);
            }
          }
        }
      }
    }
  }

  if (allErrors.length > 0) {
    console.error(`[FAIL] ${allErrors.length} validation error(s):`);
    for (const e of allErrors.slice(0, 40)) {
      console.error(`  - ${e}`);
    }
    if (allErrors.length > 40) {
      console.error(`  ... and ${allErrors.length - 40} more`);
    }
    return 1;
  }
  console.log(`[OK] Validated UI i18n + ${targets.length} course(s) (${targets.join(', ')}) with 0 errors`);
  return 0;
}

process.exit(main());
