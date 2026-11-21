# 12 — Final Strategy Decisions

| Strategy ID | Decision | Rationale |
| :--- | :--- | :--- |
| `ALPHA-TREND-PULLBACK-V1` | **`DEGRADED_RETAIN_FOR_REFERENCE`** | Near-zero `0 bps` gross edge (`PF = 1.0334`) wiped out by `0.1440R/trade` cost drag; all 3 recovery hypotheses (`REC-A1..A3`) failed `overallPf >= 1.0` and `maxDD <= 20%`. Cease further `1h` tuning. |
| `ALPHA-LIQUIDITY-SWEEP-V1` | **`REJECTED`** | Negative gross expectancy even at `0 bps` (`PF = 0.8508`, `-0.0971R`); neither stronger wick rejection (`REC-B1`) nor major pool filtering (`REC-B2`) recovered positive expectancy. |
| `ALPHA-BREAKOUT-RETEST-V1` | **`DEGRADED_RETAIN_FOR_REFERENCE`** | Minimal `0 bps` gross edge (`PF = 1.0166`) overwhelmed by `0.1868R/trade` cost drag; tighter consolidation (`REC-C1`) and volume (`REC-C2`) remained `< 1.0` PF. Cease further `1h` tuning. |
| `ALPHA-SR-REJECTION-V1` | **`DEGRADED_RETAIN_FOR_REFERENCE`** | Minimal `0 bps` gross edge (`PF = 1.0221`) overwhelmed by `0.2202R/trade` cost drag; widened stops (`REC-D1`) and trend alignment (`REC-D2`) remained `< 0.82` PF. Cease further `1h` tuning. |
| `ALPHA-VOL-COMPRESSION-V1` | **`REJECTED`** | Negative gross expectancy even at `0 bps` (`PF = 0.9318`, `-0.0442R`); volatility-filtered (`REC-E1`) and `LONG`-only (`REC-E2`) variants failed OOS (`PF = 0.9630` / `0.6994`). |

---

## Safety & Isolation Confirmation
- `EXP-08-FORWARD-SHADOW-V1` remains `RUNNING` (`b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`), completely untouched.
- `tradingExecution = false`, `autoApproveAllowed = false`, all original & event strategies disabled/unapproved, `TONUSDT` disabled, `.env` untouched, no production Telegram/trading/deployment, no `main` merge.
