# Portfolio Interaction & Combined Exposure Study

**Date (UTC):** `2026-12-04`
**Scope:** Hypothetical daily-R correlation and combined drawdown across the 4 parent baselines (`SQ-SWING-4H-DAILY-PULLBACK-V1`, `NX-SWING-1D-DONCHIAN-TREND-V1`, `SQ-INTRA-1H-VOL-EXP-V1`, `OSS-SWING-1D-ICHIMOKU-CLOUD-V1`).

---

## 1. Daily Hypothetical Return Correlation Matrix

| Strategy | `4H-DAILY-PULLBACK` | `1D-DONCHIAN` | `1H-VOL-EXP` | `1D-ICHIMOKU` |
|---|---:|---:|---:|---:|
| `SQ-SWING-4H-DAILY-PULLBACK-V1` | `1.0000` | `0.0104` | `0.0456` | `-0.0211` |
| `NX-SWING-1D-DONCHIAN-TREND-V1` | `0.0104` | `1.0000` | `0.0169` | `0.1190` |
| `SQ-INTRA-1H-VOL-EXP-V1` | `0.0456` | `0.0169` | `1.0000` | `0.0223` |
| `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` | `-0.0211` | `0.1190` | `0.0223` | `1.0000` |

---

## 2. Combined Portfolio Risk Finding

- **Unfiltered Combined Replay:** `796` trades, `+80.4770R` total hypothetical net R (20 bps), **`29.11%` combined maximum drawdown** (exceeds the `20%` single-strategy drawdown ceiling!).
- **Interpretation:** Even though pairwise daily-R correlations are low (`-0.0211` to `+0.1190`), stacking 4 uncoordinated strategies without a global concurrent-position cap increases aggregate drawdown (`29.11%` vs `13.44%–18.44%` individually). Portfolio aggregation **cannot** mask individual strategy qualification failures.
