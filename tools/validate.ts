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
  CONTENT_DIR,
  ROOT,
  TRANSLATION_LOCALES,
  assembleCourse,
  collectMissingLocales,
  courseNames,
  findInlineNonDeLocales,
  loadCourseFiles
} from './content-fs.ts';
import { pairKey, type TranslationLocale } from '../src/data/courseAssembly.ts';
import type { MathCard } from '../src/types.ts';
import {
  CONTROL_CHAR_RE,
  VALID_MISCONCEPTION_TAGS,
  VALID_VISUAL_LAB_IDS,
  checkInlineKatex,
  checkInlineMathBraces,
  checkKatexCompilation,
  checkLatexBraces,
  checkMathDelimiters,
  isLocaleRecord,
  isNonEmptyString,
  validateLocalizedText,
  validateUiI18n,
  walkStrings
} from './validate/checks.ts';
import { validateBosses } from './validate/bosses.ts';
import { validateCounterexamples, validateExercises } from './validate/exercises.ts';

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
  courseId: string;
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

  // 0b. Validate course meta localized fields
  for (const [fld, val] of [
    ['title', meta.title],
    ['subtitle', meta.subtitle],
    ['shortLabel', meta.shortLabel]
  ] as const) {
    validateLocalizedText(val, `${name}/course.json.${fld}`, allLocaleSet, errors);
  }
  (meta.chapters ?? []).forEach((ch, idx) => {
    validateLocalizedText(ch.label, `${name}/course.json.chapters[${ch.key || idx}].label`, allLocaleSet, errors);
  });

  // 1. Card & stage integrity
  const cardById = new Map<string, MathCard>();
  const stageOf = new Map<string, number>();
  const stageIds = new Set<string>();

  files.stages.forEach(([fn, st], sIdx) => {
    const sid = st.id || '';
    if (!sid) {
      errors.push(`${name}/${fn}: stage missing id`);
    } else if (stageIds.has(sid)) {
      errors.push(`${name}/${fn}: duplicate stage id '${sid}'`);
    }
    stageIds.add(sid);
    validateLocalizedText(st.shortTitle, `${name}/${fn}.shortTitle`, allLocaleSet, errors);
    validateLocalizedText(st.label, `${name}/${fn}.label`, allLocaleSet, errors);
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
      if (!rid) {
        errors.push(`${name}/${fn}: recipe missing id`);
        continue;
      }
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

      validateLocalizedText(r.reactionExplanation, `${name}/${fn}: recipe '${rid}'.reactionExplanation`, allLocaleSet, errors);
      if (r.socraticHint !== undefined) {
        validateLocalizedText(r.socraticHint, `${name}/${fn}: recipe '${rid}'.socraticHint`, allLocaleSet, errors);
      }
      if (r.justificationCheck !== undefined) {
        const jc = r.justificationCheck;
        validateLocalizedText(jc.prompt, `${name}/${fn}: recipe '${rid}'.justificationCheck.prompt`, allLocaleSet, errors);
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
          validateLocalizedText(o.text, `${name}/${fn}: recipe '${rid}'.justificationCheck.options[${o.id}].text`, allLocaleSet, errors);
          validateLocalizedText(o.feedback, `${name}/${fn}: recipe '${rid}'.justificationCheck.options[${o.id}].feedback`, allLocaleSet, errors);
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
      if (a === b) errors.push(`${name}/${fn}: nearMiss[${idx}] self-combines '${a}'`);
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
      validateLocalizedText(nm.explanation, `${name}/${fn}: nearMiss[${idx}].explanation`, allLocaleSet, errors);
    });
  }

  // 4. Proof Bosses, Practice Exercises & Counterexample Drills
  validateBosses(name, course, cardById, allTheorems, allLocaleSet, errors);
  validateExercises(name, files.stages, files.exercises, stageIds, cardById, allLocaleSet, errors);
  validateCounterexamples(name, course, meta.courseId, cardById, allLocaleSet, errors);

  // 5. Control chars, KaTeX compilation, raw LaTeX hygiene, Swiss German & professor notation
  walkStrings(course, '', (p, val) => {
    if (/(?:^|\.)leanSource$/.test(p)) return;
    if (CONTROL_CHAR_RE.test(val)) {
      errors.push(`${name}: ASCII control character found at ${p}`);
    }
    const isRawLatex = /(?:^|\.)(?:formulaLatex|formalNegationLatex|counterexampleLatex)$/.test(p);
    if (isRawLatex) {
      if (/(?<!\\)\$/.test(val)) {
        errors.push(`${name}: stray unescaped '$' inside raw LaTeX field at ${p}`);
      }
      for (const iss of checkKatexCompilation(val, false)) {
        errors.push(`${name}: ${iss} at ${p}`);
      }
    } else if (val.includes('$')) {
      for (const iss of checkInlineKatex(val)) {
        errors.push(`${name}: ${iss} at ${p}`);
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
      const mathSpans: string[] = isRawLatex
        ? [val]
        : Array.from(val.matchAll(/\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$/g), (m) => m[0]);
      for (const math of mathSpans) {
        if (
          /\[(?:-?\d+|a|c|x_0|x),\s*(?:-?\d+|b|r|x|z|d)\]/i.test(math) &&
          !/\\begin|\\(?:gcd|lcm|binom|frac)/.test(math)
        ) {
          errors.push(`${name}: Schlein notation uses semicolon intervals [a; b], not comma intervals (at ${p})`);
        }
        if (
          /\\in\s*\((?:\\sqrt\{[^}]+\}|-?\d+|a|c|x_0),\s*(?:\\sqrt\{[^}]+\}|-?\d+|b|r|u|d)\)/.test(
            math
          )
        ) {
          errors.push(`${name}: Schlein notation uses semicolon intervals (a; b), not comma intervals (at ${p})`);
        }
      }
    } else if (meta.courseId === 'trivial_linalg1_v1') {
      const checks: Array<[string, RegExp]> = [
        ['\\mathbb{K}', /\\mathbb\{K\}/],
        ['\\dim_K', /\\dim_\{?K\}?/],
        ['Bild', /\\(?:operatorname|mathrm)\{Bild\}/],
        ['Rang', /\\(?:operatorname|mathrm)\{Rang\}/],
        ['A^T/A^\\top', /\^\{?(?:T|\\top)\}?/],
        ['I_n', /(?<![A-Za-z])I_\{?(?:[nmk]|[1-9]\d*)\}?/]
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
    courseId: meta.courseId,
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
  const listedCourses = courseNames();
  const listedSet = new Set(listedCourses);

  // Check for orphan course directories unlisted in content/courses.json
  if (fs.existsSync(CONTENT_DIR)) {
    for (const entry of fs.readdirSync(CONTENT_DIR, { withFileTypes: true })) {
      if (entry.isDirectory() && !listedSet.has(entry.name)) {
        allErrors.push(`content/${entry.name}: orphan course directory not listed in content/courses.json`);
      }
    }
  }

  const targets = courses.length > 0 ? courses : listedCourses;
  const seenCourseIds = new Set<string>();

  for (const name of targets) {
    const { errors, stats } = validateCourse(name);
    allErrors.push(...errors);
    const metaCourseId = stats.courseId;
    if (!metaCourseId) {
      allErrors.push(`${name}/course.json: missing courseId`);
    } else if (seenCourseIds.has(metaCourseId)) {
      allErrors.push(`${name}/course.json: duplicate courseId '${metaCourseId}'`);
    } else {
      seenCourseIds.add(metaCourseId);
    }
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
