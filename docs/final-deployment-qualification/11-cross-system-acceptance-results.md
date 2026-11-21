# 11 — Cross-System Acceptance Results

## 1. End-to-End Workflows Verified
| Workflow | Result | Evidence |
|---|---|---|
| 1. Normal startup | **PASS** | `se-api-candidate-ops` + `se-pg-test` (`health` `200`, `system/resources` `200`, `overview` `200` `degraded: false`) |
| 2. Browser operation | **PASS WITH LIMITATIONS** | `DashboardGuard` `401`/`200` & 9-view API endpoints verified; headless Chromium blocked by missing `libatk-1.0.so.0` / no `sudo` |
| 3. Resource pressure | **PASS** | `evaluateResourcePreflight` (`5/5` tests) + live VPS preflight (`EXECUTE` with `low_free_swap_advisory_mb:0`); `EXP-08` patch inactive |
| 4. AI live & fallback | **PASS** | Live DeepSeek call succeeded (`deepseek-flash`, `$0.000955`, `usedFallback=false`); fallback suite verified when key absent |
| 5. Forex/metals unavailable | **PASS** | `EUR_USD`..`XAU_USD` return `liveAnalysis=null` honestly (`0` candles); crypto continues unaffected |
| 6. Deployment candidate | **PASS** | `signal-engine-api:candidate-qual` (`sha256:640cba98...`) verified; rollback rehearsal to `candidate-ops` (`sha256:c914f158...`) succeeded |
| 7. Experiment isolation | **PASS** | `EXP-08` & `EXP-09` hashes, start times, crons, and `0` forward signals completely unchanged before and after |

## 2. Full Verification Suite (After Final Code Edit `91bda56`)
- `pnpm build`: `5/5` tasks (`17.28s`)
- `pnpm typecheck`: `8/8` tasks
- `@signal-engine/core`: `24` files, `125` passed (`5.20s`)
- `@signal-engine/api`: `6` files, `37` passed (`4.12s`)
- `@signal-engine/worker`: `3` files, `35` passed (`7.01s`)
- `@signal-engine/market-data`: `2` files passed, `1` skipped (`twelve-data.live.spec.ts`, `4` live tests skipped); `44` passed, `4` skipped (`48` total, `4.38s`)
- `@signal-engine/database` (`RUN_DB_INTEGRATION=1` on `se-pg-test`): `1` file, `13` passed (`5.95s`)
- `services/research`: `69` passed, `1` cache warning (`18.16s`)
