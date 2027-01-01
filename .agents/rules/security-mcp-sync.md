---
trigger: glob
globs: "tools/mcp/**, tools/companion.ts, tools/mcp-server.ts, tools/mcp-config.ts, src/utils/sync/**, src/utils/ai/**, src/utils/progress.ts, src/hooks/useGitHubAutoSync.ts, src/hooks/useCompanionSync.ts"
description: "Security boundaries for Local Companion/MCP, deterministic CRDT/LWW GitHub BYOS sync, and AI handoff rubric safety."
---

# Security, Local MCP Companion & Sync Rules

- **Local Companion & MCP Server Hardening (`tools/companion.ts`, `tools/mcp/*.ts`):**
  - Bind strictly to IPv4 `127.0.0.1` (never `0.0.0.0`). Keep `companionClient.ts` restricted to IPv4 `localhost`/`127.0.0.1` while `tools/companion.ts` allows `[::1]` dev-server `Origin`/`Host` headers.
  - Enforce loopback-only `Host` validation (`isAllowedHost`), origin allowlist (`isAllowedOrigin` — intentionally allows `https://<owner>.github.io` by default for zero-config fork UX, with opt-in `TRIVIAL_ALLOWED_GITHUB_OWNERS` pinning as an accepted trade-off), Chromium PNA headers, and isolated browser vs. CLI auth rate-limit channels so cross-origin failures cannot lock out local CLI callers.
  - Always verify bearer/header tokens with constant-time `crypto.timingSafeEqual` over hashed digests; never log tokens or PATs.
  - Enforce `MAX_JSONRPC_BATCH = 32`, strict body/image/draft limits, atomic stale-lock rename + post-write image cleanup, and recursive `__proto__`/`constructor`/`prototype` stripping in `tools/mcp/store.ts`.
  - `submit_proof_feedback` must ONLY stage critiques for explicit student review — never silently mutate course mastery, XP, or SM-2 records.
- **Conflict-Safe GitHub BYOS Auto-Sync (`src/utils/sync/**`, `src/utils/progress.ts`):**
  - `mergeCourseProgress` must remain commutative, idempotent, and preserve all `sanitizeCourseProgress` invariants.
  - Keep v2 backfill timestamps deterministic (`updatedAt ?? 0`, never `Date.now()`), enforce strictly monotonic `resetAt` tombstones, honor `localeUpdatedAt` recency, and preserve `unknownCourses` across app versions.
  - Bind per-invocation `configOverride` across `executeOnce`, cross-tab locks, and HTTP `409` retries; preserve `If-None-Match`/`304` polling, boot-pull deduplication, queued coalescing, and mid-flight edit re-verification.
  - Never send user PATs anywhere except GitHub's API; never break backward migration of `CourseProgressState` (`v1–v3 -> v4`).
- **AI Handoff & Rubric Grading Safety (`src/utils/ai/**`, `src/utils/rubric.ts`):**
  - Parsed `trivial-rubric` blocks must strictly validate criterion/mistake IDs against the active rubric and preserve all downward-only fatal-flaw and effort-gate rating caps (never clearing `effortBypassed` after solution reveal).
  - Anchor prose `[RATING: ...]` / `[STEP: ...]` fallback extraction to standalone lines or end-of-line in the last 2 non-empty lines, and enforce `MAX_STREAM_ACCUMULATED_CHARS` on both streaming and non-streaming AI responses.
- **Verification:** Run `tools\npm.cmd run test:mcp`, `tools\npm.cmd test`, and `tools\npm.cmd run typecheck:tools` after any change in this scope.
