import type { CourseData, MathCard } from '../../src/types.ts';
import {
  VALID_MISCONCEPTION_TAGS,
  validateLeanReceipt,
  validateLocalizedText
} from './checks.ts';

export function validateBosses(
  name: string,
  course: CourseData,
  cardById: Map<string, MathCard>,
  allTheorems: Set<string>,
  allLocaleSet: Set<string>,
  errors: string[]
): void {
  const bossIds = new Set<string>();
  for (const b of course.bosses) {
    const bid = b.id || '';
    if (!bid) {
      errors.push(`${name}/bosses.json: boss missing id`);
      continue;
    }
    if (bossIds.has(bid)) errors.push(`${name}/bosses.json: duplicate boss id '${bid}'`);
    bossIds.add(bid);
    if (b.tier !== 1 && b.tier !== 2 && b.tier !== 3 && b.tier !== 4) {
      errors.push(`${name}/bosses.json: boss '${bid}' invalid tier '${String(b.tier)}'`);
    }
    const reqSet = new Set(b.requiredTheoremIds ?? []);
    for (const req of reqSet) {
      if (!allTheorems.has(req)) {
        errors.push(`${name}/bosses.json: boss '${bid}' requires unknown theorem '${req}'`);
      }
    }
    const phase1Hyps = b.phase1Hypotheses ?? [];
    if (phase1Hyps.length === 0) {
      errors.push(`${name}/bosses.json: boss '${bid}' has empty phase1Hypotheses`);
    }
    const hypIds = new Set<string>();
    const hypCards = new Set<string>();
    for (const h of phase1Hyps) {
      if (!h.id || hypIds.has(h.id)) {
        errors.push(`${name}/bosses.json: boss '${bid}' duplicate/missing hypothesis id '${h.id}'`);
      }
      hypIds.add(h.id);
      if (!h.cardId || hypCards.has(h.cardId)) {
        errors.push(`${name}/bosses.json: boss '${bid}' duplicate/missing hypothesis cardId '${h.cardId}'`);
      }
      hypCards.add(h.cardId);
    }

    const p2 = b.phase2Target;
    const auxId = p2?.auxiliaryCardId || '';
    const auxCard = cardById.get(auxId);
    if (!auxCard || auxCard.category !== 'auxiliary') {
      errors.push(`${name}/bosses.json: boss '${bid}' unknown auxiliaryCardId '${auxId}'`);
    }
    const p2Inputs = p2?.inputs ?? [];
    if (p2Inputs.length !== 2) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase2Target.inputs must have 2 items`);
    } else if (p2Inputs[0] === p2Inputs[1]) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase2Target.inputs self-combines '${p2Inputs[0]}'`);
    }
    for (const x of p2Inputs) {
      const card = cardById.get(x);
      if (!hypCards.has(x) && !card) {
        errors.push(
          `${name}/bosses.json: boss '${bid}' phase2 input '${x}' not in hypotheses or deck`
        );
      } else if (card && card.category === 'theorem' && !hypCards.has(x) && !reqSet.has(x)) {
        errors.push(
          `${name}/bosses.json: boss '${bid}' phase2 theorem input '${x}' not listed in requiredTheoremIds`
        );
      }
    }
    const p3 = b.phase3Strike;
    const p3Inputs = p3?.inputs ?? [];
    if (p3Inputs.length !== 2) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase3Strike.inputs must have 2 items`);
    } else if (p3Inputs[0] === p3Inputs[1]) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase3Strike.inputs self-combines '${p3Inputs[0]}'`);
    }
    if (!p3Inputs.includes(auxId)) {
      errors.push(`${name}/bosses.json: boss '${bid}' phase3 inputs must include '${auxId}'`);
    }
    for (const x of p3Inputs) {
      if (x === auxId) continue;
      const card = cardById.get(x);
      if (!card) {
        errors.push(`${name}/bosses.json: boss '${bid}' phase3 input '${x}' unknown`);
      } else if (card.category === 'theorem' && !hypCards.has(x) && !reqSet.has(x)) {
        errors.push(
          `${name}/bosses.json: boss '${bid}' phase3 theorem input '${x}' not listed in requiredTheoremIds`
        );
      }
    }
    for (const [bfld, bmap] of [
      ['title', b.title],
      ['problemStatement', b.problemStatement],
      ['phase2Target.explanation', p2?.explanation],
      ['phase3Strike.victoryProofSkeleton', p3?.victoryProofSkeleton]
    ] as const) {
      validateLocalizedText(bmap, `${name}/bosses.json: boss '${bid}'.${bfld}`, allLocaleSet, errors);
    }
    phase1Hyps.forEach((hyp, hIdx) => {
      validateLocalizedText(
        hyp.text,
        `${name}/bosses.json: boss '${bid}'.phase1Hypotheses[${hIdx}].text`,
        allLocaleSet,
        errors
      );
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
        validateLocalizedText(
          dist.text,
          `${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}].text`,
          allLocaleSet,
          errors
        );
        validateLocalizedText(
          dist.rejectReason,
          `${name}/bosses.json: boss '${bid}'.phase1Distractors[${dist.id}].rejectReason`,
          allLocaleSet,
          errors
        );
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
            validateLocalizedText(
              h,
              `${name}/bosses.json: boss '${bid}'.${hfld}[${hIdx}]`,
              allLocaleSet,
              errors
            );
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
        validateLocalizedText(
          item.prompt,
          `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].prompt`,
          allLocaleSet,
          errors
        );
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
          validateLocalizedText(
            o.text,
            `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}].text`,
            allLocaleSet,
            errors
          );
          validateLocalizedText(
            o.feedback,
            `${name}/bosses.json: boss '${bid}'.phase4Audit[${item.id}].options[${o.id}].feedback`,
            allLocaleSet,
            errors
          );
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
