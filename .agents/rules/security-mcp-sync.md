---
trigger: glob
globs: "tools/mcp/**, tools/companion.ts, tools/mcp-server.ts, tools/mcp-config.ts, src/utils/sync/**, src/utils/ai/**, src/utils/progress.ts, src/hooks/useGitHubAutoSync.ts, src/hooks/useCompanionSync.ts"
description: "Security boundaries for Local Companion/MCP, deterministic CRDT/LWW GitHub BYOS sync, and AI handoff rubric safety."
---

# Security, Local MCP Companion & Sync Rules

- **Local Companion & MCP Server Hardening (`tools/companion.ts`, `tools/mcp/*.ts`):**
  - Bind strictly to `127.0.0.1` (never `0.0.0.0`).
  - Enforce loopback-only `Host` validation (`isAllowedHost` against DNS rebinding), origin allowlist (`isAllowedOrigin`, supporting optional `TRIVIAL_ALLOWED_GITHUB_OWNERS` pinning), Chromium PNA headers, and `(remoteAddress, origin)`-scoped sliding-window auth rate limits.
  - Always verify bearer/header tokens with constant-time `crypto.timingSafeEqual` over hashed digests; never log tokens or PATs.
  - Enforce strict body-size limits (`MAX_BODY_BYTES`, `HARD_ABORT_BODY_BYTES`, `MAX_IMAGE_BYTES`) and atomic temp-file renames for `~/.trivial/` state writes.
  - `submit_proof_feedback` must ONLY stage critiques for explicit student review — never silently mutate course mastery, XP, or SM-2 records.
- **Conflict-Safe GitHub BYOS Auto-Sync (`src/utils/sync/**`, `src/utils/progress.ts`):**
  - `mergeCourseProgress` must remain commutative, idempotent, and preserve all `sanitizeCourseProgress` invariants.
  - Respect explicit `resetAt` tombstones, `localeUpdatedAt` recency, and forward-compatible `unknownCourses` preservation across app versions.
  - Preserve zero-quota `If-None-Match` / HTTP `304` polling, queued concurrent sync coalescing, mid-flight edit re-verification, and automatic HTTP `409` pull-merge-retry.
  - Never send user PATs anywhere except GitHub's API; never break backward migration of `CourseProgressState` (`v1–v3 -> v4`).
- **AI Handoff & Rubric Grading Safety (`src/utils/ai/**`, `src/utils/rubric.ts`):**
  - Parsed `trivial-rubric` blocks (Subscription Mode or staged MCP feedback) must strictly validate criterion/mistake IDs against the active exercise's rubric and preserve all downward-only fatal-flaw and effort-gate rating caps.
- **Verification:** Run `tools\npm.cmd run test:mcp`, `tools\npm.cmd test`, and `tools\npm.cmd run typecheck:tools` after any change in this scope.
