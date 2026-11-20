# Signal Generation Integrity — Stage 0 Baseline Audit

**Date:** 2026-11-20  
**Branch:** `feat/signal-generation-integrity` (branched from `feat/signal-quality-optimization` at `e9115621f8e8d90ab2bf44b6064e2c9e6883ba89`, parent `feat/signal-performance-validation` at `946f9c8c4f456ffe5b23aa3169c7f3a589a823ea`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Repository & Runtime State Verified
- **Working Tree:** Clean on `feat/signal-generation-integrity` (preserving all prior milestone commits).
- **Baseline Checks:** `pnpm typecheck` (8/8 tasks) and `pnpm test --concurrency=2` (all packages) pass at baseline.
- **Staging Environment:** Isolated staging containers (`signal-engine-staging-*`, API on `127.0.0.1:4401`) are running and separate from production containers (`signal-engine-*`).
- **Safety Invariants:** `tradingExecution=false`, `0/6` technical strategies enabled or approved, `TONUSDT` disabled and unavailable.

---

## 2. Existing Architecture & Root-Cause Defects

### 2.1 Strategy Evaluation ([packages/core/src/strategies.ts](file:///home/deploy/Signal-engine/packages/core/src/strategies.ts))
All six technical strategies (`ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `market-structure-continuation`, `trend-reversal-momentum`, `volatility-expansion-breakout`) are stateless functions `evaluateStrategy(key, context, overrides)` that inspect a trailing candle window and emit a `StrategyResult` keyed by `triggerCloseTime = last.closeTime`:
1. **`market-structure-continuation`:** Queries `structure.events.filter((e) => structureWindow.length - 1 - e.index <= 6)` for `BOS_UP`/`BOS_DOWN`. A single BOS event remains in the `0..6` bar window for up to **7 consecutive candles**, generating up to 7 duplicate signals from the same structural break (`5,825` uncapped trades, `maxConcurrency = 275`).
2. **`trend-reversal-momentum`:** Queries `structure.events.filter((e) => structureWindow.length - 1 - e.index <= 6)` for `CHOCH_UP`/`CHOCH_DOWN`, exhibiting the same multi-bar re-triggering defect on a single CHoCH event.
3. **`ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `volatility-expansion-breakout`:** Evaluate candle-by-candle conditions without a persistent market-event identity, re-entry policy, or event consumption tracking.

### 2.2 Setup & Signal Identity ([packages/core/src/setup-detector.ts](file:///home/deploy/Signal-engine/packages/core/src/setup-detector.ts), [apps/worker/src/scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts))
- `detectSetups()` computes `setupId` from `${symbol}:${timeframe}:${family}:${direction}:${last.closeTime}`. Because `last.closeTime` is the current scan candle rather than the underlying market event's origin/confirmation timestamp, every subsequent candle produces a brand-new `setupId`.
- `processScan()` builds `dedupeKey: ${symbol}:${plan.timeframe}:${strategy.key}:v${strategy.version}:${result.triggerCloseTime}`.
- `runShadowEvaluationCycle()` builds `evaluationKey: shadow:${symbol}:${plan.timeframe}:${key}:${result.triggerCloseTime}`.
- **Defect:** Deduplication is tied to the **scan candle timestamp** (`triggerCloseTime`), not to a **canonical market event identity**. Repeated candles after the same BOS/CHoCH/sweep/level produce distinct `dedupeKey` and `evaluationKey` values.

### 2.3 Missing Lifecycle, Re-Entry, Registry & Correlation Layers
- **No Canonical Market Event Store:** `market_events` and `market_event_transitions` tables do not exist in [packages/database/src/schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts).
- **No Canonical Signal Identity / Rejection Audit:** Rejected setups in `processScan()` are only counted (`rejected++`) and not persisted with structured rejection codes (`DUPLICATE_EVENT`, `REENTRY_COOLDOWN_ACTIVE`, etc.) or observable via research APIs.
- **No Strategy Evaluation Registry:** `strategy_configs` tracks `enabled`/`approved` flags and `parameters`, but lacks a full evaluation registry with `requiredEventTypes`, `reentryPolicy`, `riskConstraints`, and `validationVersion`.
- **No Market-Wide Event Clustering:** [packages/core/src/cross-market.ts](file:///home/deploy/Signal-engine/packages/core/src/cross-market.ts) computes pairwise Pearson/Spearman return correlations and basic `AdvisoryExposureWarning`, but does not cluster simultaneous market events (e.g., synchronized BOS/sweeps across BTC and altcoins) or quantify stop-loss clustering / hypothetical exposure concentration.
- **MTF Causal Integrity ([packages/core/src/multi-timeframe.ts](file:///home/deploy/Signal-engine/packages/core/src/multi-timeframe.ts)):** Filters `onlyClosedCandles(raw).filter((c) => c.closeTime <= input.snapshotTimestamp)`, which enforces causal closure at the MTF helper level, but lacks explicit synchronization audit checks and per-signal source timestamp persistence.

---

## 3. Target Architecture for This Milestone
1. **Canonical Market Event Model** (`packages/core/src/market-events.ts`): Deterministic `eventKey` (SHA-256 of canonical event attributes excluding scan timestamp), explicit lifecycle (`DETECTED -> CONFIRMED -> ACTIVE -> CONSUMED | INVALIDATED | EXPIRED | SUPERSEDED`), append-only transition history, and timeframe-aware expiry.
2. **Event Identity & Deduplication Service** (`packages/core/src/event-deduplication.ts`): Process-restart-safe, DB-uniqueness-backed deduplication + per-strategy consumption policy (default: 1 signal per strategy per canonical event).
3. **Strategy Signal Generation & Identity Contract** (`packages/core/src/signal-pipeline.ts`): 10-stage pipeline separating event detection, setup detection, quantitative/intelligence/risk validation, eligibility, rejection persistence, and deterministic `signalKey`.
4. **Re-Entry, Invalidation & Strategy Evaluation Registry** (`packages/core/src/reentry-policy.ts`, `packages/core/src/strategy-registry.ts`): Explicit re-entry rules (requiring new qualifying event or structural reset), non-destructive invalidation transitions, and read-only research registry enforcing `enabled=false, approved=false` for all strategies.
5. **MTF Causal Integrity & Correlated Event Clustering** (`packages/core/src/multi-timeframe.ts`, `packages/core/src/correlated-events.ts`): Explicit HTF/LTF causal verification and market-wide event clustering + hypothetical exposure diagnostics.
6. **Database, Worker, API, Replay & Validation**: Drizzle migration `0016`, `runShadowEvaluationCycle()` integration, read-only `/api/v1/research/*` endpoints, deterministic 81,719-candle replay, 6-strategy re-evaluation, and staging verification.
