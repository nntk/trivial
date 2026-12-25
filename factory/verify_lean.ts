/**
 * On-demand Lean 4 exercise & Proof Boss verifier + receipt attacher (Node.js 22 TypeScript).
 *
 * Runs strictly offline using the project-local portable Lean 4 toolchain in
 * `.tools/lean/bin/` (falling back to `lean` / `lake` on PATH).
 *
 * Usage:
 *   node factory/verify_lean.ts --file factory/lean_project/Generated/ana_ex_1_1.lean --theorem ana_ex_1_1 --attach content/analysis1/exercises/01-ch1.json --id ana_ex_1_1
 *   node factory/verify_lean.ts --check-all
 *   node factory/verify_lean.ts --check-receipts
 */

import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEAN_PROJECT = path.join(ROOT, 'factory', 'lean_project');
const GENERATED_DIR = path.join(LEAN_PROJECT, 'Generated');
const LOCAL_LEAN_BIN = path.join(ROOT, '.tools', 'lean', 'bin');

const ALLOWED_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
const VALID_THM_RE = /^[A-Za-z_][A-Za-z0-9_'.]*$/;

const BANNED_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ['sorry / sorryAx / admit', /\b(?:sorry|sorryAx|admit)\b/],
  ['native_decide', /\bnative_decide\b/],
  ['unsafe declaration', /\bunsafe\b/],
  [
    'custom axiom',
    /(?:^|;)\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|local|scoped|noncomputable)\s+)*axiom\b/m
  ],
  ['linter/warningAsError override', /\bset_option\s+(?:warningAsError|linter\.)/],
  ['#eval command', /(?:^|;)\s*#eval\b/m],
  ['implemented_by / extern attribute', /@\[(?:[^\]]*\b)?(?:implemented_by|extern)\b/],
  [
    'metaprogramming / compile-time exec',
    /(?:^|;)\s*(?:(?:private|protected|local|scoped)\s+)*(?:elab|elab_rules|macro|macro_rules|syntax|declare_syntax_cat|initialize|builtin_initialize|run_cmd)\b/m
  ]
];

function stripLeanComments(source: string): string {
  const out: string[] = [];
  let i = 0;
  const n = source.length;
  let depth = 0;
  let inString = false;

  while (i < n) {
    const ch = source[i];
    const nxt = i + 1 < n ? source[i + 1] : '';
    if (depth > 0) {
      if (ch === '/' && nxt === '-') {
        depth += 1;
        i += 2;
      } else if (ch === '-' && nxt === '/') {
        depth -= 1;
        i += 2;
      } else {
        if (ch === '\n') out.push('\n');
        i += 1;
      }
      continue;
    }
    if (inString) {
      out.push(ch);
      if (ch === '\\' && i + 1 < n) {
        out.push(nxt);
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      i += 1;
      continue;
    }
    if (ch === "'" && i + 2 < n) {
      if (nxt === '\\' && i + 3 < n && source[i + 3] === "'") {
        out.push(source.slice(i, i + 4));
        i += 4;
        continue;
      }
      if (nxt !== "'" && nxt !== '\n' && source[i + 2] === "'") {
        out.push(source.slice(i, i + 3));
        i += 3;
        continue;
      }
    }
    if (ch === '"') {
      inString = true;
      out.push(ch);
      i += 1;
    } else if (ch === '-' && nxt === '-') {
      while (i < n && source[i] !== '\n') i += 1;
    } else if (ch === '/' && nxt === '-') {
      depth = 1;
      i += 2;
    } else {
      out.push(ch);
      i += 1;
    }
  }
  return out.join('');
}

function findExecutable(name: string, envPath: string): string | null {
  const isWin = process.platform === 'win32';
  const exts = isWin ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const dir of envPath.split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const cand = path.join(dir, name + ext);
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        return cand;
      }
    }
  }
  return null;
}

function findLeanEnv(): { leanExe: string; lakeExe: string | null; env: NodeJS.ProcessEnv } {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (fs.existsSync(LOCAL_LEAN_BIN)) {
    env.PATH = `${LOCAL_LEAN_BIN}${path.delimiter}${env.PATH ?? ''}`;
  }
  const envPath = env.PATH ?? '';
  const leanExe = findExecutable('lean', envPath);
  const lakeExe = findExecutable('lake', envPath);
  if (!leanExe) {
    throw new Error('Lean 4 not found. Install portable Lean 4 into .tools/lean/ or add lean to PATH.');
  }
  return { leanExe, lakeExe, env };
}

function getLeanVersion(leanExe: string, env: NodeJS.ProcessEnv): string {
  const proc = spawnSync(leanExe, ['--version'], {
    encoding: 'utf8',
    env,
    timeout: 15_000
  });
  const m = /version\s+([0-9]+\.[0-9]+\.[0-9]+)/.exec(proc.stdout || '');
  const ver = m ? m[1] : '4';
  const hasMathlib = fs.existsSync(path.join(LEAN_PROJECT, '.lake', 'packages', 'mathlib'));
  return hasMathlib ? `lean-${ver} + mathlib4` : `lean-${ver}`;
}

function detectTheoremNames(strippedSource: string): string[] {
  const scopeStack: Array<['namespace' | 'section', string | null]> = [];
  const found: string[] = [];
  for (const line of strippedSource.split(/\r?\n/)) {
    const mNs = /^\s*namespace\s+([A-Za-z_][A-Za-z0-9_'.]*)/.exec(line);
    if (mNs) {
      scopeStack.push(['namespace', mNs[1]]);
      continue;
    }
    const mSec = /^\s*section(?:\s+([A-Za-z_][A-Za-z0-9_'.]*))?\s*$/.exec(line);
    if (mSec) {
      scopeStack.push(['section', mSec[1] ?? null]);
      continue;
    }
    if (/^\s*end(?:\s+[A-Za-z_][A-Za-z0-9_'.]*)?\s*$/.test(line) && scopeStack.length > 0) {
      scopeStack.pop();
      continue;
    }
    const mThm =
      /^\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|noncomputable)\s+)*(?:theorem|lemma)\s+([A-Za-z_][A-Za-z0-9_'.]*)/.exec(
        line
      );
    if (mThm) {
      const nsParts = scopeStack
        .filter(([kind, n]) => kind === 'namespace' && Boolean(n))
        .map(([, n]) => n as string);
      const full = nsParts.length > 0 ? [...nsParts, mThm[1]].join('.') : mThm[1];
      if (!found.includes(full)) found.push(full);
    }
  }
  if (found.length === 0) {
    throw new Error('No `theorem` or `lemma` declaration found in Lean source.');
  }
  return found;
}

function findImportEndLine(source: string): number {
  const lines = stripLeanComments(source).split(/\r?\n/);
  let importEnd = 0;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (s.startsWith('import ')) {
      importEnd = i + 1;
    } else if (s === '') {
      continue;
    } else {
      break;
    }
  }
  return importEnd;
}

interface LeanReceipt {
  engine: string;
  theoremName: string;
  axioms: string[];
  leanSource: string;
  verifiedAt: string;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function verifyLeanFile(leanPath: string, theoremName?: string): LeanReceipt {
  const source = fs.readFileSync(leanPath, 'utf8');
  const stripped = stripLeanComments(source);

  for (const [label, pat] of BANNED_PATTERNS) {
    if (pat.test(stripped)) {
      throw new Error(`${path.basename(leanPath)}: contains banned construct (${label})`);
    }
  }

  let theorems: string[];
  if (theoremName) {
    if (!VALID_THM_RE.test(theoremName)) {
      throw new Error(`Invalid Lean theorem identifier: '${theoremName}'`);
    }
    theorems = [theoremName];
  } else {
    theorems = detectTheoremNames(stripped);
  }
  const primaryThm = theorems[theorems.length - 1];
  const { leanExe, lakeExe, env } = findLeanEnv();
  const engine = getLeanVersion(leanExe, env);

  const sentinel = `__TRIVIAL_AXIOM_SENTINEL_${crypto.randomBytes(8).toString('hex')}__`;
  const lines = source.trimEnd().split(/\r?\n/);
  const importEnd = findImportEndLine(source);
  const header = lines.slice(0, importEnd).join('\n');
  const body = lines.slice(importEnd).join('\n');
  const opts = 'set_option linter.unusedVariables true\nset_option warningAsError true\n';
  const axiomChecks = theorems.map((t) => `#print axioms ${t}`).join('\n');
  const wrapper = `${header ? header + '\n\n' : ''}${opts}${body}\n\n#eval IO.println "${sentinel}"\n${axiomChecks}\n`;

  const tmpPath = path.join(LEAN_PROJECT, `.verify_${crypto.randomBytes(6).toString('hex')}.lean`);
  fs.writeFileSync(tmpPath, wrapper, 'utf8');

  let proc;
  try {
    const useLake = Boolean(lakeExe) && fs.existsSync(path.join(LEAN_PROJECT, '.lake'));
    const leanFlags = ['-Dlinter.unusedVariables=true', '-DwarningAsError=true'];
    const cmd = useLake ? lakeExe! : leanExe;
    const args = useLake ? ['env', 'lean', ...leanFlags, tmpPath] : [...leanFlags, tmpPath];
    proc = spawnSync(cmd, args, {
      cwd: LEAN_PROJECT,
      encoding: 'utf8',
      env,
      timeout: 120_000
    });
  } finally {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup errors
    }
  }

  const out = `${proc.stdout ?? ''}\n${proc.stderr ?? ''}`.trim();
  if (proc.status !== 0) {
    throw new Error(`Lean 4 verification failed for ${path.basename(leanPath)}:\n${out}`);
  }

  const sentinelIdx = out.lastIndexOf(sentinel);
  if (sentinelIdx === -1) {
    throw new Error(`Missing verification sentinel in Lean output for ${path.basename(leanPath)}:\n${out}`);
  }
  const axiomSection = out.slice(sentinelIdx + sentinel.length);

  let primaryAxioms: string[] = [];
  for (const thm of theorems) {
    let axioms: string[] = [];
    if (axiomSection.includes(`'${thm}' does not depend on any axioms`)) {
      axioms = [];
    } else {
      const m = new RegExp(`'${escapeRegExp(thm)}'\\s+depends on axioms:\\s*\\[([^\\]]*)\\]`).exec(
        axiomSection
      );
      if (!m) {
        throw new Error(`Could not parse \`#print axioms ${thm}\` output:\n${axiomSection}`);
      }
      axioms = m[1]
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
    }
    const disallowed = axioms.filter((a) => !ALLOWED_AXIOMS.has(a)).sort();
    if (disallowed.length > 0) {
      throw new Error(`Disallowed axioms in ${thm}: ${JSON.stringify(disallowed)}`);
    }
    if (thm === primaryThm) primaryAxioms = axioms;
  }

  return {
    engine,
    theoremName: primaryThm,
    axioms: primaryAxioms,
    leanSource: source.trim(),
    verifiedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  };
}

function attachReceipt(jsonPath: string, itemId: string, receipt: LeanReceipt): void {
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as Record<string, unknown>;
  const key = 'exercises' in data ? 'exercises' : 'bosses';
  const items = Array.isArray(data[key]) ? (data[key] as Array<Record<string, unknown>>) : [];
  const target = items.find((x) => x.id === itemId);
  if (!target) {
    throw new Error(`Item id '${itemId}' not found in ${jsonPath}`);
  }
  target.verification = receipt;
  const tmpPath = path.join(path.dirname(jsonPath), `.attach_${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpPath, jsonPath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

function checkStaticLeanGates(label: string, source: string, errors: string[]): void {
  const stripped = stripLeanComments(source);
  for (const [patLabel, pat] of BANNED_PATTERNS) {
    if (pat.test(stripped)) {
      errors.push(`${label}: contains banned construct (${patLabel})`);
    }
  }
}

function checkReceipts(): number {
  const errors: string[] = [];
  let checked = 0;
  const referenced = new Set<string>();
  const resolvedGen = path.resolve(GENERATED_DIR);
  const contentDir = path.join(ROOT, 'content');

  const jsonSources: Array<[string, 'exercises' | 'bosses']> = [];
  if (fs.existsSync(contentDir)) {
    for (const courseEntry of fs.readdirSync(contentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!courseEntry.isDirectory()) continue;
      const exDir = path.join(contentDir, courseEntry.name, 'exercises');
      if (fs.existsSync(exDir)) {
        for (const f of fs.readdirSync(exDir).filter((n) => n.endsWith('.json')).sort()) {
          jsonSources.push([path.join(exDir, f), 'exercises']);
        }
      }
      const bossFile = path.join(contentDir, courseEntry.name, 'bosses.json');
      if (fs.existsSync(bossFile)) {
        jsonSources.push([bossFile, 'bosses']);
      }
    }
  }

  for (const [jsonFile, listKey] of jsonSources) {
    const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8')) as Record<string, unknown>;
    const items = Array.isArray(data[listKey]) ? (data[listKey] as Array<Record<string, unknown>>) : [];
    for (const item of items) {
      const ver = item.verification as Record<string, unknown> | undefined;
      if (!ver || typeof ver !== 'object') continue;
      checked += 1;
      const itemId = String(item.id ?? '<missing>');
      const relLabel = `${path.relative(ROOT, jsonFile)}#${itemId}`;

      if (!/^[A-Za-z0-9_-]+$/.test(itemId)) {
        errors.push(`${relLabel}: unsafe item id for Lean receipt filename`);
        continue;
      }

      const leanFile = path.resolve(GENERATED_DIR, `${itemId}.lean`);
      if (!leanFile.startsWith(resolvedGen + path.sep)) {
        errors.push(`${relLabel}: resolved Lean path escapes Generated/`);
        continue;
      }
      referenced.add(leanFile);

      if (!fs.existsSync(leanFile)) {
        errors.push(`${relLabel}: missing ${path.relative(ROOT, leanFile)}`);
        continue;
      }

      const diskSrc = fs.readFileSync(leanFile, 'utf8').replace(/\r\n/g, '\n').trim();
      const jsonSrc = String(ver.leanSource ?? '').replace(/\r\n/g, '\n').trim();
      if (diskSrc !== jsonSrc) {
        errors.push(`${relLabel}: verification.leanSource drifted from ${path.basename(leanFile)}`);
      }

      const thmName = String(ver.theoremName ?? '');
      if (!VALID_THM_RE.test(thmName)) {
        errors.push(`${relLabel}: invalid verification.theoremName '${thmName}'`);
      } else {
        const declared = detectTheoremNames(stripLeanComments(diskSrc));
        if (declared.length > 0 && !declared.includes(thmName)) {
          errors.push(`${relLabel}: verification.theoremName '${thmName}' not declared in ${path.basename(leanFile)} (found: ${declared.join(', ')})`);
        }
      }
      if (typeof ver.engine !== 'string' || !ver.engine.trim()) {
        errors.push(`${relLabel}: missing/empty verification.engine`);
      }
      if (typeof ver.verifiedAt !== 'string' || !ver.verifiedAt.trim()) {
        errors.push(`${relLabel}: missing/empty verification.verifiedAt`);
      }

      const axioms = ver.axioms;
      if (!Array.isArray(axioms) || !axioms.every((a) => ALLOWED_AXIOMS.has(String(a)))) {
        errors.push(`${relLabel}: disallowed verification.axioms ${JSON.stringify(axioms)}`);
      }

      checkStaticLeanGates(relLabel, diskSrc, errors);
    }
  }

  if (fs.existsSync(GENERATED_DIR)) {
    for (const name of fs.readdirSync(GENERATED_DIR).filter((n) => n.endsWith('.lean')).sort()) {
      const full = path.resolve(GENERATED_DIR, name);
      if (!referenced.has(full)) {
        errors.push(`${path.relative(ROOT, full)}: orphaned Lean file not attached to any exercise or boss receipt`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`[FAIL] ${errors.length} Lean receipt error(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    return 1;
  }
  console.log(`[OK] Checked ${checked} embedded Lean receipt(s) against Generated/*.lean with 0 drift`);
  return 0;
}

function main(): number {
  const argv = process.argv.slice(2);
  let fileArg: string | null = null;
  let theoremArg: string | undefined;
  let attachArg: string | null = null;
  let idArg: string | null = null;
  let doCheckAll = false;
  let doCheckReceipts = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file' && i + 1 < argv.length) fileArg = argv[++i];
    else if (a === '--theorem' && i + 1 < argv.length) theoremArg = argv[++i];
    else if (a === '--attach' && i + 1 < argv.length) attachArg = argv[++i];
    else if (a === '--id' && i + 1 < argv.length) idArg = argv[++i];
    else if (a === '--check-all') doCheckAll = true;
    else if (a === '--check-receipts') doCheckReceipts = true;
    else if (a === '-h' || a === '--help') {
      console.log('Usage: node factory/verify_lean.ts [--file <lean> [--theorem <name>] [--attach <json> --id <id>]] [--check-all] [--check-receipts]');
      return 0;
    } else {
      console.error(`Unknown argument: ${a}`);
      return 2;
    }
  }

  let exitCode = 0;
  if (doCheckReceipts) {
    const rc = checkReceipts();
    if (rc !== 0) exitCode = rc;
    if (!doCheckAll && !fileArg) return exitCode;
  }

  if (doCheckAll) {
    const files = fs.existsSync(GENERATED_DIR)
      ? fs.readdirSync(GENERATED_DIR).filter((n) => n.endsWith('.lean')).sort().map((n) => path.join(GENERATED_DIR, n))
      : [];
    if (files.length === 0) {
      console.log('[OK] No .lean files in factory/lean_project/Generated/ yet');
      return exitCode;
    }
    const failures: string[] = [];
    for (const p of files) {
      try {
        const r = verifyLeanFile(p);
        console.log(`[OK] ${path.basename(p)}: ${r.theoremName} (axioms=${r.axioms.length > 0 ? r.axioms.join(', ') : 'none'}, ${r.engine})`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failures.push(`${path.basename(p)}: ${msg}`);
        console.error(`[FAIL] ${path.basename(p)}: ${msg}`);
      }
    }
    if (failures.length > 0) {
      console.error(`\n[FAIL] ${failures.length}/${files.length} Lean proof(s) failed verification.`);
      return 1;
    }
    return exitCode;
  }

  if (!fileArg) {
    console.error('Provide --file, --check-all, or --check-receipts');
    return 2;
  }

  const receipt = verifyLeanFile(path.resolve(fileArg), theoremArg);
  console.log(
    `[OK] Verified ${receipt.theoremName} (${receipt.engine}, axioms=${receipt.axioms.length > 0 ? receipt.axioms.join(', ') : 'none'})`
  );
  if (attachArg) {
    if (!idArg) {
      console.error('--attach requires --id');
      return 2;
    }
    attachReceipt(path.resolve(attachArg), idArg, receipt);
    console.log(`[OK] Attached Lean receipt to ${attachArg}#${idArg}`);
  }
  return exitCode;
}

process.exit(main());
