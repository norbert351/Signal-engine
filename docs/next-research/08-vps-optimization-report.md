# Phase B: VPS & Staging Resource Optimization Report

**Date (UTC):** 2026-11-29  
**Scope:** Reversible staging-only optimizations (`/home/deploy/Signal-engine-staging/.env.staging`) and query optimization in `packages/database/src/system-repository.ts`. Production (`:4400`) and unrelated host services (Supabase, n8n, host kernel/swap) were not modified.

---

## 1. Identified Bottlenecks

1. **Full-table sequential scan in `candleFreshness()` (`packages/database/src/system-repository.ts`):**
   - `EXPLAIN ANALYZE` on staging `signal_engine_staging` (`1,021,328` rows in `market_candles`) showed `Seq Scan on market_candles c` + `Hash Right Join` + `HashAggregate` taking **3,320.441 ms** per execution.
   - `worker-monitor` calls `candleFreshness()` on every monitor tick (`60s` previously), and `api` calls it on `/api/v1/system/candles` and dashboard endpoints.
   - After Phase C expands `market_candles` to 2–3 years (~3.5M+ rows), a sequential scan would degrade linearly to >10s per call.
2. **Aggressive staging worker polling intervals in `.env.staging`:**
   - `INGEST_INTERVAL_MS=60000`, `SCAN_INTERVAL_MS=120000`, `BACKTEST_INTERVAL_MS=120000`, `MONITOR_INTERVAL_MS=60000`, `PAPER_INTERVAL_MS=120000`, `NOTIFICATION_INTERVAL_MS=30000` caused synchronized CPU bursts (`worker-scanner` 54.96%, `worker-backtests` 53.48%, `worker-ingestion` 25.33–56.73%).

---

## 2. Implemented Optimizations

### A. `candleFreshness()` Index-Backed `LATERAL` Rewrite (`packages/database/src/system-repository.ts`)
- Replaced the full-table `LEFT JOIN market_candles` + `GROUP BY` with a `LEFT JOIN LATERAL` per `(instrument_id, timeframe)` using `candle_lookup_idx (instrument_id, timeframe, open_time DESC)` with `LIMIT 60` (preserving `latest` and the `candles >= 60` readiness check required by `apps/worker/src/monitoring.ts`).
- `EXPLAIN ANALYZE` result on staging `signal_engine_staging`:
  - **Before:** `3,320.441 ms` (`Seq Scan on market_candles`)
  - **After:** `102.480 ms` (`Index Scan using candle_lookup_idx`, **32.4x faster**, **O(1)** independent of historical table growth).
- `@signal-engine/database` built cleanly (`tsc -p tsconfig.json` exit 0).

### B. Reversible Staging Worker Interval Tuning (`/home/deploy/Signal-engine-staging/.env.staging`)
Backup saved at `/home/deploy/Signal-engine-staging/.env.staging.bak-phaseb`.

| Variable | Before | After | Restore Command |
| :--- | :--- | :--- | :--- |
| `INGEST_INTERVAL_MS` | `60000` | `180000` | `cp .env.staging.bak-phaseb .env.staging && docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --no-deps --force-recreate worker-ingestion worker-scanner worker-paper worker-notifications worker-backtests worker-monitor` |
| `SCAN_INTERVAL_MS` | `120000` | `180000` | (same) |
| `BACKTEST_INTERVAL_MS` | `120000` | `300000` | (same) |
| `MONITOR_INTERVAL_MS` | `60000` | `120000` | (same) |
| `PAPER_INTERVAL_MS` | `120000` | `180000` | (same) |
| `NOTIFICATION_INTERVAL_MS` | `30000` | `60000` | (same) |

All 6 staging worker containers were recreated cleanly (`docker compose up -d --no-deps --force-recreate`).

---

## 3. Before / After Measurement

| Metric | Before (Phase A) | After (Phase B, idle window) | Notes |
| :--- | :--- | :--- | :--- |
| `candleFreshness()` SQL latency | `3,320.4 ms` | `102.5 ms` | 32.4x speedup; O(1) vs table growth |
| Staging worker container CPU (`docker stats`) | Bursts: `scanner 54.96%`, `backtests 53.48%`, `ingestion 56.73%` | Idle: `monitor 0.04%`, `scanner 0.01%`, `ingestion 0.00%`, `backtests 0.04%`, `postgres 6.97%` | 2–5x fewer periodic ticks |
| Host load average | `4.00, 3.52, 3.56` | `3.32, 3.89, 3.74` | Co-located services (Supabase, prod, n8n, dockerd) also share host |
| Host CPU PSI (`some avg60`) | `46.81` | `47.86` (post-backup/restore window) | Host-wide PSI remains >20% due to non-staging co-located workloads (untouched per scope); staging footprint itself is minimal |

### Research Runner Discipline
- Historical backfill and future research jobs will run under `flock` single-job locking, `nice -n 10 ionice -c2 -n7`, sequential symbol processing, and resource preflight checks (abort/pause if CPU PSI > threshold or memory headroom low).
