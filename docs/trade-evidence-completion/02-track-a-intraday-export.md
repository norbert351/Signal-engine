# 02. Track A Intraday Trade Evidence Export

**Runner:** `scripts/run_trade_evidence_programme.py`  
**Artifact:** `research/trade_evidence_completion/track_a_intraday_export.json`  
**Status:** COMPLETE (`6/6` Track A Intraday strategies exported, `31,519` raw Track A trades)

## 1. Track A Reconciliation vs `track_a_intraday_results.json`

| Strategy | Config Hash | Raw Exported | Admitted (Replay) | Hist. Capped | OOS (Replay / Hist.) | Expectancy Diff (20bps) |
|---|---|---:|---:|---:|---:|---:|
| `NX-INTRA-1H-MS-REGIME-V1` | `0dec86bdd8f86d90` | 181 | 167 | 167 | 36 / 36 | `0.0000R` |
| `NX-INTRA-1H-OB-CHOCH-V1` | `3ad673d7ccd587e7` | 5,973 | 2,106 | 2,104 | 496 / 496 | `-0.0008R` |
| `NX-INTRA-1H-EMA-PULLBACK-V1` | `5cd17045420312fa` | 4,359 | 1,779 | 1,779 | 429 / 434 | `+0.0006R` |
| `NX-INTRA-1H-VWAP-SR-CROSS-V1` | `848f8f53f0ac1a2c` | 8,167 | 2,741 | 2,740 | 682 / 684 | `-0.0018R` |
| `NX-INTRA-15M-SWEEP-BMS-V1` | `5f77cd98e7b1c250` | 503 | 418 | 414 | 118 / 115 | `+0.0031R` |
| `NX-INTRA-15M-VOL-BREAKOUT-V1` | `2e1717b5e363aa45` | 12,336 | 4,373 | 4,369 | 1,120 / 1,123 | `-0.0014R` |

**Explanation of 1–4 trade differences:** `track_a_intraday_results.json` was evaluated at `2026-11-29T22:57:45Z`, whereas `market_candles` continued live ingestion through `2026-12-01T00:00Z` (~25h of additional `15m`/`1h` candles, shifting `int(n * 0.75)` OOS boundaries by 1–3 bars). All 6 strategies remain `DISABLED` (`qualified: false`).
