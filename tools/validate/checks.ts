import fs from 'node:fs';
import path from 'node:path';
import { ALL_LOCALES, ROOT, readJson } from '../content-fs.ts';

const SRC_I18N_DIR = path.join(ROOT, 'src', 'i18n');

export const ALLOWED_LEAN_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
export const VALID_MISCONCEPTION_TAGS = new Set([
  'quantifier_order',
  'missing_hypothesis',
  'domain_or_char_edge_case',
  'algebraic_bound',
  'converse_confusion',
  'logical_negation'
]);
export const VALID_VISUAL_LAB_IDS = new Set(['eps_n', 'eps_delta_ivt', 'linmap_2d', 'deriv_integral']);
const BANNED_LEAN_RE =
  /\b(?:sorry|sorryAx|admit|native_decide|unsafe)\b|(?:^|;)\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|local|scoped|noncomputable)\s+)*axiom\b|\bset_option\s+(?:warningAsError|linter\.)|(?:^|;)\s*#eval\b|@\[(?:[^\]]*\b)?(?:implemented_by|extern)\b|(?:^|;)\s*(?:(?:private|protected|local|scoped)\s+)*(?:elab|elab_rules|macro|macro_rules|syntax|declare_syntax_cat|initialize|builtin_initialize|run_cmd)\b/m;

export function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

export function isLocaleRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function stripLeanNestedComments(source: string): string {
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
  const cleanedLean = stripLeanNestedComments(String(ver.leanSource ?? ''));
  if (BANNED_LEAN_RE.test(cleanedLean)) {
    errors.push(`${ctx}.verification.leanSource contains banned construct`);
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
  const masked = text.replace(/\\\$/g, '\u0000');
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
