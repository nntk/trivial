/**
 * Node.js 22 regression tests for `.agents/hooks/guard.ts` Antigravity PreToolUse guardrails.
 *
 * Usage:
 *   npm run test:hooks
 *   node tests/hooks.test.ts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { evaluateHookEvent, splitCommandSegments } from '../.agents/hooks/guard.ts';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'trivial_hooks_test_'));

try {
  // Seed minimal fixture files inside tmpRoot
  fs.mkdirSync(path.join(tmpRoot, 'content', 'analysis1', 'exercises'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'content', 'analysis1', 'locales', 'en', 'exercises'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'content', 'linalg1', 'stages'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'factory', 'lean_project', 'Generated'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'src', 'public'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'src', 'i18n'), { recursive: true });

  const exPath = path.join(tmpRoot, 'content', 'analysis1', 'exercises', '01-ch1.json');
  fs.writeFileSync(
    exPath,
    JSON.stringify(
      {
        exercises: [
          {
            id: 'ana_ex_1_1',
            title: { de: 'Beispiel' },
            verification: {
              engine: 'lean-4.16.0 + mathlib4',
              theoremName: 'ana_ex_1_1',
              axioms: ['propext'],
              leanSource: 'theorem ana_ex_1_1 : 1 = 1 := rfl',
              verifiedAt: '2026-01-01T00:00:00Z'
            }
          }
        ]
      },
      null,
      2
    ),
    'utf8'
  );

  const swPath = path.join(tmpRoot, 'src', 'public', 'sw.js');
  fs.writeFileSync(
    swPath,
    'const A = "__TRIVIAL_BUILD_HASH__"; const B = __TRIVIAL_PRECACHE_URLS__; const C = __TRIVIAL_VALID_ASSETS__;\n',
    'utf8'
  );

  // 1. Protected build/toolchain/secret paths are denied
  for (const badPath of [
    'dist/index.html',
    '.tools/node/node.exe',
    'factory/lean_project/.lake/packages/mathlib/foo.lean',
    'node_modules/react/index.js',
    '.env.local'
  ]) {
    const res = evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: { name: 'write_file', args: { Path: badPath, Content: 'x' } }
      },
      tmpRoot
    );
    assert.equal(res.decision, 'deny', `Must deny editing ${badPath}`);
  }
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: { name: 'write_file', args: { Path: '.env.example', Content: 'FOO=bar' } }
      },
      tmpRoot
    ).decision,
    'allow',
    '.env.example must be allowed'
  );

  // 2. Swiss German Eszett ban in content/ and src/i18n/
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: { Path: 'src/i18n/de.json', Content: '{"hello": "heißt"}' }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Must block ß in src/i18n/de.json'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: { Path: 'src/i18n/de.json', Content: '{"hello": "heisst"}' }
        }
      },
      tmpRoot
    ).decision,
    'allow',
    'Swiss German ss must be allowed'
  );

  // 3. Canonical DE-only purity in content/<course>/ (outside locales/)
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'content/analysis1/course.json',
            Content: JSON.stringify({ title: { de: 'Analysis 1', en: 'Analysis 1' } })
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Must block inline non-DE locale in canonical course.json'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'content/analysis1/locales/en/exercises/01-ch1.json',
            Content: JSON.stringify({ exercises: { ana_ex_1_1: { title: 'Example' } } })
          }
        }
      },
      tmpRoot
    ).decision,
    'allow',
    'Locale overlays under locales/en/ must be allowed'
  );

  // 4. Hand-editing verification.leanSource is blocked; editing unrelated fields next to it is allowed
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'edit_file',
          args: {
            Path: 'content/analysis1/exercises/01-ch1.json',
            Target: '"title": {\n        "de": "Beispiel"\n      }',
            Replacement: '"title": {\n        "de": "Neues Beispiel"\n      }'
          }
        }
      },
      tmpRoot
    ).decision,
    'allow',
    'Editing DE title next to verification receipt must be allowed'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'edit_file',
          args: {
            Path: 'content/analysis1/exercises/01-ch1.json',
            Target: '"leanSource": "theorem ana_ex_1_1 : 1 = 1 := rfl"',
            Replacement: '"leanSource": "theorem ana_ex_1_1 : 2 = 2 := rfl"'
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Hand-editing verification.leanSource must be denied'
  );

  // 5. Lean 4 static gates on factory/lean_project/Generated/*.lean
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'factory/lean_project/Generated/ana_ex_1_1.lean',
            Content: 'theorem ana_ex_1_1 : 1 = 1 := by sorry\n'
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Must block sorry in Generated/*.lean'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'factory/lean_project/Generated/ana_ex_1_1.lean',
            Content: '-- no sorry here\ntheorem ana_ex_1_1 : 1 = 1 := by rfl\n'
          }
        }
      },
      tmpRoot
    ).decision,
    'allow',
    'Valid Lean proof (even with comment mentioning sorry) must be allowed'
  );

  // 6. Course professor notation bans
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'content/analysis1/locales/en/exercises/01-ch1.json',
            Content: JSON.stringify({ exercises: { ana_ex_1_1: { title: 'Use $\\ln(x)$' } } })
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Must block \\ln in analysis1'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'content/linalg1/stages/01-ch1.json',
            Content: JSON.stringify({ label: { de: 'Matrix $A^T$ über $\\mathbb{K}$' } })
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Must block A^T / \\mathbb{K} in linalg1'
  );

  // 7. Service Worker build-stamp placeholder protection
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'edit_file',
          args: {
            Path: 'src/public/sw.js',
            Target: 'const C = __TRIVIAL_VALID_ASSETS__;',
            Replacement: 'const C = [];'
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Must block removing __TRIVIAL_VALID_ASSETS__ from sw.js'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'edit_file',
          args: {
            Path: 'src/public/sw.js',
            Target: 'const A = "__TRIVIAL_BUILD_HASH__";',
            Replacement: 'const A = "trivial-pwa-__TRIVIAL_BUILD_HASH__";'
          }
        }
      },
      tmpRoot
    ).decision,
    'allow',
    'Editing sw.js while keeping all 3 placeholders must be allowed'
  );

  // 8. run_command destructive guardrails (with zero false positives on quoted commit messages)
  assert.deepEqual(splitCommandSegments('git commit -m "guard against git reset --hard && rm -rf .lake"'), [
    ['git', 'commit', '-m', 'guard against git reset --hard && rm -rf .lake']
  ]);
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git commit -m "guard against git reset --hard and rm -rf .lake"' }
      }
    }).decision,
    'allow',
    'Quoted commit message mentioning destructive commands must be allowed'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'Remove-Item -Recurse -Force factory/lean_project/.lake' }
      }
    }).decision,
    'deny',
    'Must deny deleting .lake cache'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git clean -fdx' }
      }
    }).decision,
    'deny',
    'Must deny git clean -fdx (wipes .tools and .lake)'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git reset --hard HEAD~1' }
      }
    }).decision,
    'force_ask',
    'Must force_ask on git reset --hard'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git push --force origin main' }
      }
    }).decision,
    'force_ask',
    'Must force_ask on git push --force'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'tools\\npm.cmd run test' }
      }
    }).decision,
    'allow',
    'Normal npm test command must be allowed'
  );

  // 9. CRLF line-ending edits must still run full JSON/DE-only/verification checks
  const crlfExPath = path.join(tmpRoot, 'content', 'analysis1', 'exercises', '02-ch2.json');
  fs.writeFileSync(
    crlfExPath,
    '{\r\n  "exercises": [\r\n    {\r\n      "id": "ana_ex_2_1",\r\n      "title": {\r\n        "de": "Alt"\r\n      }\r\n    }\r\n  ]\r\n}\r\n',
    'utf8'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'edit_file',
          args: {
            Path: 'content/analysis1/exercises/02-ch2.json',
            Target: '"title": {\n        "de": "Alt"\n      }',
            Replacement: '"title": {\n        "de": "Alt",\n        "en": "Old"\n      }'
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'CRLF file edit injecting inline non-DE key must be denied'
  );

  // 10. Subdirectory cwd resolves relative paths against repoRoot
  assert.equal(
    evaluateHookEvent(
      {
        cwd: path.join(tmpRoot, 'content', 'analysis1'),
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'course.json',
            Content: JSON.stringify({ title: { de: 'A', en: 'A' } })
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Subdirectory cwd relative path must still trigger canonical DE-only guardrail'
  );

  // 11. Deleting verification or mutating verification.axioms must be denied
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'edit_file',
          args: {
            Path: 'content/analysis1/exercises/01-ch1.json',
            Target: '"axioms": [\n          "propext"\n        ]',
            Replacement: '"axioms": [\n          "propext",\n          "sorryAx"\n        ]'
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Hand-editing verification.axioms must be denied'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'write_file',
          args: {
            Path: 'content/analysis1/exercises/01-ch1.json',
            Content: JSON.stringify({
              exercises: [{ id: 'ana_ex_1_1', title: { de: 'Beispiel' } }]
            })
          }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Deleting verification receipt must be denied'
  );

  // 12. Hardened shell command checks
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'run_command',
          args: { CommandLine: `rm -rf "${path.join(tmpRoot, '.tools')}"` }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Absolute delete path to .tools must be denied'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'run_command',
          args: { CommandLine: 'Remove-Item -Recurse factory/lean_project/.lake/packages' }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Deleting .lake/packages subpath must be denied'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'run_command',
          args: { CommandLine: 'powershell -Command "Remove-Item -Recurse .tools"' }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'Nested powershell -Command deleting .tools must be denied'
  );
  assert.equal(
    evaluateHookEvent(
      {
        workspacePaths: [tmpRoot],
        toolCall: {
          name: 'run_command',
          args: { CommandLine: 'Remove-Item dist,.tools' }
        }
      },
      tmpRoot
    ).decision,
    'deny',
    'PowerShell comma-separated Remove-Item targeting .tools must be denied'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git clean -n --exclude=foo' }
      }
    }).decision,
    'allow',
    'git clean -n --exclude=foo must NOT false-positive on -x'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git checkout .' }
      }
    }).decision,
    'force_ask',
    'git checkout . (without --) must force_ask'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git push origin +main' }
      }
    }).decision,
    'force_ask',
    'git push origin +main force refspec must force_ask'
  );
  assert.equal(
    evaluateHookEvent({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git push -uf origin main' }
      }
    }).decision,
    'force_ask',
    'git push -uf combined short flag must force_ask'
  );

  console.log('[PASS] Antigravity PreToolUse guardrail hook regression tests verified!');
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
