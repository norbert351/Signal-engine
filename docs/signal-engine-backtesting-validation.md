# Signal Engine Backtesting Validation (Stage 9)

**Date:** 2026-11-20  
**Branch:** `feat/complete-signal-generation-engine`  
**Job:** `full-signal-val-v1` (`exit_code = 0`, `peak_rss_mb = 149.11`)  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto perpetuals, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Methodology & Integrity Controls
- **Chronological Replay:** `1h` entry (`4h` HTF) evaluated strictly on closed candles (`closeTime <= sigTime`), next-bar execution, `48h` max hold, conservative intrabar tie-break (stop-loss checked before take-profit), `10 bps` round-trip cost, `1%` risk per trade.
- **Splits:** `70%` chronological Train / `30%` chronological OOS + `4`-fold walk-forward.
- **Forex/Metals:** Excluded (`0` candles; Twelve Data quota protected at `718/800`).
