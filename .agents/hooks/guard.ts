/**
 * Antigravity PreToolUse guardrail hook for Trivial.
 *
 * Enforces deterministic project invariants before edits or shell commands run:
 *  - Blocks direct edits to generated/vendored/toolchain paths (dist/, .tools/, .lake/, node_modules/, .env*)
 *  - Blocks Swiss German Eszett (`ß` / `ẞ`) in content/ and src/i18n/
 *  - Enforces canonical DE-only purity in content/<course>/*.json (outside locales/)
 *  - Blocks manual edits to verification.leanSource (must go through factory/verify_lean.ts --attach)
 *  - Enforces Lean 4 static security gates on factory/lean_project/Generated/*.lean
 *  - Enforces course-specific professor notation bans on changed strings in analysis1 & linalg1
 *  - Protects required Vite build-stamp placeholders in src/public/sw.js
 *  - Blocks catastrophic deletions (.tools, .lake, .git, content/, src/, git clean -x)
 *  - Requires explicit confirmation (`force_ask`) for destructive git operations
 *
 * Protocol: reads camelCase JSON event from stdin, emits strict camelCase JSON decision on stdout.
 * Runs natively on Node.js 22 with zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findInlineNonDeLocales } from '../../tools/content-fs.ts';
import { findBannedLeanConstructs } from '../../tools/validate/leanGates.ts';

export interface HookToolCall {
  id?: string;
  name?: string;
  args?: Record<string, unknown>;
}

export interface PreToolUseEvent {
  hookEventName?: string;
  cwd?: string;
  workspacePaths?: string[];
  toolCall?: HookToolCall;
}

export interface PreToolUseDecision {
  decision: 'allow' | 'deny' | 'ask' | 'force_ask';
  reason?: string;
}

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const REQUIRED_SW_PLACEHOLDERS = [
  '__TRIVIAL_BUILD_HASH__',
  '__TRIVIAL_PRECACHE_URLS__',
  '__TRIVIAL_VALID_ASSETS__'
] as const;

const ANALYSIS1_BANS: ReadonlyArray<[string, RegExp]> = [
  ['\\ln (Schlein notation uses \\log)', /\\ln\b/],
  ['Bild (Schlein notation uses \\operatorname{Ran})', /\\(?:operatorname|mathrm)\{Bild\}/]
];

const LINALG1_BANS: ReadonlyArray<[string, RegExp]> = [
  ['\\mathbb{K} (Kresch notation uses plain K)', /\\mathbb\{K\}/],
  ['\\dim_K (Kresch notation uses \\dim(V))', /\\dim_\{?K\}?/],
  ['Bild (Kresch notation uses \\operatorname{im})', /\\(?:operatorname|mathrm)\{Bild\}/],
  ['Rang (Kresch notation uses \\operatorname{rk})', /\\(?:operatorname|mathrm)\{Rang\}/],
  ['A^T / A^\\top (Kresch notation uses A^t)', /\^\{?(?:T|\\top)\}?/],
  ['I_n (Kresch notation uses E_n)', /(?<![A-Za-z])I_\{?(?:[nmk]|[1-9]\d*)\}?/]
];

function allow(): PreToolUseDecision {
  return { decision: 'allow' };
}

function deny(reason: string): PreToolUseDecision {
  return { decision: 'deny', reason };
}

function forceAsk(reason: string): PreToolUseDecision {
  return { decision: 'force_ask', reason };
}

function normalizeRelPath(rawPath: string, rootDir: string): string | null {
  if (!rawPath) return null;
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.isAbsolute(rawPath)
    ? path.resolve(rawPath)
    : path.resolve(resolvedRoot, rawPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.replace(/\\/g, '/');
}

interface ExtractedEdit {
  target: string;
  replacement: string;
}

function extractFileEditInfo(toolName: string, args: Record<string, unknown>): {
  rawPath: string;
  isWrite: boolean;
  append: boolean;
  content: string;
  edits: ExtractedEdit[];
} | null {
  const rawPath =
    (typeof args.Path === 'string' && args.Path) ||
    (typeof args.path === 'string' && args.path) ||
    (typeof args.TargetFile === 'string' && args.TargetFile) ||
    '';
  if (!rawPath) return null;

  if (toolName === 'write_file' || toolName === 'write_to_file') {
    const content =
      (typeof args.Content === 'string' && args.Content) ||
      (typeof args.CodeContent === 'string' && args.CodeContent) ||
      '';
    return {
      rawPath,
      isWrite: true,
      append: Boolean(args.Append),
      content,
      edits: []
    };
  }

  const edits: ExtractedEdit[] = [];
  if (typeof args.Target === 'string' && typeof args.Replacement === 'string') {
    edits.push({ target: args.Target, replacement: args.Replacement });
  }
  if (typeof args.TargetContent === 'string' && typeof args.ReplacementContent === 'string') {
    edits.push({ target: args.TargetContent, replacement: args.ReplacementContent });
  }
  if (Array.isArray(args.Edits)) {
    for (const item of args.Edits) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as Record<string, unknown>).Target === 'string' &&
        typeof (item as Record<string, unknown>).Replacement === 'string'
      ) {
        edits.push({
          target: (item as Record<string, unknown>).Target as string,
          replacement: (item as Record<string, unknown>).Replacement as string
        });
      }
    }
  }
  if (Array.isArray(args.ReplacementChunks)) {
    for (const item of args.ReplacementChunks) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as Record<string, unknown>).TargetContent === 'string' &&
        typeof (item as Record<string, unknown>).ReplacementContent === 'string'
      ) {
        edits.push({
          target: (item as Record<string, unknown>).TargetContent as string,
          replacement: (item as Record<string, unknown>).ReplacementContent as string
        });
      }
    }
  }

  return {
    rawPath,
    isWrite: false,
    append: false,
    content: '',
    edits
  };
}

function simulateResultingContent(
  absPath: string,
  info: { isWrite: boolean; append: boolean; content: string; edits: ExtractedEdit[] }
): { before: string | null; after: string | null } {
  let before: string | null = null;
  try {
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      before = fs.readFileSync(absPath, 'utf8');
    }
  } catch {
    before = null;
  }

  if (info.isWrite) {
    return {
      before,
      after: info.append && before !== null ? before + info.content : info.content
    };
  }

  if (before === null) {
    return { before: null, after: null };
  }

  let current = before;
  for (const edit of info.edits) {
    if (!edit.target || !current.includes(edit.target)) {
      return { before, after: null };
    }
    current = current.split(edit.target).join(edit.replacement);
  }
  return { before, after: current };
}

function collectAddedText(info: {
  isWrite: boolean;
  content: string;
  edits: ExtractedEdit[];
}): string {
  if (info.isWrite) return info.content;
  const addedLines: string[] = [];
  for (const edit of info.edits) {
    const targetLineSet = new Set(edit.target.split(/\r?\n/));
    for (const line of edit.replacement.split(/\r?\n/)) {
      if (!targetLineSet.has(line)) {
        addedLines.push(line);
      }
    }
  }
  return addedLines.join('\n');
}

function collectStringLeaves(obj: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> {
  if (typeof obj === 'string') {
    out.set(prefix, obj);
  } else if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      collectStringLeaves(obj[i], `${prefix}[${i}]`, out);
    }
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      collectStringLeaves(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

function extractLeanSourcesById(parsed: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  const rec = parsed as Record<string, unknown>;
  for (const listKey of ['exercises', 'bosses'] as const) {
    const items = rec[listKey];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const itemRec = item as Record<string, unknown>;
      const id = typeof itemRec.id === 'string' ? itemRec.id : '';
      const ver = itemRec.verification;
      if (id && ver && typeof ver === 'object' && !Array.isArray(ver)) {
        const src = (ver as Record<string, unknown>).leanSource;
        if (typeof src === 'string') {
          out.set(id, src);
        }
      }
    }
  }
  return out;
}

function checkProtectedPaths(relLower: string): PreToolUseDecision | null {
  if (relLower === 'dist' || relLower.startsWith('dist/')) {
    return deny(
      'Never edit `dist/` directly (gitignored build output). Edit `src/` or `content/` and run `tools\\npm.cmd run build`.'
    );
  }
  if (relLower === '.tools' || relLower.startsWith('.tools/')) {
    return deny('Never edit `.tools/` (gitignored portable Node.js 22 and Lean 4 toolchains).');
  }
  if (relLower === 'factory/lean_project/.lake' || relLower.startsWith('factory/lean_project/.lake/')) {
    return deny('Never edit `factory/lean_project/.lake/` (vendored offline Mathlib4 build cache).');
  }
  if (relLower === 'node_modules' || relLower.startsWith('node_modules/')) {
    return deny('Never edit `node_modules/` directly.');
  }
  const baseName = path.posix.basename(relLower);
  if (
    (baseName === '.env' || baseName.startsWith('.env.')) &&
    baseName !== '.env.example' &&
    baseName !== '.env.template'
  ) {
    return deny(`Editing secret environment file \`${relLower}\` is blocked by workspace guardrail.`);
  }
  return null;
}

function checkCourseNotation(
  relLower: string,
  changedStrings: Array<[string, string]>
): PreToolUseDecision | null {
  const bans = relLower.startsWith('content/analysis1/')
    ? ANALYSIS1_BANS
    : relLower.startsWith('content/linalg1/')
      ? LINALG1_BANS
      : null;
  if (!bans) return null;

  for (const [fieldPath, val] of changedStrings) {
    if (/(?:^|\.)leanSource$/.test(fieldPath)) continue;
    for (const [label, pattern] of bans) {
      if (pattern.test(val)) {
        return deny(
          `Course professor notation violation in \`${relLower}\`${fieldPath ? ` (${fieldPath})` : ''}: banned ${label}.`
        );
      }
    }
  }
  return null;
}

function evaluateFileTool(
  toolName: string,
  args: Record<string, unknown>,
  rootDir: string
): PreToolUseDecision {
  const info = extractFileEditInfo(toolName, args);
  if (!info) return allow();

  const rel = normalizeRelPath(info.rawPath, rootDir);
  if (rel === null) return allow();
  const relLower = rel.toLowerCase();

  // 1. Protected build/toolchain/secret paths
  const protectedBlock = checkProtectedPaths(relLower);
  if (protectedBlock) return protectedBlock;

  const absPath = path.isAbsolute(info.rawPath)
    ? path.resolve(info.rawPath)
    : path.resolve(rootDir, info.rawPath);
  const { before, after } = simulateResultingContent(absPath, info);
  const addedText = collectAddedText(info);

  // 2. Service Worker required Vite build-stamp placeholders
  if (relLower === 'src/public/sw.js' && after !== null) {
    const missing = REQUIRED_SW_PLACEHOLDERS.filter((token) => !after.includes(token));
    if (missing.length > 0) {
      return deny(
        `\`src/public/sw.js\` must preserve Vite build-stamp placeholders: missing ${missing.join(', ')}.`
      );
    }
  }

  // 3. Lean 4 static security gates on factory/lean_project/Generated/*.lean
  if (relLower.startsWith('factory/lean_project/generated/') && relLower.endsWith('.lean')) {
    const sourceToCheck = after ?? addedText;
    const banned = findBannedLeanConstructs(sourceToCheck);
    if (banned.length > 0) {
      return deny(
        `Lean 4 static gate rejected \`${rel}\`: banned construct (${banned.join(', ')}).`
      );
    }
  }

  // 4. Content & UI i18n JSON invariants
  const isContentFile = relLower.startsWith('content/');
  const isUiI18nFile = relLower.startsWith('src/i18n/') && relLower.endsWith('.json');
  if (!isContentFile && !isUiI18nFile) {
    return allow();
  }

  // 4a. Swiss German Eszett ban across content/ and src/i18n/
  if (addedText.includes('ß') || addedText.includes('ẞ')) {
    return deny(
      `Swiss German orthography rule: 'ß'/'ẞ' is forbidden in \`${rel}\`. Always use 'ss'/'SS' (e.g. heisst, gleichmässig, Weierstrass).`
    );
  }

  if (!relLower.endsWith('.json')) {
    return allow();
  }

  // Parse before & after JSON when full text is available
  let afterJson: unknown = undefined;
  let beforeJson: unknown = undefined;
  if (after !== null) {
    try {
      afterJson = JSON.parse(after);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return deny(`Invalid JSON syntax in \`${rel}\`: ${msg}`);
    }
  }
  if (before !== null) {
    try {
      beforeJson = JSON.parse(before);
    } catch {
      beforeJson = undefined;
    }
  }

  // 4b. Canonical DE-only purity in content/<course>/*.json (outside locales/)
  const isCanonicalCourseJson =
    /^content\/[^/]+\/(?:course|bosses|counterexamples)\.json$/.test(relLower) ||
    /^content\/[^/]+\/(?:stages|exercises)\/[^/]+\.json$/.test(relLower);

  if (isCanonicalCourseJson && afterJson !== undefined) {
    const inlineIssues = findInlineNonDeLocales(afterJson, rel);
    if (inlineIssues.length > 0) {
      return deny(
        `Canonical DE-only purity violation: ${inlineIssues[0]}. Keep canonical files strictly {"de": "..."} and put translations under content/<course>/locales/{en,fr,it}/.`
      );
    }
  }

  // 4c. Prevent hand-editing verification.leanSource in exercises/*.json or bosses.json
  const isLeanReceiptJson =
    /^content\/[^/]+\/exercises\/[^/]+\.json$/.test(relLower) ||
    /^content\/[^/]+\/bosses\.json$/.test(relLower);

  if (isLeanReceiptJson) {
    if (afterJson !== undefined) {
      const beforeMap = extractLeanSourcesById(beforeJson);
      const afterMap = extractLeanSourcesById(afterJson);
      for (const [id, src] of afterMap.entries()) {
        if (beforeMap.get(id) !== src) {
          return deny(
            `Never hand-edit \`verification.leanSource\` for '${id}' in \`${rel}\`. Edit \`factory/lean_project/Generated/${id}.lean\` and run \`node factory/verify_lean.ts --file factory/lean_project/Generated/${id}.lean --theorem ${id} --attach ${rel} --id ${id}\`.`
          );
        }
      }
    } else if (/"leanSource"\s*:/.test(addedText)) {
      return deny(
        `Never hand-edit \`verification.leanSource\` in \`${rel}\`. Attach verified receipts via \`node factory/verify_lean.ts --attach ...\`.`
      );
    }
  }

  // 4d. Course-specific professor notation bans on changed strings
  if (isContentFile) {
    const changedStrings: Array<[string, string]> = [];
    if (afterJson !== undefined) {
      const beforeLeaves = beforeJson !== undefined ? collectStringLeaves(beforeJson) : new Map<string, string>();
      const afterLeaves = collectStringLeaves(afterJson);
      for (const [k, v] of afterLeaves.entries()) {
        if (beforeLeaves.get(k) !== v) {
          changedStrings.push([k, v]);
        }
      }
    } else {
      changedStrings.push(['', addedText]);
    }

    const notationBlock = checkCourseNotation(relLower, changedStrings);
    if (notationBlock) return notationBlock;
  }

  return allow();
}

/**
 * Splits a shell command line into top-level command segments separated by `;`, `&&`, `||`, `|`, or newlines,
 * respecting single and double quotes so text inside commit messages or quoted strings does not trigger rules.
 */
export function splitCommandSegments(cmdLine: string): string[][] {
  const segments: string[][] = [];
  let tokens: string[] = [];
  let current = '';
  let quote: "'" | '"' | null = null;
  let inToken = false;

  const pushToken = () => {
    if (inToken) {
      tokens.push(current);
      current = '';
      inToken = false;
    }
  };
  const pushSegment = () => {
    pushToken();
    if (tokens.length > 0) {
      segments.push(tokens);
      tokens = [];
    }
  };

  for (let i = 0; i < cmdLine.length; i++) {
    const ch = cmdLine[i];
    const nxt = i + 1 < cmdLine.length ? cmdLine[i + 1] : '';

    if (quote !== null) {
      if (ch === '\\' && quote === '"' && i + 1 < cmdLine.length) {
        current += cmdLine[i + 1];
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
      continue;
    }

    if (ch === ';' || ch === '\n' || ch === '\r') {
      pushSegment();
      continue;
    }
    if ((ch === '&' && nxt === '&') || (ch === '|' && nxt === '|')) {
      pushSegment();
      i += 1;
      continue;
    }
    if (ch === '|') {
      pushSegment();
      continue;
    }
    if (/\s/.test(ch)) {
      pushToken();
      continue;
    }

    current += ch;
    inToken = true;
  }
  pushSegment();
  return segments;
}

function isProtectedDeleteTarget(arg: string): string | null {
  const norm = arg.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '').toLowerCase();
  if (!norm || norm.startsWith('-')) return null;
  if (norm === '.tools' || norm.startsWith('.tools/')) return '.tools/';
  if (norm === '.lake' || norm === 'factory/lean_project/.lake' || norm.endsWith('/.lake')) {
    return 'factory/lean_project/.lake/';
  }
  if (norm === '.git' || norm.startsWith('.git/')) return '.git/';
  if (norm === 'content' || norm === 'src') return `${norm}/`;
  return null;
}

function evaluateRunCommand(args: Record<string, unknown>): PreToolUseDecision {
  const cmdLine =
    (typeof args.CommandLine === 'string' && args.CommandLine) ||
    (typeof args.command === 'string' && args.command) ||
    '';
  if (!cmdLine.trim()) return allow();

  const segments = splitCommandSegments(cmdLine);
  let askReason: string | null = null;

  for (const rawTokens of segments) {
    if (rawTokens.length === 0) continue;
    // Strip leading PowerShell call operator `&`
    const tokens = rawTokens[0] === '&' ? rawTokens.slice(1) : rawTokens;
    if (tokens.length === 0) continue;

    const exe = path.basename(tokens[0]).toLowerCase().replace(/\.(?:exe|cmd|bat)$/, '');
    const rest = tokens.slice(1);

    // 1. Destructive file/directory removal targeting critical workspace directories
    if (
      exe === 'rm' ||
      exe === 'rmdir' ||
      exe === 'rd' ||
      exe === 'del' ||
      exe === 'erase' ||
      exe === 'remove-item' ||
      exe === 'ri'
    ) {
      for (const arg of rest) {
        const hit = isProtectedDeleteTarget(arg);
        if (hit) {
          return deny(
            `Blocked deleting protected workspace directory \`${hit}\` via \`${tokens[0]}\`.`
          );
        }
      }
    }

    // 2. Destructive git operations
    if (exe === 'git') {
      // Skip global git flags like `-C <dir>`, `-c <k=v>`, `--no-pager`
      let idx = 0;
      while (idx < rest.length && rest[idx].startsWith('-')) {
        const flag = rest[idx];
        idx += flag === '-C' || flag === '-c' || flag === '--git-dir' || flag === '--work-tree' ? 2 : 1;
      }
      const sub = (rest[idx] || '').toLowerCase();
      const subArgs = rest.slice(idx + 1);

      if (sub === 'clean') {
        const flags = subArgs.filter((a) => a.startsWith('-')).join(' ');
        if (/-[a-z]*x/i.test(flags)) {
          return deny(
            'Blocked `git clean` with `-x`: it would wipe gitignored `.tools/` (Node 22 + Lean 4) and `factory/lean_project/.lake/` (Mathlib4 cache).'
          );
        }
        if (/-[a-z]*f/i.test(flags) || subArgs.includes('--force')) {
          askReason = 'Destructive `git clean -f` deletes untracked files permanently. Confirm before running.';
        }
      } else if (sub === 'reset' && subArgs.includes('--hard')) {
        askReason = 'Destructive `git reset --hard` discards uncommitted changes. Confirm before running.';
      } else if (
        sub === 'push' &&
        subArgs.some((a) => a === '-f' || a === '--force' || a.startsWith('--force-with-lease'))
      ) {
        askReason = 'Force-pushing (`git push --force`) rewrites remote git history. Confirm before running.';
      } else if (
        (sub === 'checkout' && subArgs.includes('--') && subArgs.includes('.')) ||
        (sub === 'restore' && subArgs.includes('.'))
      ) {
        askReason = `Destructive \`git ${sub}\` discards working-tree edits across the repository. Confirm before running.`;
      } else if (sub === 'branch' && subArgs.includes('-D')) {
        askReason = 'Force-deleting a git branch (`git branch -D`). Confirm before running.';
      }
    }
  }

  return askReason ? forceAsk(askReason) : allow();
}

export function evaluateHookEvent(event: PreToolUseEvent, rootDir = REPO_ROOT): PreToolUseDecision {
  const toolName = event.toolCall?.name ?? '';
  const args = event.toolCall?.args ?? {};
  const effectiveRoot =
    (Array.isArray(event.workspacePaths) && typeof event.workspacePaths[0] === 'string' && event.workspacePaths[0]) ||
    (typeof event.cwd === 'string' && event.cwd) ||
    rootDir;

  if (
    toolName === 'edit_file' ||
    toolName === 'write_file' ||
    toolName === 'write_to_file' ||
    toolName === 'replace_file_content' ||
    toolName === 'multi_replace_file_content'
  ) {
    return evaluateFileTool(toolName, args, effectiveRoot);
  }

  if (toolName === 'run_command') {
    return evaluateRunCommand(args);
  }

  return allow();
}

function main(): void {
  const raw = fs.readFileSync(0, 'utf8').trim();
  if (!raw) {
    process.stdout.write(`${JSON.stringify(allow())}\n`);
    return;
  }
  const event = JSON.parse(raw) as PreToolUseEvent;
  const result = evaluateHookEvent(event, REPO_ROOT);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
