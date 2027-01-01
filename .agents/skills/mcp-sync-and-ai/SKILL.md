---
name: mcp-sync-and-ai
description: >-
  Modify or audit Trivial's Local MCP Companion (tools/companion.ts,
  tools/mcp-server.ts, tools/mcp-config.ts, tools/mcp/), conflict-safe GitHub
  BYOS Auto-Sync (src/utils/sync/, src/hooks/useGitHubAutoSync.ts), Subscription
  AI Handoff & rubric parsing (src/utils/ai/, src/utils/rubric.ts), or shared
  browser/Node progression and study planners (src/data/). Activate whenever
  working on MCP, companion, cloud sync, progress merging, or AI handoff.
---

# Local MCP Companion, GitHub BYOS Sync & Subscription AI Runbook

All three subsystems run strictly zero-backend (client-side + optional loopback Node 22 companion) and share pure logic between the browser and Node 22 CLI via `src/data/`.

## 1. Shared Single-Source-of-Truth Engines (`src/data/`)

Keep these modules 100% pure (no DOM, `localStorage`, or Node `fs` imports) and Node 22 type-stripping compatible (`import type`, explicit `.ts` relative extensions, no `enum`/`namespace`/parameter properties):

- `src/data/courseAssembly.ts` — canonical `de` + overlay merger & `CourseData` assembler.
- `src/data/progressionRules.ts` — stage unlocking, semester-week filtering (`1..14`), and SRS due predicates.
- `src/data/prerequisiteDiagnostics.ts` — 3-level recipe DAG prerequisite diagnostics (browser AI/Coach + MCP).
- `src/data/todaySessionPlanner.ts` — 4-phase adaptive Today's Session planner (browser Study Coach + MCP `get_today_session`).

## 2. Local Companion & Dual-Transport `trivial-mcp`

Files: `tools/companion.ts`, `tools/mcp-server.ts`, `tools/mcp-config.ts`, `tools/mcp/{core,curriculum,store}.ts`.

- **Transports:** Streamable HTTP JSON-RPC 2.0 at `http://127.0.0.1:4177/mcp` (`npm run companion`) and standalone stdio (`npm run mcp`). Client config generator: `npm run mcp:config`.
- **5 MCP Tools (`MCP_TOOL_DEFINITIONS` in `tools/mcp/core.ts`):**
  1. `get_live_context` — active course/view/exercise/card/boss, proof draft, handwritten proof image path, prerequisites.
  2. `get_progress_summary` — chapter mastery breakdown, XP, semester week, due SRS count, ranked Misconception Ledger.
  3. `get_curriculum_item` — lookup any card, exercise (with rubric & Lean receipt), or boss by exact ID or search.
  4. `get_today_session` — prioritized offline queue via shared `src/data/todaySessionPlanner.ts`.
  5. `submit_proof_feedback` — **staged-only** critique + validated `criteriaIds`/`mistakeIds`/`suggestedRating` pushed to `ProofWorkspace` for explicit student review (never silently mutates mastery/XP).
- **Mandatory Security Boundaries:**
  - Bind strictly to `127.0.0.1` (never `0.0.0.0`).
  - Keep strict loopback `Host` validation (`isAllowedHost`) against DNS rebinding.
  - Keep strict `isAllowedOrigin` allowlist (`localhost`/`127.0.0.1`/`[::1]`, `https://<owner>.github.io` intentionally allowed by default for zero-config fork UX with opt-in `TRIVIAL_ALLOWED_GITHUB_OWNERS` pinning, optional `TRIVIAL_ALLOWED_ORIGINS`) and Chromium Private Network Access (PNA) headers.
  - Verify tokens with `crypto.timingSafeEqual` over SHA-256 digests (`~/.trivial/companion-token`) and keep `(remoteAddress, origin)`-scoped sliding-window auth rate limits with bounded bucket maps.
  - Keep strict payload/image caps (`MAX_BODY_BYTES`, `HARD_ABORT_BODY_BYTES`, `MAX_IMAGE_BYTES`) and atomic temp-file writes to `~/.trivial/live-state.json` and `live-proof.{png,jpg,webp}`.

## 3. Conflict-Safe GitHub BYOS Auto-Sync & Progress State

Files: `src/utils/sync/{githubRepoSync,githubAutoSyncRunner,progressMerge,syncSettingsHelpers}.ts`, `src/hooks/useGitHubAutoSync.ts`, `src/utils/progress.ts`.

- **Deterministic Merge (`mergeCourseProgress` in `progressMerge.ts`):**
  - Must stay **commutative** (`merge(a, b) == merge(b, a)`), **idempotent** (`merge(a, a) == a`), and preserve all `sanitizeCourseProgress` invariants.
  - Must honor `resetAt` tombstones, `localeUpdatedAt` recency, and forward-compatible `unknownCourses` preservation across app versions.
- **Auto-Sync Runner (`githubAutoSyncRunner.ts`):**
  - Zero-quota boot/tab-return pull using `If-None-Match` / HTTP `304`.
  - 20s debounced / 90s max-wait push + hide/reconnect flush.
  - Queued concurrent sync coalescing, mid-flight edit re-verification, and automatic HTTP `409` pull-merge-retry.
- **Storage & Migration Safety:**
  - Preserve backward-compatible `CourseProgressState` migration (`v1–v3 -> v4`).
  - Never transmit user PATs anywhere except GitHub's API or write them into exported backups/logs.

## 4. Subscription AI Handoff & Rubric Grading Safety

Files: `src/utils/ai/subscriptionHandoff.ts`, `src/utils/ai/aiPrompts.ts`, `src/utils/rubric.ts`, `src/components/ai/SubscriptionHandoffPanel.tsx`.

- Keep `buildRubricContractInstructions()` and parser aligned on the trailing fenced `trivial-rubric` JSON contract (`criteriaIds`, `mistakeIds`, `suggestedRating`).
- Always filter parsed IDs against the active exercise's rubric and preserve downward-only SM-2 overrides from fatal rubric mistakes and `SoftEffortGate` honest bypass caps.

## 5. Mandatory Verification Steps

```powershell
tools\npm.cmd run test:mcp
tools\npm.cmd test
tools\npm.cmd run typecheck
tools\npm.cmd run typecheck:tools
tools\npm.cmd run lint
```
