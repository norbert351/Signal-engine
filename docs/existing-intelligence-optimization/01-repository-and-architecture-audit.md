# 01 — Repository and Architecture Audit

- **Repository:** `/home/deploy/Signal-engine`
- **Branch:** `research/existing-intelligence-optimization`
- **Starting Baseline Commit:** `ca424fdae4c4861e361fa2682cf7b8211d50110e` (`research/cost-aware-higher-timeframe-alpha`)
- **Dataset SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (19 active crypto perpetuals, `TONUSDT` disabled/excluded)

## 1. Monorepo Architecture
- **`packages/core`:** Deterministic indicators (`indicators.ts`), market structure/liquidity/candlesticks (`market-structure.ts`), regime v1/v2 (`market-regime.ts`, `regime-engine-v2.ts`), MTF (`multi-timeframe.ts`), cross-market (`cross-market.ts`), snapshot & qualification (`market-intelligence-snapshot.ts`, `signal-pipeline.ts`), strategies (`strategies.ts`, `htf-alpha-engine.ts`, `multi-strategy-alpha.ts`), risk & portfolio (`risk.ts`, `cluster-risk-engine.ts`, `crash-cluster.ts`, `portfolio-accounting.ts`), validation (`trade-outcome.ts`, `rolling-walk-forward.ts`, `dependence-analysis.ts`, `promotion-gate.ts`, `qualification-engine.ts`), and knowledge/AI (`trading-knowledge.ts`, `central-intelligence.ts`, `ai-engine.ts`).
- **`packages/database`:** Drizzle ORM schema (`schema.ts`, 20 SQL migrations `0001`–`0020`, 95 tables in `signal_engine_staging`) and repositories (`knowledge-repository.ts`, `event-signal-repository.ts`, `forward-shadow-repository.ts`, `scanner-repository.ts`, etc.).
- **`packages/market-data`:** Binance USD-M and Twelve Data connectors (`providers.ts`, `twelve-data.ts`, `validation.ts`).
- **`apps/api`:** NestJS read-only/control endpoints (`intelligence.controller.ts`, `research.controller.ts`, `signals.controller.ts`, etc.).
- **`apps/worker`:** BullMQ workers (`scanner.ts`, `intelligence-worker.ts`, `backtests.ts`, `ingestion.ts`, `paper-tracker.ts`, `monitoring.ts`).
- **`services/research`:** Python research service (69 pytest tests).

## 2. Prior Research Baselines Verified
- `research/five-strategy-failure-analysis` (`a328a93`): Documented failure of v1 LTF (`5m`/`15m`) strategies under realistic `cost-v2-20bps` drag.
- `research/cost-aware-higher-timeframe-alpha` (`ca424fd`): Screened 12 `4h`/`1d` hypotheses; `0/12` qualified; `2/12` reached `RESEARCH_CANDIDATE`: `HTF-A2-TREND-PULLBACK-SHORT` (`433` accepted, `+0.0641R` net, `PF=1.1085`, `OOS PF=1.8777`, `DD=35.50%`) and `HTF-C1-TREND-ALIGNED-SR-REV` (`538` accepted, `+0.0046R` net, `PF=1.0072`, `OOS PF=1.2442`, `DD=40.90%`).
