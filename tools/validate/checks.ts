import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { ALL_LOCALES, ROOT, readJson } from '../content-fs.ts';
import { ALLOWED_LEAN_AXIOMS, findBannedLeanConstructs } from './leanGates.ts';

const SRC_I18N_DIR = path.join(ROOT, 'src', 'i18n');

export { ALLOWED_LEAN_AXIOMS };
export const VALID_MISCONCEPTION_TAGS = new Set([
  'quantifier_order',
  'missing_hypothesis',
  'domain_or_char_edge_case',
  'algebraic_bound',
  'converse_confusion',
  'logical_negation'
]);
export const VALID_VISUAL_LAB_IDS = new Set(['eps_n', 'eps_delta_ivt', 'linmap_2d', 'deriv_integral']);
// eslint-disable-next-line no-control-regex
export const CONTROL_CHAR_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f]/;

export function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

export function isLocaleRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function validateLeanReceipt(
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
  const banned = findBannedLeanConstructs(String(ver.leanSource ?? ''));
  for (const label of banned) {
    errors.push(`${ctx}.verification.leanSource contains banned construct (${label})`);
  }
}

export function checkKatexCompilation(rawLatex: string, displayMode = false): string[] {
  const sanitized = rawLatex.replace(/\{\{[a-zA-Z0-9_-]+\}\}/g, '\\square');
  if (!sanitized.trim()) return [];
  try {
    katex.renderToString(sanitized, {
      displayMode,
      throwOnError: true,
      strict: false,
      trust: false,
      maxExpand: 1000
    });
    return [];
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return [`KaTeX parse error: ${msg}`];
  }
}

export function checkInlineKatex(text: string): string[] {
  const issues: string[] = [];
  const masked = text.replace(/(?<!\\)((?:\\\\)*)\\\$/g, '$1\u0000');
  const re = /\$\$([\s\S]+?)\$\$|\$((?:\\.|[^$\\])+)\$/g;
  for (const m of masked.matchAll(re)) {
    const isDisplay = m[1] !== undefined;
    // eslint-disable-next-line no-control-regex
    const body = (isDisplay ? m[1] : m[2]).replace(/\u0000/g, '\\$');
    issues.push(...checkKatexCompilation(body, isDisplay));
  }
  return issues;
}

export function validateLocalizedText(
  val: unknown,
  ctx: string,
  allLocaleSet: Set<string>,
  errors: string[],
  checkMath = true
): void {
  if (!isLocaleRecord(val) || !isNonEmptyString(val.de)) {
    errors.push(`${ctx}: missing required 'de' text`);
    return;
  }
  for (const [loc, txt] of Object.entries(val)) {
    if (!allLocaleSet.has(loc)) {
      errors.push(`${ctx}: unexpected locale '${loc}'`);
    } else if (!isNonEmptyString(txt)) {
      errors.push(`${ctx}.${loc}: empty text`);
    } else if (checkMath) {
      for (const iss of [...checkMathDelimiters(txt), ...checkInlineMathBraces(txt)]) {
        errors.push(`${ctx}.${loc}: ${iss}`);
      }
    }
  }
}

export function checkMathDelimiters(text: unknown): string[] {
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

export function checkLatexBraces(latex: string): string[] {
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

export function checkInlineMathBraces(text: string): string[] {
  const issues: string[] = [];
  const masked = text.replace(/(?<!\\)((?:\\\\)*)\\\$/g, '$1\u0000');
  const re = /\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\\])+\$/g;
  for (const m of masked.matchAll(re)) {
    const tok = m[0];
    const body = tok.startsWith('$$') ? tok.slice(2, -2) : tok.slice(1, -1);
    issues.push(...checkLatexBraces(body));
  }
  return issues;
}

export function walkStrings(obj: unknown, currentPath: string, cb: (p: string, v: string) => void): void {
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

export function validateUiI18n(): string[] {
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
      if (CONTROL_CHAR_RE.test(v)) {
        errors.push(`i18n.${loc}.${k}: contains ASCII control character`);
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
