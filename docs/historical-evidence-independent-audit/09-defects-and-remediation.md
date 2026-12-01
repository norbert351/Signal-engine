# 09. Defects Found & Remediation Log

1. **Archive deduplication trusted unverified existing objects (`scripts/historical_archive.py`)** — *Medium*: Verified existing `.jsonl.zst` SHA-256 before deduplication; quarantines corrupt objects automatically.
2. **Archive verifier ignored `snapshotChecksum`, duplicate object refs, and symbol/timeframe counts (`scripts/historical_archive.py`)** — *High*: Added `_compute_snapshot_checksum`, duplicate object reference guard, and per-symbol/timeframe count validation.
3. **Non-atomic archive restoration (`scripts/historical_archive.py`)** — *Medium*: Added temp-file atomic `os.replace` restoration and `quarantine_corrupt_snapshot`.
4. **Resolving-1m-bar opposite-wick causality (`packages/core/src/historical-archive.ts`)** — *High*: If the resolving 1m candle hits TP (or SL) and its opposite wick exceeds prior extremes, that side is now classified `BOUNDED` rather than `EXACT`. (All `135` prior trades were independently verified `0` affected.)
5. **1m candle window budget estimation & overrun (`packages/core/src/historical-archive.ts`, `scripts/run_historical_preservation_programme.py`)** — *Medium*: Fixed `+ 60` -> `period_ms // 60_000` and added hard cumulative `max_1m_candles` stop to prevent the `+305` (`100,305 / 100,000`) examined-candle overrun.
