import type { CourseData, MathCard } from '../../src/types.ts';
import type { RawExercisesFile, RawStageFile } from '../../src/data/courseAssembly.ts';
import {
  VALID_MISCONCEPTION_TAGS,
  VALID_VISUAL_LAB_IDS,
  checkInlineMathBraces,
  checkMathDelimiters,
  isLocaleRecord,
  isNonEmptyString,
  validateLeanReceipt
} from './checks.ts';

export function validateExercises(
  name: string,
  stages: Array<[string, RawStageFile]>,
  exercises: Array<[string, RawExercisesFile]>,
  stageIds: Set<string>,
  cardById: Map<string, MathCard>,
  errors: string[]
): void {
  const stageIdByFile = new Map(stages.map(([sfn, st]) => [sfn, st.id]));
  const exIds = new Set<string>();
  const blankRefRe = /\{\{([a-zA-Z0-9_-]+)\}\}/g;

  for (const [fn, exFile] of exercises) {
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
        errors.push(
          `${name}/exercises/${fn}: '${eid}' stageId '${ex.stageId}' does not match stage file '${expectedStageId}'`
        );
      }
      if (ex.difficulty !== 'warmup' && ex.difficulty !== 'standard' && ex.difficulty !== 'exam') {
        errors.push(
          `${name}/exercises/${fn}: '${eid}' invalid difficulty '${String(ex.difficulty)}'`
        );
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
          errors.push(
            `${name}/exercises/${fn}: '${eid}' invalid multiple_choice options/correctOptionId`
          );
        }
      }
      if (ex.kind === 'guided_proof') {
        const gsteps = ex.guidedSteps ?? [];
        if (!Array.isArray(gsteps) || gsteps.length === 0) {
          errors.push(
            `${name}/exercises/${fn}: '${eid}' guided_proof must define non-empty guidedSteps`
          );
        } else {
          const stepIds = new Set<string>();
          gsteps.forEach((stp, sIdx) => {
            const sid = stp?.id || '';
            if (!sid || stepIds.has(sid)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}' guidedSteps[${sIdx}] missing or duplicate id`
              );
            }
            stepIds.add(sid);
            if (!['select_block', 'unfold_def', 'adapt_step', 'conclude'].includes(stp.role)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}' step '${sid}' invalid role '${String(stp.role)}'`
              );
            }
            if (
              !['select_blocks', 'fill_template', 'freeform_step', 'choice'].includes(stp.mechanic)
            ) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}' step '${sid}' invalid mechanic '${String((stp as { mechanic?: string }).mechanic)}'`
              );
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
                errors.push(
                  `${name}/exercises/${fn}: '${eid}' step '${sid}' invalid poolCardIds/requiredCardIds`
                );
              }
              for (const cid of pool) {
                if (!cardById.has(cid)) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' unknown card '${cid}'`
                  );
                }
              }
            } else if (stp.mechanic === 'fill_template') {
              const blanks = stp.blanks ?? [];
              if ((stp.inputMode !== 'tokens' && stp.inputMode !== 'freeform') || blanks.length === 0) {
                errors.push(
                  `${name}/exercises/${fn}: '${eid}' step '${sid}' invalid fill_template inputMode/blanks`
                );
              }
              const blankIds = new Set(blanks.map((blk) => blk.id || ''));
              const tplMap = stp.template as unknown;
              if (!isLocaleRecord(tplMap) || !isNonEmptyString(tplMap.de)) {
                errors.push(
                  `${name}/exercises/${fn}: '${eid}' step '${sid}' fill_template missing 'de' template`
                );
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
                    errors.push(
                      `${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' invalid acceptedTokenIds`
                    );
                  }
                } else if (!blk.acceptedExpressions || blk.acceptedExpressions.length === 0) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' missing acceptedExpressions`
                  );
                }
              }
            } else if (stp.mechanic === 'freeform_step') {
              if (!Array.isArray(stp.checklist) || stp.checklist.length === 0) {
                errors.push(
                  `${name}/exercises/${fn}: '${eid}' step '${sid}' freeform_step missing checklist`
                );
              }
            } else if (stp.mechanic === 'choice') {
              const copts = stp.options ?? [];
              const cids = new Set(copts.map((o) => o.id));
              if (copts.length < 2 || !cids.has(stp.correctOptionId)) {
                errors.push(
                  `${name}/exercises/${fn}: '${eid}' step '${sid}' invalid choice options/correctOptionId`
                );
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
        errors.push(
          `${name}/exercises/${fn}: '${eid}' invalid misconceptionTag '${String(ex.misconceptionTag)}'`
        );
      }
      if (ex.visualLabId !== undefined && !VALID_VISUAL_LAB_IDS.has(ex.visualLabId)) {
        errors.push(
          `${name}/exercises/${fn}: '${eid}' invalid visualLabId '${String(ex.visualLabId)}'`
        );
      }
      if (ex.rubric !== undefined) {
        const rb = ex.rubric;
        const crit = rb.criteria ?? [];
        if (!Number.isFinite(rb.maxPoints) || rb.maxPoints <= 0 || crit.length === 0) {
          errors.push(
            `${name}/exercises/${fn}: '${eid}'.rubric must have maxPoints > 0 and non-empty criteria`
          );
        } else {
          let sumPts = 0;
          const cIds = new Set<string>();
          for (const cr of crit) {
            if (!cr.id || cIds.has(cr.id)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric duplicate/missing criterion id '${cr.id}'`
              );
            }
            cIds.add(cr.id);
            if (!Number.isFinite(cr.points) || cr.points <= 0) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric criterion '${cr.id}' points must be > 0`
              );
            } else {
              sumPts += cr.points;
            }
            if (!isLocaleRecord(cr.label) || !isNonEmptyString(cr.label.de)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric criterion '${cr.id}' missing 'de' label`
              );
            }
            if (
              cr.misconceptionTag !== undefined &&
              !VALID_MISCONCEPTION_TAGS.has(cr.misconceptionTag)
            ) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric criterion '${cr.id}' invalid misconceptionTag`
              );
            }
          }
          if (Math.abs(sumPts - rb.maxPoints) > 1e-6) {
            errors.push(
              `${name}/exercises/${fn}: '${eid}'.rubric criteria sum (${sumPts}) != maxPoints (${rb.maxPoints})`
            );
          }
          const mIds = new Set<string>();
          for (const mk of rb.commonMistakes ?? []) {
            if (!mk.id || mIds.has(mk.id)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric duplicate/missing mistake id '${mk.id}'`
              );
            }
            mIds.add(mk.id);
            if (!isLocaleRecord(mk.label) || !isNonEmptyString(mk.label.de)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric mistake '${mk.id}' missing 'de' label`
              );
            }
            if (!VALID_MISCONCEPTION_TAGS.has(mk.misconceptionTag)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric mistake '${mk.id}' invalid misconceptionTag`
              );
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
      if (ex.verification) {
        validateLeanReceipt(ex.verification, `${name}/exercises/${fn}: '${eid}'`, errors);
      }
    }
  }
}

export function validateCounterexamples(
  name: string,
  course: CourseData,
  expectedCourseId: string,
  cardById: Map<string, MathCard>,
  allLocaleSet: Set<string>,
  errors: string[]
): void {
  const ceSeen = new Set<string>();
  for (const drill of course.counterexampleDrills ?? []) {
    const did = drill.id || '<missing>';
    if (ceSeen.has(did)) errors.push(`${name}/counterexamples.json: duplicate drill id '${did}'`);
    ceSeen.add(did);
    if (drill.courseId !== expectedCourseId) {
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
      if (
        hyp.misconceptionTag !== undefined &&
        !VALID_MISCONCEPTION_TAGS.has(hyp.misconceptionTag)
      ) {
        errors.push(
          `${name}/counterexamples.json: '${did}'.${hid} invalid misconceptionTag '${String(hyp.misconceptionTag)}'`
        );
      }
      const opts = hyp.options ?? [];
      const correctCount = opts.filter((o) => o.isCorrect).length;
      if (opts.length < 2 || correctCount !== 1) {
        errors.push(
          `${name}/counterexamples.json: '${did}'.${hid} must have >=2 options with exactly 1 correct (found ${correctCount})`
        );
      }
      checkDrillMap(hyp.hypothesisLabel, `${name}/counterexamples.json: '${did}'.${hid}.hypothesisLabel`);
      checkDrillMap(hyp.prompt, `${name}/counterexamples.json: '${did}'.${hid}.prompt`);
      for (const opt of opts) {
        const oid = opt.id || '<missing>';
        checkDrillMap(opt.text, `${name}/counterexamples.json: '${did}'.${hid}.${oid}.text`);
        checkDrillMap(
          opt.explanation,
          `${name}/counterexamples.json: '${did}'.${hid}.${oid}.explanation`
        );
      }
    }
  }
}
