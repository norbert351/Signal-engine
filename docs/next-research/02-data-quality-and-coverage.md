# Phase C2: Data Quality & Coverage Report

**Verification Script:** [verify_nextgen_data_quality.py](file:///home/deploy/Signal-engine/scripts/verify_nextgen_data_quality.py)  
**Machine-Readable Report:** [data_quality_report.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/data_quality_report.json)

---

## 1. Integrity Verification Summary

| Check | Scope | Result |
| :--- | :--- | :--- |
| Series checked | `19` enabled `crypto_perpetual` symbols × `4` timeframes (`15m`, `1h`, `4h`, `1d`) | **`76` / `76` series present** |
| Duplicate `(instrument_id, timeframe, open_time)` groups | Entire `market_candles` table (`2,885,108` rows) | **`0` duplicates** |
| Missing bars / timestamp gaps | Expected vs actual bar counts across all `76` series | **`0` missing bars** |
| OHLC / Volume invariants (`<= 0`, `high < max`, `low > min`, `vol < 0`) | All `76` series | **`0` invalid rows** |
| Timestamp bar alignment (`open_time % period == 0`) | All `76` series | **`0` unaligned bars** |
| Excluded symbol check (`TONUSDT`) | `instruments` table | **`enabled = false, available = false`** |
| Protected experiments (`EXP-08`, `EXP-09`) | `research_forward_experiments` | **`b62f70677f206c08` & `f97254aabcaeb0b8` (`RUNNING`, intact)** |

---

## 2. Per-Timeframe Coverage Matrix

- **`15m` (Track A):** `19` symbols × `70,083–70,084` bars (`2024-11-29 21:45` .. `2026-11-29 22:30` UTC), `0` gaps.
- **`1h` (Track A):** `19` symbols × `26,281` bars (`2023-11-30 21:00` .. `2026-11-29 21:00` UTC), `0` gaps.
- **`4h` (Track B):** `19` symbols × `6,570` bars (`2023-11-30 20:00` .. `2026-11-29 16:00` UTC), `0` gaps.
- **`1d` (Track B):** `19` symbols × `1,095` bars (`2023-11-30 00:00` .. `2026-11-28 00:00` UTC), `0` gaps.
