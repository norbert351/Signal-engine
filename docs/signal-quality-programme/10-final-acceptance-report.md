# Phase 9: Signal Quality Programme — Final Acceptance Report

**Completion Date (UTC):** 2026-11-30  
**Branch:** `feat/crypto-signal-pipeline`  
**Status:** **STOPPED AT FINAL OWNER CHECKPOINT** (`tradingExecution = false`, all `8` new candidates + `12` next-gen strategies `DISABLED`, `EXP-10` `OWNER_APPROVED` and `NOT RUNNING`).

---

## 1. Acceptance Criteria Checklist (`15/15 PASS`)

| # | Criterion | Status | Evidence |
| :--- | :--- | :--- | :--- |
| 1 | Market-data integrity measurable | **PASS** | `assessMarketDataIntegrity` & `assessCrossTimeframeConsistency` (`data-integrity.ts`) |
| 2 | Market regime classification deterministic | **PASS** | 10-regime taxonomy with hysteresis & feature usefulness (`regime-intelligence.ts`) |
| 3 | Multi-timeframe structure reproducible | **PASS** | Causal pivots (`rightBars` delay), BOS/ChoCH/sweep/FVG, MTF alignment (`mtf-structure.ts`) |
| 4 | Signal scoring explainable | **PASS** | 13-component frozen-weight scorer + `snapshotHash` (`signal-quality-engine.ts`) |
| 5 | Probability calibrated or explicitly unavailable | **PASS** | Brier/log-loss/ECE/reliability bins + `INSUFFICIENT CALIBRATION EVIDENCE` (`n < 30`) |
| 6 | Rejection reasons traceable | **PASS** | All `14` standardized rejection codes (`evaluateSignalRejections`) |
| 7 | Cost-adjusted performance measured | **PASS** | `20 bps` & `30 bps` + `1.0 bps/8h` funding across all 8 hypotheses (`validation_results.json`) |
| 8 | Portfolio concentration visible | **PASS** | `evaluatePortfolioRiskAndConcentration` + `LOSO` (leave-top-symbol-out) metrics |
| 9 | Research hypotheses pre-registered | **PASS** | 8 SHA-256 frozen hypotheses (`strategy_hypotheses.json`) |
| 10 | Statistical correction intact | **PASS** | Bonferroni `alpha = 0.05/8 = 0.00625` preserved; `0/8` qualified |
| 11 | AI cannot override deterministic decisions | **PASS** | `enforceAiReadOnlyGuard` (`ai-kb-guard.ts`) + citation enforcement |
| 12 | Dashboard distinguishes research vs validated | **PASS** | `@Get("signal-quality/summary")` in `dashboard.controller.ts` |
| 13 | Existing experiments intact | **PASS** | `EXP-08` (`b62f70677f206c08:RUNNING`), `EXP-09` (`f97254aabcaeb0b8:RUNNING`), `EXP-10` (`6c454019d7daddf2:OWNER_APPROVED:NULL`) |
| 14 | All relevant regression tests pass | **PASS** | `pnpm -r build` (5/5), `core` (`30`/`159`), `api` (`6`/`38`), `worker` (`9`/`59`), Python (`10/10`) |
| 15 | Documentation & runbooks complete | **PASS** | `docs/signal-quality-programme/00..10` + `research/signal_quality/*.json` |

---

## 2. Commit History on `feat/crypto-signal-pipeline`
- `cfeecc6` — Phase 0 baseline architecture & evidence audit (`00-current-state-audit.md`)
- `23bb195` — Phases 1–4 core modules (`data-integrity.ts`, `regime-intelligence.ts`, `mtf-structure.ts`, `signal-quality-engine.ts`, `entry-exit-portfolio-risk.ts`, tests & docs `01..05`)
- `70dcb83` — Phases 5–6 pre-registered hypotheses & validation (`strategy_hypotheses.json`, `validation_results.json`, docs `06..07`)
- Current commit — Phases 7–9 AI/KB guard, dashboard summary, tests & acceptance (`ai-kb-guard.ts`, docs `08..10`)

---

## 3. Known Limitations & Recommendations
- **Host CPU PSI (`avg60 = 61.19%` post-build):** Shared host with co-located services; `3.2 GiB` available RAM (`Mem PSI avg60 = 0.02%`). Heavy research jobs must remain sequential via `flock` + `nice -n 10`.
- **Next Recommended Phase (Awaiting Explicit Owner Authorization):**
  1. Authorize starting `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`state = RUNNING`, `EXP10_ENABLED = true`, daily `00:08 UTC` cron), **and/or**
  2. Authorize parity implementation + prospective shadow readiness audit for `SQ-SWING-4H-DAILY-PULLBACK-V1` (`13/14` gates passed, `PF20 = 1.17`, `LOSO = +0.0857R`, positive in 2024/2025/2026).
