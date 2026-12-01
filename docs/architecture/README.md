# Signal Engine — System Architecture

## 1. End-to-End Data & Signal Pipeline
```
Binance USD-M (19 active crypto perpetuals, TONUSDT disabled; 1m/5m/15m/1h/4h/1d)
  └─> Ingestion Worker (apps/worker/src/ingestion.ts)
        ├─ Closed-candle enforcement (complete: closeMs < now)
        ├─ Deduplication & gap/stale detection (packages/market-data/src/validation.ts)
        └─ PostgreSQL candles table
              └─> Scanner / Shadow Cycle (apps/worker/src/scanner.ts)
                    ├─ Indicator & regime diagnostics (packages/core)
                    ├─ Strategy evaluation + FROZEN_STRATEGY_ELIGIBILITY_REGISTRY
                    ├─ Risk validation (assessSignalRisk, computeInitialRisk, computePositionSizing)
                    ├─ Optional AI explanation (DeepSeek w/ schema guard + deterministic fallback)
                    └─ Signal & audit persistence -> Dashboard API & UI -> Outcome Tracker
```

## 2. Services & Dependencies
- **API (`apps/api`)**: NestJS read-only REST & Dashboard UI (`127.0.0.1:4401` on staging), protected by `DashboardGuard` (fail-closed) and `AdminGuard`.
- **Workers (`apps/worker`)**: 6 BullMQ worker roles (`ingestion`, `scanner`, `paper`, `backtests`, `notifications`, `monitor`) backed by Redis (`signal-engine-staging-redis`) and PostgreSQL (`signal-engine-staging-postgres`).
- **Research (`services/research`)**: Python quantitative backtesting & archive verification service.
- **Experiment Monitoring (`scripts/run_experiment_monitoring.mjs`)**: Standalone cron (`15 */2 * * *`) using least-privilege `signal_monitor` role (`MONITORING_DATABASE_URL`).

## 3. Signal Lifecycle
- **Shadow Lifecycle (`packages/core/src/shadow-tracker.ts`)**: `DETECTED` → `PENDING_CONFIRMATION` → `ACTIVE` → `TARGET_1_HIT` / `TARGET_2_HIT` / `STOP_LOSS_HIT` / `INVALIDATED` / `EXPIRED` / `CLOSED` / `CANCELLED` / `AMBIGUOUS_INTRABAR`, with append-only `transitions`.
- **Paper Lifecycle (`apps/worker/src/paper-tracker.ts`)**: `PENDING` → `ACTIVE` → `CLOSED` / `EXPIRED` / `AMBIGUOUS` with `for("update")` row locking and `signal_events` audit rows.
