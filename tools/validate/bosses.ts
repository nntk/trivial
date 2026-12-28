import type { CourseData, MathCard } from '../../src/types.ts';
import {
  VALID_MISCONCEPTION_TAGS,
  checkInlineMathBraces,
  checkMathDelimiters,
  isLocaleRecord,
  isNonEmptyString,
  validateLeanReceipt
} from './checks.ts';

export function validateBosses(
  name: string,
  course: CourseData,
  cardById: Map<string, MathCard>,
  allTheorems: Set<string>,
  errors: string[]
): void {
  const bossIds = new Set<string>();
  for (const b of course.bosses) {
    const bid = b.id || '';
    if (bossIds.has(bid)) errors.push(`${name}/bosses.json: duplicate boss id '${bid}'`);
    bossIds.add(bid);
    for (const req of b.requiredTheoremIds ?? []) {
      if (!allTheorems.has(req)) {
        errors.push(`${name}/bosses.json: boss '${bid}' requires unknown theorem '${req}'`);
      }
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
        errors.push(
          `${name}/bosses.json: boss '${bid}' phase2 input '${x}' not in hypotheses or deck`
        );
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
              errors.push(
                `${name}/bosses.json: boss '${bid}'.phase1Hypotheses[${hIdx}].text.${loc}: ${iss}`
              );
            }
          }
        }
      }
    });
    if (b.phase1Distractors !== undefined) {
      const dIds = new Set<string>();
      for (const dist of b.phase1Distractors) {
        if (!dist.id || dIds.has(dist.id)) {
          errors.push(
            `${name}/bosses.json: boss '${bid}'.phase1Distractors missing/duplicate id '${dist.id}'`
          );
        }
        dIds.add(dist.id);
        if (!isLocaleRecord(dist.text) || !isNonEmptyString(dist.text.de)) {
          errors.push(
            `${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}].text missing 'de'`
          );
        }
        if (!isLocaleRecord(dist.rejectReason) || !isNonEmptyString(dist.rejectReason.de)) {
          errors.push(
            `${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}].rejectReason missing 'de'`
          );
        }
        if (
          dist.misconceptionTag !== undefined &&
          !VALID_MISCONCEPTION_TAGS.has(dist.misconceptionTag)
        ) {
          errors.push(
            `${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}] invalid misconceptionTag '${String(dist.misconceptionTag)}'`
          );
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
          errors.push(
            `${name}/bosses.json: boss '${bid}'.phase4Audit missing/duplicate id '${item.id}'`
          );
        }
        aIds.add(item.id);
        if (!isLocaleRecord(item.prompt) || !isNonEmptyString(item.prompt.de)) {
          errors.push(
            `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].prompt missing 'de'`
          );
        }
        const aopts = item.options ?? [];
        const aCorrect = aopts.filter((o) => o.isCorrect).length;
        if (aopts.length < 2 || aCorrect !== 1) {
          errors.push(
            `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}] must have >=2 options with exactly 1 correct`
          );
        }
        const aoIds = new Set<string>();
        for (const o of aopts) {
          if (!o.id || aoIds.has(o.id)) {
            errors.push(
              `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}] duplicate/missing option id '${o.id}'`
            );
          }
          aoIds.add(o.id);
          if (!isLocaleRecord(o.text) || !isNonEmptyString(o.text.de)) {
            errors.push(
              `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}].text missing 'de'`
            );
          }
          if (!isLocaleRecord(o.feedback) || !isNonEmptyString(o.feedback.de)) {
            errors.push(
              `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}].feedback missing 'de'`
            );
          }
          if (
            o.misconceptionTag !== undefined &&
            !VALID_MISCONCEPTION_TAGS.has(o.misconceptionTag)
          ) {
            errors.push(
              `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}] invalid misconceptionTag`
            );
          }
        }
      }
    }
    if (b.verification) {
      validateLeanReceipt(b.verification, `${name}/bosses.json: boss '${bid}'`, errors);
    }
  }
}
