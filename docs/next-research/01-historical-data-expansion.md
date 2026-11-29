# Phase C1: Historical Data Expansion Report

**Date (UTC):** 2026-11-29  
**Source:** Binance USD-M Public Market Data (`https://fapi.binance.com/fapi/v1/klines`, `limit=1000`, weight `5` per request)  
**Target Database:** `signal_engine_staging` (after verified `pg_dump -Fc` backup and isolated `postgres:17-alpine` restore drill)  
**Script:** [backfill_nextgen_history.py](file:///home/deploy/Signal-engine/scripts/backfill_nextgen_history.py) (resumable, `flock`-locked, weight-aware, `nice -n 10 ionice -c2 -n7`)

---

## 1. Pre-Backfill Backup & Restore Verification

- **Backup:** `/home/deploy/Signal-engine-staging/backups/signal_engine_staging_pre_phaseC_20261129T215234Z.dump` (`68 MB`, `pg_dump -Fc`)
- **Isolated Restore Drill (`postgres:17-alpine --rm`):**
  - `100` public tables restored cleanly (`exit 0`)
  - `1,021,366` `market_candles` rows verified
  - `EXP-08-FORWARD-SHADOW-V1` hash `b62f70677f206c08` & `EXP-09-HTF-A2-BFG-SHADOW-V1` hash `f97254aabcaeb0b8` verified intact

---

## 2. Historical Expansion Summary (19 Enabled Crypto Symbols)

Priority order executed sequentially (`TONUSDT` excluded, remains `enabled = false, available = false`):

| Priority | Timeframe | Target Depth | Bars Before (per symbol) | Bars After (per symbol) | Date Range (UTC) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `1h` | `3 years` (`1095d`) | `1,729 – 2,420` | `26,281` | `2023-11-30 21:00` .. `2026-11-29 21:00` |
| 2 | `4h` | `3 years` (`1095d`) | `1,057 – 1,144` | `6,570` | `2023-11-30 20:00` .. `2026-11-29 16:00` |
| 3 | `1d` | `3 years` (`1095d`) | `313` | `1,095` | `2023-11-30 00:00` .. `2026-11-28 00:00` |
| 4 | `15m` | `2 years` (`730d`) | `2,419 – 3,924` | `70,083 – 70,084` | `2024-11-29 21:45` .. `2026-11-29 22:30` |

- **Staging DB Growth:** `605 MB` (`1,021,271` candles) -> `1,598 MB` (`2,885,108` candles; `market_candles` table + indexes `1,525 MB`).
- **Rate-Limit Discipline:** Automatic `X-MBX-USED-WEIGHT-1M >= 1500` throttling triggered cleanly (`35s` sleep) with zero HTTP 429/418 bans.
- **Disk Headroom:** `/dev/sda1` `79G` used / `96G` (`82%`), `18G` free.
