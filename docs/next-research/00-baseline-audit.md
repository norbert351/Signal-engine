# Phase A Baseline Audit — Next-Generation Crypto Research Programme

**Audit Timestamp (UTC):** 2026-11-29T21:48:37Z  
**Repository:** `/home/deploy/Signal-engine`  
**Branch:** `feat/crypto-signal-pipeline`  
**HEAD:** `f053e1e` (`docs(post-phase4): record live staging Telegram TEST delivery confirmation`)  
**Untracked File Preserved:** `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`  
**Production Status:** NOT AUTHORIZED FOR DEPLOYMENT (`tradingExecution = false` everywhere; production containers `:4400` untouched).

---

## 1. Host & Resource Baseline

| Metric | Observed Value |
| :--- | :--- |
| Host uptime & load | `up 42 days, 9:55`, load average `4.00, 3.52, 3.56` (4 vCPU host) |
| RAM | `7.8 GiB` total, `4.4 GiB` used, `1.8 GiB` free, `2.2 GiB` buff/cache, `3.4 GiB` available |
| Swap | `4.0 GiB` total, `3.6 GiB` used, `414 MiB` free |
| Disk (`/`, `/home`) | `96G` total, `78G` used (`81%`), `19G` available |
| CPU PSI (`/proc/pressure/cpu`) | `some avg10=38.16 avg60=46.81 avg300=49.12` (`full avg60=0.00`) |
| IO PSI (`/proc/pressure/io`) | `some avg10=1.24 avg60=0.85 avg300=0.92`, `full avg10=0.34 avg60=0.18 avg300=0.09` |
| Memory PSI (`/proc/pressure/memory`) | `some avg10=0.01 avg60=0.04 avg300=0.01`, `full avg60=0.00` |

### Staging Container Snapshot (`docker stats --no-stream`)

Two snapshots taken ~25s apart show synchronized burst behavior:
- Snapshot 1: `worker-notifications` `26.05%` (`62.05 MiB / 128 MiB`), `worker-ingestion` `8.98%`, `staging-postgres` `4.09%`.
- Snapshot 2: `worker-scanner` `54.96%` (`82.68 MiB / 256 MiB`), `worker-backtests` `53.48%` (`73.17 MiB / 256 MiB`), `worker-ingestion` `25.33%`, `staging-postgres` `14.24%` (`263.9 MiB / 384 MiB`), `staging-redis` `5.93%`.

### Non-Staging Infrastructure Verification
- `se-pg-test`: Up 2 weeks, bound to `0.0.0.0:15532->5432/tcp` (preserved).
- `supabase_analytics_api` and `supabase_studio_api`: remain exited from prior Phase 1 A3 host relief.
- Production containers (`signal-engine-*-1`, `:4400`): untouched, all healthy/up 2 weeks.

---

## 2. Staging Database & Integrity Baseline

- **Database:** `signal_engine_staging` (`605 MB`)
- **Largest table:** `market_candles` (`534 MB`, `1,021,271` live tuples), followed by `market_intelligence_snapshots` (`29 MB`, `3,085`), `market_events` (`7,952 kB`, `17,535`).
- **Duplicate check on `market_candles`:** `0` duplicate `(instrument_id, timeframe, open_time)` groups.
- **Gap check across `15m`, `1h`, `4h`, `1d` for all 19 enabled `crypto_perpetual` symbols:** `0` missing bars within each symbol's existing `[min_utc, max_utc]` window.
- **Instrument scope:**
  - `19` enabled `crypto_perpetual` symbols (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`, `XRPUSDT`, `DOGEUSDT`, `ADAUSDT`, `LINKUSDT`, `AVAXUSDT`, `LTCUSDT`, `DOTUSDT`, `TRXUSDT`, `SUIUSDT`, `NEARUSDT`, `APTUSDT`, `ARBUSDT`, `OPUSDT`, `UNIUSDT`, `BCHUSDT`).
  - `TONUSDT`: `enabled = false`, `available = false`.
- **Protected Experiments (`research_forward_experiments`):**
  - `EXP-08-FORWARD-SHADOW-V1` v1.0.0: `configuration_hash = b62f70677f206c08`, `state = RUNNING`, `16` forward signals.
  - `EXP-09-HTF-A2-BFG-SHADOW-V1` v1.0.0: `configuration_hash = f97254aabcaeb0b8`, `state = RUNNING`, `157` forward signals.
- **Strategy Configs (`strategy_configs`):** `6` legacy rows, all `enabled = false`, `approved = false`.
- **Trading Knowledge Base Tables:**
  - `trading_knowledge_sources`: `7`
  - `trading_knowledge_chunks`: `614`
  - `trading_knowledge_rules`: `7`
  - `trading_knowledge_conflicts`: `4`
  - `trading_knowledge_visual_assets`: `627`

---

## 3. Current `market_candles` Coverage (19 Enabled Crypto Symbols)

| Timeframe | Core 4 (`BTC`, `ETH`, `BNB`, `SOL`) | Other 15 Symbols | Current Depth | Target Depth (Phase C) |
| :--- | :--- | :--- | :--- | :--- |
| `15m` | `3,924` bars (`2026-10-20 00:45` .. `2026-11-29 21:30`) | `2,419` bars (`2026-11-04 17:00` .. `2026-11-29 21:30`) | ~25–40 days | **>= 2 years** (~70,080 bars/symbol) |
| `1h` | `2,420` bars (`2026-08-21 01:00` .. `2026-11-29 20:00`) | `1,729` bars (`2026-09-18 20:00` .. `2026-11-29 20:00`) | ~72–100 days | **3 years** (~26,280 bars/symbol) |
| `4h` | `1,144` bars (`2026-05-23 04:00` .. `2026-11-29 16:00`) | `1,057` bars (`2026-06-06 16:00` .. `2026-11-29 16:00`) | ~176–190 days | **3 years** (~6,570 bars/symbol) |
| `1d` | `313` bars (`2026-01-20 00:00` .. `2026-11-28 00:00`) | `313` bars (`2026-01-20 00:00` .. `2026-11-28 00:00`) | ~313 days | **3 years** (~1,095 bars/symbol) |
| `1m` | `18,447–18,448` bars (`2026-11-17 02:21` .. `2026-11-29 21:48`) | `45,435` bars (`2026-10-29 08:34` .. `2026-11-29 21:48`) | ~12–31 days | Preserved (no expansion needed for Track A/B primary bars) |

---

## 4. Staging Runtime Configuration Summary (Non-Secret)

From `/home/deploy/Signal-engine-staging/.env.staging` and `docker-compose.staging.yml`:
- `STAGGER_TICKS=true`
- `INGEST_INTERVAL_MS=60000`, `FOREX_INGEST_INTERVAL_MS=900000`
- `SCAN_INTERVAL_MS=120000`
- `BACKTEST_INTERVAL_MS=120000`
- `PAPER_INTERVAL_MS=120000`
- `MONITOR_INTERVAL_MS=60000`
- `NOTIFICATION_INTERVAL_MS=30000`
- `PG_POOL_MAX=4`, `PG_STATEMENT_TIMEOUT_MS=60000`
- `CRYPTO_SYMBOLS`: all 19 enabled crypto symbols.
