import type { CourseData, MathCard } from '../../src/types.ts';
import type { RawExercisesFile, RawStageFile } from '../../src/data/courseAssembly.ts';
import {
  VALID_MISCONCEPTION_TAGS,
  VALID_VISUAL_LAB_IDS,
  isLocaleRecord,
  validateLeanReceipt,
  validateLocalizedText
} from './checks.ts';

export function validateExercises(
  name: string,
  stages: Array<[string, RawStageFile]>,
  exercises: Array<[string, RawExercisesFile]>,
  stageIds: Set<string>,
  cardById: Map<string, MathCard>,
  allLocaleSet: Set<string>,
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
        const optIds = new Set<string>();
        for (const o of opts) {
          if (!o.id || optIds.has(o.id)) {
            errors.push(`${name}/exercises/${fn}: '${eid}' duplicate/missing option id '${o.id}'`);
          }
          optIds.add(o.id);
          validateLocalizedText(
            o.text,
            `${name}/exercises/${fn}: '${eid}'.options[${o.id}].text`,
            allLocaleSet,
            errors
          );
        }
        if (opts.length < 2 || !ex.correctOptionId || !optIds.has(ex.correctOptionId)) {
          errors.push(
            `${name}/exercises/${fn}: '${eid}' invalid multiple_choice options/correctOptionId`
          );
        }
      }
      if (!Array.isArray(ex.hints)) {
        errors.push(`${name}/exercises/${fn}: '${eid}'.hints must be an array`);
      } else {
        ex.hints.forEach((h, hIdx) => {
          validateLocalizedText(
            h,
            `${name}/exercises/${fn}: '${eid}'.hints[${hIdx}]`,
            allLocaleSet,
            errors
          );
        });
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
              validateLocalizedText(
                stp[sfld],
                `${name}/exercises/${fn}: '${eid}' step '${sid}'.${sfld}`,
                allLocaleSet,
                errors
              );
            }
            if (stp.hint !== undefined) {
              validateLocalizedText(
                stp.hint,
                `${name}/exercises/${fn}: '${eid}' step '${sid}'.hint`,
                allLocaleSet,
                errors
              );
            }
            if (stp.stepHints !== undefined) {
              if (!Array.isArray(stp.stepHints)) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}'.stepHints must be array`);
              } else {
                stp.stepHints.forEach((sh, shIdx) => {
                  validateLocalizedText(
                    sh,
                    `${name}/exercises/${fn}: '${eid}' step '${sid}'.stepHints[${shIdx}]`,
                    allLocaleSet,
                    errors
                  );
                });
              }
            }
            if (stp.given !== undefined) {
              if (!Array.isArray(stp.given)) {
                errors.push(`${name}/exercises/${fn}: '${eid}' step '${sid}'.given must be array`);
              } else {
                stp.given.forEach((g, gIdx) => {
                  validateLocalizedText(
                    g,
                    `${name}/exercises/${fn}: '${eid}' step '${sid}'.given[${gIdx}]`,
                    allLocaleSet,
                    errors
                  );
                });
              }
            }
            if (stp.goal !== undefined) {
              validateLocalizedText(
                stp.goal,
                `${name}/exercises/${fn}: '${eid}' step '${sid}'.goal`,
                allLocaleSet,
                errors
              );
            }
            if (stp.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(stp.misconceptionTag)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}' step '${sid}' invalid misconceptionTag '${String(stp.misconceptionTag)}'`
              );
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
              if (stp.wrongFeedback !== undefined) {
                validateLocalizedText(
                  stp.wrongFeedback,
                  `${name}/exercises/${fn}: '${eid}' step '${sid}'.wrongFeedback`,
                  allLocaleSet,
                  errors
                );
              }
            } else if (stp.mechanic === 'fill_template') {
              const blanks = stp.blanks ?? [];
              if ((stp.inputMode !== 'tokens' && stp.inputMode !== 'freeform') || blanks.length === 0) {
                errors.push(
                  `${name}/exercises/${fn}: '${eid}' step '${sid}' invalid fill_template inputMode/blanks`
                );
              }
              const blankIds = new Set<string>();
              for (const blk of blanks) {
                if (!blk.id || blankIds.has(blk.id)) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' duplicate/missing blank id '${blk.id}'`
                  );
                }
                blankIds.add(blk.id);
              }
              const tplMap = stp.template as unknown;
              validateLocalizedText(
                tplMap,
                `${name}/exercises/${fn}: '${eid}' step '${sid}'.template`,
                allLocaleSet,
                errors
              );
              if (isLocaleRecord(tplMap)) {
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
              const tokIds = new Set<string>();
              for (const tk of stp.tokens ?? []) {
                if (!tk.id || tokIds.has(tk.id)) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' duplicate/missing token id '${tk.id}'`
                  );
                }
                tokIds.add(tk.id);
                validateLocalizedText(
                  tk.label,
                  `${name}/exercises/${fn}: '${eid}' step '${sid}'.tokens[${tk.id}].label`,
                  allLocaleSet,
                  errors
                );
              }
              for (const blk of blanks) {
                if (stp.inputMode === 'tokens') {
                  const acc = blk.acceptedTokenIds ?? [];
                  if (acc.length === 0 || !acc.every((id) => tokIds.has(id))) {
                    errors.push(
                      `${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' invalid acceptedTokenIds`
                    );
                  }
                } else if (
                  (!blk.acceptedExpressions || blk.acceptedExpressions.length === 0) &&
                  !blk.numericRange &&
                  !stp.linearRelation
                ) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' missing acceptedExpressions/numericRange`
                  );
                }
                if (blk.numericRange) {
                  const nr = blk.numericRange;
                  if (nr.min !== undefined && nr.max !== undefined && nr.min > nr.max) {
                    errors.push(
                      `${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' numericRange min > max`
                    );
                  }
                }
                if (blk.wrongFeedback !== undefined) {
                  validateLocalizedText(
                    blk.wrongFeedback,
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}'.wrongFeedback`,
                    allLocaleSet,
                    errors
                  );
                }
                if (blk.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(blk.misconceptionTag)) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' blank '${blk.id}' invalid misconceptionTag`
                  );
                }
              }
              if (stp.linearRelation) {
                for (const [bId, coeff] of Object.entries(stp.linearRelation.coeffs || {})) {
                  if (!blankIds.has(bId) || !Number.isFinite(coeff)) {
                    errors.push(
                      `${name}/exercises/${fn}: '${eid}' step '${sid}'.linearRelation invalid coeff for '${bId}'`
                    );
                  }
                }
                if (!Number.isFinite(stp.linearRelation.rhs)) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}'.linearRelation invalid rhs`
                  );
                }
              }
            } else if (stp.mechanic === 'freeform_step') {
              if (!Array.isArray(stp.checklist) || stp.checklist.length === 0) {
                errors.push(
                  `${name}/exercises/${fn}: '${eid}' step '${sid}' freeform_step missing checklist`
                );
              } else {
                stp.checklist.forEach((chk, cIdx) => {
                  validateLocalizedText(
                    chk,
                    `${name}/exercises/${fn}: '${eid}' step '${sid}'.checklist[${cIdx}]`,
                    allLocaleSet,
                    errors
                  );
                });
              }
            } else if (stp.mechanic === 'choice') {
              const copts = stp.options ?? [];
              const cids = new Set<string>();
              for (const o of copts) {
                if (!o.id || cids.has(o.id)) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}' duplicate/missing choice option id '${o.id}'`
                  );
                }
                cids.add(o.id);
                validateLocalizedText(
                  o.text,
                  `${name}/exercises/${fn}: '${eid}' step '${sid}'.options[${o.id}].text`,
                  allLocaleSet,
                  errors
                );
                if (o.feedback !== undefined) {
                  validateLocalizedText(
                    o.feedback,
                    `${name}/exercises/${fn}: '${eid}' step '${sid}'.options[${o.id}].feedback`,
                    allLocaleSet,
                    errors
                  );
                }
                if (o.misconceptionTag !== undefined && !VALID_MISCONCEPTION_TAGS.has(o.misconceptionTag)) {
                  errors.push(
                    `${name}/exercises/${fn}: '${eid}' step '${sid}'.options[${o.id}] invalid misconceptionTag`
                  );
                }
              }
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
            validateLocalizedText(
              cr.label,
              `${name}/exercises/${fn}: '${eid}'.rubric.criteria[${cr.id}].label`,
              allLocaleSet,
              errors
            );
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
            if (typeof mk.fatal !== 'boolean') {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric mistake '${mk.id}' fatal must be boolean`
              );
            }
            validateLocalizedText(
              mk.label,
              `${name}/exercises/${fn}: '${eid}'.rubric.commonMistakes[${mk.id}].label`,
              allLocaleSet,
              errors
            );
            if (!VALID_MISCONCEPTION_TAGS.has(mk.misconceptionTag)) {
              errors.push(
                `${name}/exercises/${fn}: '${eid}'.rubric mistake '${mk.id}' invalid misconceptionTag`
              );
            }
          }
        }
      }
      for (const fld of ['title', 'prompt', 'solution'] as const) {
        validateLocalizedText(
          ex[fld],
          `${name}/exercises/${fn}: '${eid}'.${fld}`,
          allLocaleSet,
          errors
        );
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
    const did = drill.id || '';
    if (!did) {
      errors.push(`${name}/counterexamples.json: drill missing id`);
      continue;
    }
    if (ceSeen.has(did)) errors.push(`${name}/counterexamples.json: duplicate drill id '${did}'`);
    ceSeen.add(did);
    if (drill.courseId !== expectedCourseId) {
      errors.push(`${name}/counterexamples.json: '${did}' has wrong courseId '${drill.courseId}'`);
    }
    if (!cardById.has(drill.cardId)) {
      errors.push(`${name}/counterexamples.json: '${did}' references unknown cardId '${drill.cardId}'`);
    }
    validateLocalizedText(drill.theoremTitle, `${name}/counterexamples.json: '${did}'.theoremTitle`, allLocaleSet, errors);
    validateLocalizedText(drill.theoremStatement, `${name}/counterexamples.json: '${did}'.theoremStatement`, allLocaleSet, errors);

    const hyps = drill.hypotheses ?? [];
    if (hyps.length === 0) errors.push(`${name}/counterexamples.json: '${did}' has no hypotheses`);
    const hypIds = new Set<string>();
    for (const hyp of hyps) {
      const hid = hyp.id || '';
      if (!hid || hypIds.has(hid)) {
        errors.push(`${name}/counterexamples.json: '${did}' duplicate/missing hypothesis id '${hid}'`);
      }
      hypIds.add(hid);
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
      validateLocalizedText(hyp.hypothesisLabel, `${name}/counterexamples.json: '${did}'.${hid}.hypothesisLabel`, allLocaleSet, errors);
      validateLocalizedText(hyp.prompt, `${name}/counterexamples.json: '${did}'.${hid}.prompt`, allLocaleSet, errors);
      const optIds = new Set<string>();
      for (const opt of opts) {
        const oid = opt.id || '';
        if (!oid || optIds.has(oid)) {
          errors.push(`${name}/counterexamples.json: '${did}'.${hid} duplicate/missing option id '${oid}'`);
        }
        optIds.add(oid);
        validateLocalizedText(opt.text, `${name}/counterexamples.json: '${did}'.${hid}.${oid}.text`, allLocaleSet, errors);
        validateLocalizedText(opt.explanation, `${name}/counterexamples.json: '${did}'.${hid}.${oid}.explanation`, allLocaleSet, errors);
      }
    }
  }
}
