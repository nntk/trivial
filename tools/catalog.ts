/**
 * Human- and AI-readable curriculum inspector derived directly from canonical content/.
 * Runs natively on Node.js 22 with zero extra dependencies.
 *
 * Usage:
 *   node tools/catalog.ts
 *   node tools/catalog.ts --course analysis1
 *   node tools/catalog.ts --course analysis1 --stage 01-ch1.json
 *   node tools/catalog.ts --untranslated
 *   node tools/catalog.ts --course analysis1 --json-missing
 */

import {
  TRANSLATION_LOCALES,
  collectMissingLocales,
  courseNames,
  loadCourseFiles
} from './content-fs.ts';
import type { RawStageFile } from '../src/data/courseAssembly.ts';

function deText(mapping: unknown): string {
  if (typeof mapping === 'object' && mapping !== null && 'de' in mapping) {
    return String((mapping as { de?: unknown }).de ?? '').trim();
  }
  return '';
}

function matchesStage(fn: string, st: RawStageFile, query: string | null): boolean {
  if (!query) return true;
  const q = query.trim().toLowerCase();
  return [
    fn.toLowerCase(),
    fn.toLowerCase().replace(/\.json$/, ''),
    String(st.id || '').toLowerCase(),
    String(st.key || '').toLowerCase(),
    String(st.key || '').toLowerCase().replace('ch.', '').trim()
  ].includes(q);
}

function printJsonMissing(targets: string[]): number {
  const result: Record<string, Array<{ relPath: string; locale: string; missing: string[] }>> = {};
  for (const name of targets) {
    const files = loadCourseFiles(name);
    const jobs: Array<{ relPath: string; locale: string; missing: string[] }> = [];
    const payloads: Array<[string, unknown]> = [
      ['course.json', files.meta],
      ['bosses.json', files.bosses],
      ['counterexamples.json', files.counterexamples],
      ...files.stages.map(([fn, st]): [string, unknown] => [`stages/${fn}`, st]),
      ...files.exercises.map(([fn, ex]): [string, unknown] => [`exercises/${fn}`, ex])
    ];
    for (const [relPath, payload] of payloads) {
      const m = collectMissingLocales(payload, TRANSLATION_LOCALES, relPath);
      for (const loc of TRANSLATION_LOCALES) {
        if (m[loc].length > 0) {
          jobs.push({ relPath, locale: loc, missing: m[loc] });
        }
      }
    }
    result[name] = jobs;
  }
  console.log(JSON.stringify(result, null, 2));
  return 0;
}

function printUntranslated(targets: string[]): number {
  for (const name of targets) {
    const files = loadCourseFiles(name);
    let courseMissing = false;
    const payloads: Array<[string, unknown]> = [
      ['course.json', files.meta],
      ['bosses.json', files.bosses],
      ['counterexamples.json', files.counterexamples],
      ...files.stages.map(([fn, st]): [string, unknown] => [`stages/${fn}`, st]),
      ...files.exercises.map(([fn, ex]): [string, unknown] => [`exercises/${fn}`, ex])
    ];
    for (const [relLabel, payload] of payloads) {
      const m = collectMissingLocales(payload, TRANSLATION_LOCALES, relLabel);
      for (const loc of TRANSLATION_LOCALES) {
        if (m[loc].length > 0) {
          if (!courseMissing) {
            console.log(`## ${name}`);
            courseMissing = true;
          }
          console.log(`- \`${relLabel}\` [${loc}] (${m[loc].length} missing):`);
          for (const p of m[loc]) {
            console.log(`  - \`${p}\``);
          }
        }
      }
    }
    if (!courseMissing) {
      console.log(`[${name}] 100% translated across en, fr, it.`);
    }
  }
  return 0;
}

function printOverview(targets: string[]): number {
  for (const name of targets) {
    const files = loadCourseFiles(name);
    const exByFile = new Map(files.exercises.map(([fn, ex]) => [fn, ex.exercises ?? []]));
    const bosses = files.bosses.bosses ?? [];
    const aux = files.bosses.auxiliaryCards ?? [];
    const ceDrills = files.counterexamples.counterexamples ?? [];

    const totalCards = files.stages.reduce((acc, [, st]) => acc + (st.cards?.length ?? 0), 0) + aux.length;
    const totalOp = files.stages.reduce(
      (acc, [, st]) => acc + (st.cards ?? []).filter((c) => Boolean((c as { operational?: unknown }).operational)).length,
      0
    );
    const totalRecipes = files.stages.reduce((acc, [, st]) => acc + (st.recipes?.length ?? 0), 0);
    const allExs = [...exByFile.values()].flat();
    const totalExs = allExs.length;
    const leanExs = allExs.filter((e) => Boolean(e.verification)).length;
    const leanBosses = bosses.filter((b) => Boolean((b as { verification?: unknown }).verification)).length;
    const byKind = new Map<string, number>();
    for (const e of allExs) {
      byKind.set(e.kind, (byKind.get(e.kind) ?? 0) + 1);
    }
    const kindSummary = [...byKind.entries()].map(([k, n]) => `${k}=${n}`).join(', ');

    console.log(`# ${deText(files.meta.title) || name} (\`${files.meta.courseId}\` — \`content/${name}/\`)`);
    console.log(
      `Totals: ${files.stages.length} stages | ${totalCards} cards (${totalOp} w/ operational) | ` +
        `${totalRecipes} recipes | ${totalExs} exercises (${leanExs} Lean-verified: ${kindSummary}) | ` +
        `${bosses.length} bosses (${leanBosses} Lean-verified) | ${ceDrills.length} counterexample drills\n`
    );
    console.log('| Stage File | Key | Label (DE) | Starters | Theorems | Recipes | Near-Miss | Exercises (Lean) |');
    console.log('|---|---|---|---:|---:|---:|---:|---:|');
    for (const [fn, st] of files.stages) {
      const cards = st.cards ?? [];
      const starters = cards.filter((c) => c.isStarter).length;
      const thms = cards.filter((c) => !c.isStarter && c.category === 'theorem').length;
      const recs = (st.recipes ?? []).length;
      const nms = (st.nearMisses ?? []).length;
      const exs = exByFile.get(fn) ?? [];
      const leanCnt = exs.filter((e) => Boolean(e.verification)).length;
      console.log(
        `| \`${fn}\` | ${st.key} | ${deText(st.label)} | ${starters} | ${thms} | ${recs} | ${nms} | ${exs.length} (${leanCnt}) |`
      );
    }
    console.log();
  }
  console.log('Tip: Run `node tools/catalog.ts --course <course> [--stage <file>]` for item-level details.');
  return 0;
}

function printCourseDetail(name: string, stageFilter: string | null): number {
  const files = loadCourseFiles(name);
  const exByFile = new Map(files.exercises.map(([fn, ex]) => [fn, ex.exercises ?? []]));
  const matchedStages = files.stages.filter(([fn, st]) => matchesStage(fn, st, stageFilter));
  if (stageFilter && matchedStages.length === 0) {
    console.error(
      `[FAIL] No stage matching '${stageFilter}' in ${name}. Available: ${JSON.stringify(
        files.stages.map(([fn]) => fn)
      )}`
    );
    return 1;
  }

  console.log(`# ${deText(files.meta.title) || name} (\`${files.meta.courseId}\`)`);
  if (files.meta.notationHint) {
    console.log(`Notation: ${files.meta.notationHint}\n`);
  }

  for (const [fn, st] of matchedStages) {
    console.log(`## ${st.key} — ${deText(st.label)} (\`stages/${fn}\`, id=\`${st.id}\`)`);
    const recByOut = new Map((st.recipes ?? []).map((r) => [r.outputCardId, r]));
    console.log('### Cards & Synthesis Recipes');
    for (const c of st.cards ?? []) {
      const title = c.text?.de?.title?.trim() ?? '';
      const rec = recByOut.get(c.id);
      const recStr = rec ? ` <= \`${rec.inputs[0]}\` + \`${rec.inputs[1]}\` (\`${rec.id}\`)` : '';
      console.log(`- \`${c.id}\` [${c.category}] (${c.chapterRef}): ${title}${recStr}`);
    }

    const nms = st.nearMisses ?? [];
    if (nms.length > 0) {
      console.log('### Near-Misses');
      for (const nm of nms) {
        console.log(`- \`${nm.inputs[0]}\` + \`${nm.inputs[1]}\``);
      }
    }

    const exs = exByFile.get(fn) ?? [];
    if (exs.length > 0) {
      console.log('### Exercises');
      for (const e of exs) {
        const leanTag = e.verification ? ' [Lean 4]' : '';
        console.log(
          `- \`${e.id}\` [${e.difficulty}, ${e.kind}]${leanTag}: ${deText(e.title)} (cards: ${JSON.stringify(e.relatedCardIds ?? [])})`
        );
      }
    }
    console.log();
  }

  if (!stageFilter) {
    const bosses = files.bosses.bosses ?? [];
    if (bosses.length > 0) {
      console.log('## Proof Bosses (`bosses.json`)');
      for (const b of bosses) {
        const auxId = b.phase2Target?.auxiliaryCardId ?? '';
        console.log(
          `- \`${b.id}\` (Tier ${b.tier}): ${deText(b.title)} [requires=${JSON.stringify(b.requiredTheoremIds ?? [])}, aux=\`${auxId}\`]`
        );
      }
      console.log();
    }

    const drills = files.counterexamples.counterexamples ?? [];
    if (drills.length > 0) {
      console.log(`## Counterexample Drills (\`counterexamples.json\`, ${drills.length} drills)`);
      for (const d of drills) {
        const hyps = (d.hypotheses ?? []).map((h) => h.id);
        console.log(`- \`${d.id}\` (card=\`${d.cardId}\`, hyps=${JSON.stringify(hyps)}): ${deText(d.theoremTitle)}`);
      }
      console.log();
    }
  }
  return 0;
}

function main(): number {
  const argv = process.argv.slice(2);
  let course: string | null = null;
  let stage: string | null = null;
  let untranslated = false;
  let jsonMissing = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--course' && i + 1 < argv.length) {
      course = argv[++i];
    } else if (a === '--stage' && i + 1 < argv.length) {
      stage = argv[++i];
    } else if (a === '--untranslated') {
      untranslated = true;
    } else if (a === '--json-missing') {
      jsonMissing = true;
    } else if (a === '-h' || a === '--help') {
      console.log('Usage: node tools/catalog.ts [--course <name>] [--stage <file>] [--untranslated] [--json-missing]');
      return 0;
    } else {
      console.error(`Unknown argument: ${a}`);
      return 2;
    }
  }

  const targets = course ? [course] : courseNames();
  if (jsonMissing) return printJsonMissing(targets);
  if (untranslated) return printUntranslated(targets);
  if (course) return printCourseDetail(course, stage);
  return printOverview(targets);
}

process.exit(main());
