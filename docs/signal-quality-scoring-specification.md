# Signal Quality Scoring Specification (Stage 7)

**Date:** 2026-11-20  
**Module:** [index.ts](file:///home/deploy/Signal-engine/packages/core/src/index.ts) (`scoreOpportunity`, `quality-v1`)

---

## 1. Documented Components & Weights (`quality-v1`)

| Factor | Weight | Source |
|---|---:|---|
| `trendAlignment` | 0.20 | HTF EMA alignment vs signal direction |
| `marketStructure` | 0.15 | Causal swing/BOS structure alignment |
| `riskReward` | 0.15 | `min(1, rr / 4)` |
| `momentum` | 0.12 | RSI + MACD histogram alignment/slope |
| `volumeConfirmation` | 0.10 | Relative volume (`vol / SMA20`) |
| `supportResistance` | 0.10 | Proximity to confirmed S/R cluster in ATRs |
| `entryQuality` | 0.10 | Strategy-specific entry trigger quality |
| `volatilitySuitability` | 0.08 | ATR% bounded suitability |

- **Epistemic Disclaimer:** `quality-v1` is a deterministic heuristic index (`0..100`), **not** a calibrated probability of trade success.
