# 05 — Qualification Gates and Final Strategy Decisions

## 1. Qualification Gate Summary (`evaluateQualificationMaturity`)

- **Statistically Qualified (`QUALIFIED_FOR_REVIEW`):** **`0 / 12`**
- **`RESEARCH_CANDIDATE` (Passed PF, OOS PF, Walk-Forward, Symbol Consistency; Failed `maxDrawdownPct <= 20%`):** **`2 / 12`**
  1. `HTF-A2-TREND-PULLBACK-SHORT` (`Overall PF = 1.1085`, `OOS PF = 1.8777`, `WF = 3/6`, `N_eff = 319`, **Failed:** `maxDrawdownPct = 35.50% > 20%`)
  2. `HTF-C1-TREND-ALIGNED-SR-REV` (`Overall PF = 1.0072`, `OOS PF = 1.2442`, `WF = 3/6`, `N_eff = 400`, **Failed:** `maxDrawdownPct = 40.90% > 20%`)
- **`FAILED` (`4 / 12`):** `HTF-A1-TREND-PULLBACK-LONG`, `HTF-A3-DEEP-STRUCTURAL-RECLAIM`, `HTF-B1-RANGE-BREAKOUT-RETEST`, `HTF-B3-1D-ALIGNED-BO-RETEST`.
- **`DEGRADED` (`3 / 12`):** `HTF-B2-DIRECT-COMPRESSION-BO`, `HTF-C3-DAILY-LEVEL-REJECTION`, `HTF-D1-SWEEP-RECLAIM-DISPLACE`.
- **`INSUFFICIENT_SAMPLE` (`3 / 12`):** `HTF-C2-COUNTERTREND-SR-EXTREME` (`76` trades), `HTF-D2-MAJOR-POOL-SWEEP-1D` (`25` trades), `HTF-D3-SWEEP-EXHAUSTION-CONTRA` (`67` trades).

---

## 2. Classification & Next Steps

| Category | Hypotheses | Action |
| :--- | :--- | :--- |
| **Implemented & Tested** | All `12` `HTF-*-*` hypotheses | Complete |
| **Historically Promising (`RESEARCH_CANDIDATE`)** | `HTF-A2-TREND-PULLBACK-SHORT`, `HTF-C1-TREND-ALIGNED-SR-REV` | Retain as `RESEARCH_CANDIDATE` (`autoApproveAllowed = false`); requires portfolio risk-sizing / drawdown-control research (`<= 20%` DD) before any forward-shadow proposal. |
| **Statistically Qualified** | None (`0/12`) | No gates lowered |
| **Awaiting Prospective Validation** | `EXP-08-FORWARD-SHADOW-V1` (only) | No new forward-shadow experiment started without separate owner authorization. |

---

## 3. Safety & Isolation Confirmation
- `EXP-08-FORWARD-SHADOW-V1` remained `RUNNING` (`b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`), untouched.
- `tradingExecution = false`, `autoApproveAllowed = false`, all existing strategies disabled/unapproved, `TONUSDT` disabled, `.env` untouched, no production Telegram/trading/deployment, no `main` merge.
