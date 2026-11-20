# Signal Generation Integrity & Strategy Architecture Redesign — Final Report

**Date:** 2026-11-20  
**Branch:** `feat/signal-generation-integrity` (from `feat/signal-quality-optimization` at `e9115621f8e8d90ab2bf44b6064e2c9e6883ba89`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Executive Summary
This milestone replaced scan-timestamp-keyed signal generation with a deterministic, event-driven signal integrity architecture:
1. **Previous Defects:** `market-structure-continuation` and `trend-reversal-momentum` re-triggered on `barsSinceBreak = 0..6`, and `detectSetups()` / `processScan()` / `runShadowEvaluationCycle()` keyed identities on `triggerCloseTime` (`last.closeTime`), inflating `1` BOS event into up to `7` concurrent positions (`5,825` trades, `maxConcurrency = 275`, `Max DD 99.89%`).
2. **Canonical Event Model (`evt-v1`):** `computeCanonicalEventKey()` hashes stable structural attributes (instrument, provider, eventType, timeframe, direction, normalized structuralLevel, originTimestamp, confirmationTimestamp, parentEventKey, detectionVersion) without scan timestamps.
3. **Deduplication & Signal Identity (`sig-id-v1`):** `InMemoryEventDeduplicationStore` and PostgreSQL unique constraints (`market_events.event_key`, `strategy_signals.signal_key`, `strat_sig_event_strat_uq`) enforce 1 signal per strategy per canonical event by default.
4. **10-Stage Strategy Pipeline, Re-Entry & Registry:** `evaluateStrategyWithIntegrity()` separates observation, event detection, setup detection, deduplication, re-entry (`evaluateReentryPolicy`), quantitative/intelligence/risk validation, eligibility, and rejection persistence (`strategy_rejections`). `StrategyEvaluationRegistry` blocks publishing unapproved/disabled strategies.
5. **MTF Causal Integrity & Correlated Event Clustering:** `verifyMtfCausalIntegrity()` audits causal closure across `15m`/`1h`/`4h`/`1d`; `clusterMarketEvents()` groups simultaneous multi-symbol events; `computeAdvisoryExposure()` reports hypothetical exposure diagnostics (`actualUserAccountExposureKnown: false`).

## 2. Historical Replay & Strategy Re-Evaluation Outcomes
- **Two-Pass Replay Determinism:** `identicalEventKeys: true`, `identicalSignalKeys: true`, `identicalCounts: true`, `duplicateEventCount: 0`, `duplicateSignalCount: 0`, `mtfLeakageViolations: 0`.
- **Counts:** `81,719` candles -> `209,282` unique events (`15,325` BOS), `9,481,161` duplicate detections prevented, `24,545` setups evaluated, `2,837` unique signals, `21,708` rejections persisted by code (`REENTRY_COOLDOWN_ACTIVE: 10,962`, `RISK_VALIDATION_FAILED: 7,434`, `DUPLICATE_EVENT: 3,312`), `1,651` correlated event clusters.
- **Qualification:** `0/6` strategies pass all promotion gates under canonical deduplication (`market-structure-continuation` drops from `5,825` trades / `PF 1.2751` to `675` trades / `PF 1.0078` @ `10 bps` / `Max DD 57.66%`).

## 3. Database, Worker & Read-Only API Additions
- **Migration `0016`:** Added `market_events`, `market_event_transitions`, `market_event_clusters`, `strategy_signals`, `strategy_signal_transitions`, `strategy_evaluation_registry`, `strategy_rejections` (applied to `signal_engine_staging`).
- **Worker:** Integrated canonical event detection, deduplication, rejection persistence, and clustering into `runShadowEvaluationCycle()`.
- **Read-Only API (`apps/api/src/research.controller.ts`):** Added 12 `GET /api/v1/research/*` endpoints (`market-events`, `market-events/:id`, `market-event-clusters`, `event-deduplication`, `signals`, `signals/:id`, `signal-rejections`, `reentry-analysis`, `event-replay`, `strategy-registry`, `correlation-diagnostics`, `signal-integrity-summary`).

## 4. Verification & Evidence Status
| Stage / Check | Status |
|---|---|
| `IMPLEMENTED` | Core modules, Drizzle schema + migration `0016`, `scanner.ts`, `research.controller.ts`, replay script |
| `TESTED` | `pnpm typecheck`, `pnpm build`, `pnpm test --concurrency=2` (all 8 turbo tasks passed; `core` 15 files / 88 tests, `worker` 3 files / 35 tests); Python `pytest` in staging container: `44` passed (`1` path-mount test skipped/failed due to container `/app` layout) |
| `OPERATIONALLY_VERIFIED` | Migration `0016` applied to `signal_engine_staging`; staging DB invariants verified (`0/6` enabled/approved, `TONUSDT` disabled/unavailable, `37` existing shadow evaluations preserved); staging API `/api/v1/health` healthy (`tradingExecution: false`) |
| `HISTORICALLY_VALIDATED` | 2x deterministic replay on `full_crypto_19_dataset.json` (`81,719` candles) verified |
| `SHADOW_OBSERVED` | Staging shadow evaluations preserved (`37` existing records) |
| `STATISTICALLY_VALIDATED` | `0/6` strategies passed all gates |
| `QUALIFIED_FOR_REVIEW` | `0/6` |
| `APPROVED` | `0/6` |

## 5. Safety Invariants & Remaining Limitations
- `tradingExecution=false`, `0/6` strategies enabled or approved, `TONUSDT` `enabled=false, available=false`, `0` production changes, `0` Telegram messages, `0` Twelve Data credits used, `main` untouched.
- **Limitation:** Staging API/worker containers run from `/home/deploy/Signal-engine-staging` and were not rebuilt/restarted from this feature branch, so live HTTP testing of the 12 new `/api/v1/research/*` routes awaits staging container image rebuild from `feat/signal-generation-integrity`.
