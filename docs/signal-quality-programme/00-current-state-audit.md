# Phase 0: Baseline Architecture & Evidence Audit

**Audit Date (UTC):** 2026-11-30  
**Branch:** `feat/crypto-signal-pipeline` (HEAD `12401f3`)  
**Protected Experiments Verified:**
- `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`, `RUNNING`, started `2026-11-21T08:09:40Z`)
- `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`, `RUNNING`, started `2026-11-21T21:18:53Z`)
- `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`6c454019d7daddf2`, `OWNER_APPROVED`, `started_at = NULL`, NOT RUNNING, no cron, `EXP10_ENABLED` unset)
- `TONUSDT`: `enabled = false, available = false`; all `12` next-gen strategies `DISABLED`; `tradingExecution = false`.

---

## 1. Live Environment & Database Inventory

- **VPS:** 4 vCPUs, `7.8 GiB` RAM (`3.3 GiB` available), `4.0 GiB` swap (`446 MiB` free), load `4.22, 4.34, 4.09`, `CPU PSI avg60 = 52.06%`, `Memory PSI avg60 = 0.02%`.
- **Staging `market_candles` (`19` enabled `binance_usdm` symbols):**
  - `15m`: `1,333,040` bars (~2y)
  - `1h`: `499,700` bars (~3y)
  - `4h`: `124,925` bars (~3y)
  - `1d`: `20,824` bars (~3y)
  - `1m`: `778,038` bars, `5m`: `156,562` bars
- **Trading Knowledge Base:** `7` sources (`wade-fx-setups`, `candlestick-trading-bible`, `emperorbtc-manual`, `emperorbtc-stop-loss`, `rayner-reversal`, `smart-money-concepts`, `emperorbtc-strategy-image`), `614` chunks, `7` rules, `4` conflicts.

---

## 2. Existing Capabilities vs Programme Gaps

| Domain | Existing Modules | Identified Gaps for Programme |
| :--- | :--- | :--- |
| **Market-Data Integrity** | `validateForwardCandles` (`forward-shadow-engine.ts`), `sanitizeDonchianCandles` (`donchian-swing.ts`), `verify_nextgen_data_quality.py` | No unified TS `assessMarketDataIntegrity()` with measurable quality score, volume-anomaly & price-jump (`> k*ATR`) flags, or cross-timeframe consistency (`15m`/`1h`/`4h`/`1d`). |
| **Market Regime** | `detectMarketRegimeV2` (`regime-engine-v2.ts`), `regime-transition.ts` | Missing canonical 10-regime taxonomy (`HIGH_VOLATILITY`, `LOW_VOLATILITY_COMPRESSION`, `VOLATILITY_EXPANSION`, `UNCLASSIFIED`), Donchian width, hysteresis anti-whipsaw, and independent feature-usefulness evaluation. |
| **Multi-Timeframe Structure** | `market-structure.ts`, `multi-timeframe.ts` | Needs causal pivot confirmation (`rightBars` delay), explicit BOS/ChoCH/sweep/OB/FVG definitions with zero lookahead, and unified `15m/1h/4h/1d` alignment + disagreement tracking. |
| **Signal Quality & Calibration** | `rankSignals` (`signal-ranking.ts`) | `qualityScore` is currently an opaque scalar; lacks 13-component decomposition, train-frozen weights, OOS probability calibration (Brier/log-loss/ECE + `INSUFFICIENT CALIBRATION EVIDENCE`), and 14-code `SignalRejectionEngine`. |
| **Entry/Exit & Portfolio Risk** | `cost-model.ts`, `risk-engine.ts`, `portfolio-accounting.ts`, `exp10-analytics.ts` | Needs unified MFE/MAE & entry-delay analyzer, correlated sector/beta group caps, and leave-one-symbol-out robustness diagnostics. |
| **AI & Knowledge Base** | `trading-knowledge.ts`, `deepseek-research.ts`, `agent-evaluation.ts` | Must ensure every explanation binds chunk/page, conflict notice, and implementation-vs-advisory tag while preserving strict AI read-only guardrails. |
| **Dashboard & OPS** | `dashboard.controller.ts`, `monitoring.ts` | Needs programme signal-quality/calibration/regime/rejection summaries and structured correlation-ID health diagnostics without altering `EXP-08`/`09`/`10`. |
