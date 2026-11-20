# Market Regime Transition Analysis (Stage 6)

**Date:** 2026-11-20  
**Module:** [regime-engine-v2.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.ts)  
**Subject:** `ema-trend-pullback` `1h` (`436` trades, `20 bps`)

---

## 1. Stable Regime vs Recent Transition (`<= 3` Bars)

| Regime Context | Trades | Win Rate | PF (`20 bps`) | Avg Net R | Comp Return | Max DD | 95% Block CI |
|---|---:|---:|---:|---:|---:|---:|---|
| `RECENT_TRANSITION` (trend or structure changed within 3 bars) | `292` | `42.81%` | `1.2447` | `+0.1352R` | `+44.19%` | `24.37%` | `[-0.0833, +0.3484]` |
| `STABLE` (no trend/structure change in prior 3 bars) | `144` | `40.97%` | `1.0534` | `+0.0303R` | `+3.13%` | `19.93%` | `[-0.2446, +0.3365]` |

**Key Finding:** Contrary to the naive hypothesis that regime transitions always hurt pullbacks, `ema-trend-pullback` `1h` actually captures `67%` of its signals (`292/436`) shortly after a trend/structure shift (`PF 1.2447`), whereas requiring a `STABLE` regime cuts `OOS` trades to `29` (`< 30` minimum, `INSUFFICIENT_SAMPLE`) and drops PF to `1.0534`.
