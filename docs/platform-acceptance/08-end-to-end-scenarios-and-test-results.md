# 08 — End-to-End Scenarios and Test Results

## 1. Acceptance Scenarios Coverage
| Scenario | Verification Evidence | Result |
|---|---|---|
| 1. Normal market data | `scanner-repository.spec` / `system-repository.spec.ts` + `dashboard.controller.spec.ts` (`BTCUSDT` 65 closed candles) | PASS |
| 2. Valid signal | `signal-pipeline.spec.ts`, `htf-alpha-engine.spec.ts`, `dashboard.controller.spec.ts` (`evidenceRank`, `aiExplanation`) | PASS |
| 3. Rejected setup | `signal-pipeline.spec.ts`, `forward-shadow-engine.spec.ts`, `dashboard.controller.spec.ts` (`rejectedSetups`) | PASS |
| 4. Stale / incomplete data | `platform-acceptance.spec.ts` (`candlesIncompleteOnly=true` -> `liveAnalysis=null`), `operational-security.spec.ts` | PASS |
| 5. AI provider failure | `deepseek-research.spec.ts`, `dashboard.controller.spec.ts` (`usedFallback=true`, `deterministic_fallback`) | PASS |
| 6. News event | `intelligence.spec.ts`, `system-repository.spec.ts` #13 (DB persistence + causality) | PASS |
| 7. Signal outcome | `risk-outcome-portfolio.spec.ts`, `platform-acceptance.spec.ts` (`totalNetR`, breakdowns, unresolved exclusion) | PASS |
| 8. Worker interruption | `operational.spec.ts`, `system-repository.spec.ts` #8–#11 (stale claim reclaim & idempotency) | PASS |
| 9. Dashboard recovery | `operational-security.spec.ts` (`503` -> `200`), `platform-acceptance.spec.ts` (`degraded=true` -> `false`) | PASS |
| 10. Experiment isolation | Pre/post `signal_engine_staging` queries on `research_forward_experiments` & `research_forward_signals` | PASS |

## 2. Full Verification Suite Results (Run After Final Code Edit `69d79a9`)
- **Monorepo Build (`pnpm build`)**: `5/5` packages succeeded (`7.02s`).
- **TypeScript Typecheck (`pnpm typecheck`)**: `8/8` tasks succeeded.
- **`@signal-engine/core`**: `23` test files passed (`23`), `120` tests passed (`120`), `8.53s`.
- **`@signal-engine/api`**: `6` test files passed (`6`), `36` tests passed (`36`), `4.25s`.
- **`@signal-engine/worker`**: `3` test files passed (`3`), `35` tests passed (`35`), `7.95s`.
- **`@signal-engine/market-data`**: `2` test files passed, `1` skipped ([twelve-data.live.spec.ts](file:///home/deploy/Signal-engine/packages/market-data/src/twelve-data.live.spec.ts), `4` live API tests skipped to avoid spending Twelve Data credits); `44` tests passed, `4` skipped (`48` total), `5.02s`.
- **`@signal-engine/database`** (`RUN_DB_INTEGRATION=1` on isolated `se-pg-test`): `1` test file passed (`1`), `13` tests passed (`13`), `7.06s`.
- **`services/research` (Python)**: `69` passed, `1` pytest cache permission warning (`17.97s`).
