# 05 — Read-Only Research API Documentation and Final Research Decision

## 1. Read-Only Research Endpoints (`apps/api/src/research.controller.ts`)

Added three read-only endpoints (all enforce `tradingExecution: false`, `autoApproveAllowed: false`, zero DB writes, zero Telegram notifications):

1. `GET /api/v1/research/multi-strategy/specs`  
   Returns the 5 independent strategy specifications (`ALPHA-TREND-PULLBACK-V1`, `ALPHA-LIQUIDITY-SWEEP-V1`, `ALPHA-BREAKOUT-RETEST-V1`, `ALPHA-SR-REJECTION-V1`, `ALPHA-VOL-COMPRESSION-V1`), their timeframe rationales, cost assumptions, and isolation from `EXP-08-FORWARD-SHADOW-V1`.
2. `GET /api/v1/research/multi-strategy/validation`  
   Returns the reproducible historical validation summary (`datasetSha256`, `evaluatedSymbolBars`, `rawSignalsByStrategy`, and per-strategy qualification statuses/failed gates).
3. `GET /api/v1/research/multi-strategy/evaluate-preview?symbol=BTCUSDT`  
   Evaluates newly completed Binance USD-M public `1h` + causal `4h` candles in real time (blocking `TONUSDT`), returning strategy name/version, direction, timeframe, entry, stop-loss, targets, R:R, market regime, 4h context, confirmation conditions, rejection reasons, non-probabilistic `evidenceScore` + `evidenceMethodology`, and `outcomeStatus: "AWAITING_OUTCOME"`.

---

## 2. Classification of Strategies

| Category | Strategies | Count |
| :--- | :--- | ---: |
| **Implemented & Unit-Tested** | `ALPHA-TREND-PULLBACK-V1`, `ALPHA-LIQUIDITY-SWEEP-V1`, `ALPHA-BREAKOUT-RETEST-V1`, `ALPHA-SR-REJECTION-V1`, `ALPHA-VOL-COMPRESSION-V1` | 5 |
| **Historically Tested (365d, 19 Symbols)** | All 5 `ALPHA-*-V1` families | 5 |
| **Statistically Qualified** | None (`0/5`; all 5 failed mandatory gates as `DEGRADED`) | **0** |
| **Awaiting Prospective Validation** | `EXP-08-FORWARD-SHADOW-V1` (`RESEARCH_CANDIDATE`, independent, unchanged) | **1** |

---

## 3. Final Research Decision & Safety Confirmation

- **Decision:** Keep all 5 `ALPHA-*-V1` strategies in **`DEGRADED` / non-qualified research status**. Do not lower qualification gates, do not tune parameters post-hoc on OOS data, and do not launch new forward-shadow experiments for them.
- **Safety & Isolation Verified:**
  - `EXP-08-FORWARD-SHADOW-V1` remains `RUNNING` (`b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`, `0` forward signals, cron `2 * * * *` untouched).
  - `tradingExecution = false`, `autoApproveAllowed = false`, `TONUSDT` disabled, `0` Twelve Data credits spent, `.env.staging` untouched, no production Telegram/trading/deployment, no `main` merge.
