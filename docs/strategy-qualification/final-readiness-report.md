# Signal Engine — Final Strategy Qualification & Controlled Telegram Launch Readiness Report

**Final Classification:** **`RESEARCH QUALIFICATION COMPLETE WITH LIMITATIONS`**

**Date (UTC):** `2026-12-02`
**Branch:** `research/strategy-qualification-and-telegram-launch`
**Base HEAD:** `f9ba0241dfe10687ca72b0e055388b76a9dd05c6`

---

## 1. Strategies Reviewed & Portfolio Classification (34 Registry Strategies)

- **Total Audited (`FROZEN_STRATEGY_ELIGIBILITY_REGISTRY`):** **34 strategies** (`0` `QUALIFIED_FOR_REVIEW`, `0` `APPROVED_FOR_TELEGRAM`).
- **Retired (`RETIRED`, 22 strategies — `REJECT`):**
  - 6 Original Technical (`ema-trend-pullback`, `market-structure-continuation`, `range-breakout-retest`, `support-resistance-rejection`, `trend-reversal-momentum`, `volatility-expansion-breakout`).
  - 9 NextGen (`NX-INTRA-15M-SWEEP-BMS-V1`, `NX-INTRA-15M-VOL-BREAKOUT-V1`, `NX-INTRA-1H-EMA-PULLBACK-V1`, `NX-INTRA-1H-MS-REGIME-V1`, `NX-INTRA-1H-OB-CHOCH-V1`, `NX-INTRA-1H-VWAP-SR-CROSS-V1`, `NX-SWING-4H-MS-BOS-V1`, `NX-SWING-4H-OB-MITIGATION-V1`, `NX-SWING-4H-STAGE-REV-V1`).
  - 4 Signal Quality (`SQ-INTRA-1H-BOS-RETEST-V1`, `SQ-INTRA-1H-SWEEP-REV-V1`, `SQ-SWING-4H-BOS-RETEST-V1`, `SQ-SWING-4H-FVG-MITIGATION-V1`).
  - 3 Original/External Catalogue (`ORIG-INTRA-4H-COMPRESSION-BREAK-V1`, `OSS-SWING-4H-BB-KC-SQUEEZE-V1`, `OSS-SWING-4H-SUPERTREND-ATR-V1`).
- **Insufficient Evidence (`INSUFFICIENT_EVIDENCE`, 7 strategies — `CONTINUE RESEARCH`):**
  - `SQ-SWING-1D-VOL-EXP-TREND-V1` (`69` capped / `20` OOS), `SQ-SWING-1D-SWEEP-CONT-V1` (`56` capped / `15` OOS), `ORIG-SWING-1D-TSMOM-VOL-TARGET-V1` (`29` OOS), `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` (`24` OOS), and 3 Event strategies (`fed-rate-surprise` / `pre-event-positioning`, `cpi-momentum-breakout` / `post-event-momentum`, `nfp-volatility-expansion` / `post-event-reversal`; `0` `event_backtest_runs`).
- **Retained for Continued Research (`RESEARCH_RETAINED`, 4 strategies):**
  - `SQ-SWING-4H-DAILY-PULLBACK-V1` (#1 Priority, `78/100`): `485` capped / `123` OOS, `oosPf20=1.1750`, `clusterCi95=[+0.0321, +0.3420]`, `WF=1.0`, `prefixInvariance=PASS`, positive in `2024/2025/2026` and excl. top 3 trades (`+0.0928R`), **but fails Bonferroni** (`p=0.027153 > 0.00625`) and `30bps MaxDD = 20.51%`.
  - `SQ-INTRA-1H-VOL-EXP-V1` (`56/100`): fails `oosPf20=1.05 < 1.15`, `RANGE` regime (`-0.3566R`), and `excl_2024` LOYO (`-0.0469R`).
  - `NX-SWING-1D-PULLBACK-SWING-V1` (`48/100`): fails `totalTrades=99 < 100`, `oosTrades=28 < 30`, `oosPf20=1.0742`.
  - `NX-SWING-4H-EMA-TREND-V1` (`22/100`): fails `oosExp20=-0.0562R`, `overallPf30=0.997`, `maxDd=20.41%`.
- **Shadow Only (`SHADOW_ONLY`, 1 strategy):**
  - `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`, #2 Priority, `72/100`): `108` capped / `33` OOS, `oosPf20=1.9430`, `maxDd=9.03%`, **but** `TRXUSDT = 38.44%` of net R, PCG32 `clusterCi95=[-0.0183, +0.5986]` crosses zero, and `bonferroniPValueM12=0.463576 > 0.004167`.
- **Strategies Passing All Statistical Gates / Ready for Owner Review:** **0**.

---

## 2. Active Forward Shadow Experiments (`signal_engine_staging`)

- `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, `b62f70677f206c08`): `3/30` unique observation days (`4` accepted / `13` rejected, `3` resolved).
- `EXP-09-HTF-A2-BFG-SHADOW-V1` (`RUNNING`, `f97254aabcaeb0b8`): `8/30` unique observation days (`16` accepted / `177` rejected, `16` resolved).
- `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`RUNNING`, `6c454019d7daddf2`): `1/30` unique observation days (`0` signals).
- Monitoring runner (`exp-mon-v1`, `15 */2 * * *` UTC): `HEALTHY` (`0` execution failures, `0` duplicates).

---

## 3. Controlled Telegram Launch Readiness & Security Findings

- **Infrastructure & Simulation:** Private Telegram acceptance passed (`provider_message_id: "30"` + `TP1_HIT` reply `"31"`), `formatCryptoSignalHtml` updated with `signalId`, `createdAt`, `candleCloseTime`, and `Invalidation:`, and all 9 private launch-simulation scenarios verified in `apps/worker/src/telegram-launch-simulation.spec.ts`.
- **Public Delivery State:** Remains **PAUSED** (`bot_runtime_state.telegram_signal_delivery.paused = true`, `TELEGRAM_DELIVERY_ENABLED` unset, `0` approved strategies).
- **Independent Audit:** **0 Critical, 0 High**, 1 Medium (`resolveAuthoritativeQualificationStatus` unregistered-ID fallback documented), 2 Low (resolved in docs).

---

## 4. Exact Test & Build Results

- `pnpm build`: **5/5 packages succeeded**
- `pnpm --filter @signal-engine/core test`: **38 files, 204/204 passed**
- `pnpm --filter @signal-engine/api test`: **7 files, 43/43 passed**
- `DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test pnpm --filter @signal-engine/worker test`: **11 files, 80/80 passed** (includes `telegram-launch-simulation.spec.ts`)
- `python3 -m unittest discover -s tests -p "test_*.py"`: **26/26 passed**
- `MONITORING_DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test node --test scripts/experiment_monitoring_runner.test.mjs`: **6/6 passed**

---

## 5. Deliverables Index

1. [portfolio-baseline.md](portfolio-baseline.md)
2. [candidate-priority-report.md](candidate-priority-report.md)
3. [independent-validation-report.md](independent-validation-report.md)
4. [strategy-qualification-report.md](strategy-qualification-report.md)
5. [telegram-launch-readiness.md](telegram-launch-readiness.md)
6. [experiment-evidence-report.md](experiment-evidence-report.md)
7. [independent-audit-report.md](independent-audit-report.md)
8. [final-readiness-report.md](final-readiness-report.md)
9. [owner-approval-packages/](owner-approval-packages/README.md) & [publication-configs/](publication-configs/SQ-SWING-4H-DAILY-PULLBACK-V1.template.json)
