---
trigger: glob
globs: "tools/**, factory/*.ts, tests/**, .agents/hooks/**, src/data/courseAssembly.ts, src/data/progressionRules.ts, src/data/prerequisiteDiagnostics.ts, src/data/todaySessionPlanner.ts"
description: "Node.js 22 native TypeScript type-stripping constraints and browser/CLI single-source-of-truth module rules."
---

# Node.js 22 Native TypeScript & Shared Engine Rules

- **Node 22 Type-Stripping Compatibility (mandatory for all CLI & shared files):**
  - Never use TypeScript runtime-emitting syntax: no `enum`, no `namespace`, and no constructor parameter properties (`constructor(private x: number)`).
  - Always use `import type` (or inline `type` specifiers) for type-only imports.
  - Always include explicit `.ts` extensions on relative imports (`import { foo } from './bar.ts'`).
  - Keep CLI/validator/hook/MCP scripts zero-dependency beyond Node 22 built-ins (`node:*`) and already-installed packages (`katex` in `tools/validate/checks.ts`).
- **Single-Source-of-Truth Shared Engines (`src/data/`):**
  - Keep `courseAssembly.ts`, `progressionRules.ts`, `prerequisiteDiagnostics.ts`, and `todaySessionPlanner.ts` 100% pure (zero DOM, `window`, `localStorage`, or Node `fs` imports) so both Vite/browser code and Node 22 CLI/MCP tools share identical logic.
  - Keep Lean static security gates centralized in `tools/validate/leanGates.ts` — consumed by `factory/verify_lean.ts`, `tools/validate/checks.ts`, and `.agents/hooks/guard.ts`.
- **Verification:**
  - After editing files in this scope, run `tools\npm.cmd run typecheck:tools`, `tools\npm.cmd run lint`, and `tools\npm.cmd run test:validate` (plus `tools\npm.cmd run test:mcp` for `tools/mcp/**` or shared planners).
