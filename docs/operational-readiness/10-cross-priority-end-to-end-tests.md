# 10 — Cross-Priority End-to-End Tests

## 1. Cross-Priority Workflow Verification
| Workflow | Verification Evidence | Result |
|---|---|---|
| 1. Normal platform operation | Isolated candidate `se-api-candidate-ops` + `se-pg-test` -> `health` (`200`), `system/resources` (`200`), `dashboard` (`200`) | PASS |
| 2. Dashboard access & auth | `DashboardGuard` `401` without/wrong token, `200` with valid `x-dashboard-token`; JS syntax verified (`new Function`); headless browser unavailable | PASS WITH LIMITATIONS |
| 3. Resource pressure & protection | `GET /system/resources` reports `SWAP_CONSTRAINED` (`freeSwapMb < 128`); `EXP-08` skipped safely; `job_runner.py` preflight verified; `EXP-09` `AVAIL_MEM_MB` healthy | PASS |
| 4. AI unavailable fallback | `DEEPSEEK_API_KEY` unset -> `DETERMINISTIC_FALLBACK`, `usedFallback=true`, deterministic signals unaffected | PASS |
| 5. Forex/metals unavailable | `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD` have `0` staging candles -> `liveAnalysis=null`, crypto continues | PASS |
| 6. Deployment candidate | `signal-engine-api:candidate-ops` (`sha256:c914f158...`) built & verified across all 14 isolated runtime checks; rollback documented | PASS |

## 2. Full Verification Suite (After Final Edit `b1fc4cb`)
- `pnpm build`: `5/5` tasks succeeded (`12.08s`)
- `pnpm typecheck`: `8/8` tasks succeeded
- `@signal-engine/core`: `23` files, `120` passed (`4.85s`)
- `@signal-engine/api`: `6` files, `37` passed (`4.11s`)
- `@signal-engine/worker`: `3` files, `35` passed (`8.28s`)
- `@signal-engine/market-data`: `2` files passed, `1` skipped (`twelve-data.live.spec.ts`, `4` live tests skipped); `44` passed, `4` skipped (`48` total, `4.52s`)
- `@signal-engine/database` (`RUN_DB_INTEGRATION=1` on `se-pg-test`): `1` file, `13` passed (`8.00s`)
- `services/research` (`pytest -q`): `69` passed, `1` cache warning (`19.19s`)
