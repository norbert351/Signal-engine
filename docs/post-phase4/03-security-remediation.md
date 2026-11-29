# 03 — Security Remediation (`GHSA-gpj5-g38j-94v9`)

**Date (UTC):** `2026-11-29T20:58Z`  
**Advisory:** `GHSA-gpj5-g38j-94v9` — Drizzle ORM `<0.45.2` SQL injection via improperly escaped SQL identifiers.

## 1. Action Taken
- Upgraded `drizzle-orm` from `^0.44.0` to `^0.45.2` consistently across all three workspace consumers:
  - [packages/database/package.json](file:///home/deploy/Signal-engine/packages/database/package.json)
  - [apps/api/package.json](file:///home/deploy/Signal-engine/apps/api/package.json)
  - [apps/worker/package.json](file:///home/deploy/Signal-engine/apps/worker/package.json)
- Updated [pnpm-lock.yaml](file:///home/deploy/Signal-engine/pnpm-lock.yaml) via `pnpm install --no-frozen-lockfile`.

## 2. Verification
- `pnpm build`: **5/5** workspace packages built cleanly.
- `pnpm typecheck`: **8/8** tasks succeeded.
- `pnpm --filter @signal-engine/worker test` (against `se-pg-test`): **8/8 files, 56/56 tests passed**.
- `pnpm --filter @signal-engine/api test`: **6/6 files, 38/38 tests passed**.
- `pnpm audit --prod`: **`No known vulnerabilities found`** (`0` remaining advisories).
- Production containers/dependencies remain untouched.
