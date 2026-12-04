# Signal Engine — Strategy Improvement, Research Optimization & Prospective Evidence Final Report

**Final Classification:** **`STRATEGY IMPROVEMENT COMPLETE WITH LIMITATIONS`**

**Date (UTC):** `2026-12-04`
**Branch:** `research/strategy-improvement-and-evidence`
**Starting Commit:** `2cd694d9079f7f7c6fc6e77c8d3242df6bc62f65`

---

## 1. Executive Summary

- **Eligibility Security Fixed (`d217c6f`):** Resolved the Medium audit finding in `packages/core/src/strategy-selection-engine.ts` (`resolveAuthoritativeQualificationStatus` now fails closed to `INSUFFICIENT_EVIDENCE` for unknown, empty, prototype-key, or unrecognized strategy IDs, and `selectActionableSignal` enforces `evidenceComplete`, `evidenceStale`, and `configHash` integrity). `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` contains **37** entries (`22` `RETIRED`, `10` `INSUFFICIENT_EVIDENCE`, `4` `RESEARCH_RETAINED`, `1` `SHADOW_ONLY`, **`0` `QUALIFIED`**).
- **Controlled Improvement Framework & Research (`scripts/run_strategy_improvement_research.py`):** Evaluated **15** configurations (`4` parent baselines + `11` controlled `IMP-*` variants) across `19` symbols with `prefixInvarianceExactMatch = true` on all 15 and `autoApproveAllowed = false`.
- **Honest Qualification Result:** **0 of 15** configurations passed all authoritative quantitative gates. No strategy was forced to pass or automatically promoted.
- **Protected Shadow Experiments & Monitoring (`2026-12-04`):**
  - `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, `b62f70677f206c08`): `4/30` unique observation days (`5` accepted / `20` rejected, `5` resolved).
  - `EXP-09-HTF-A2-BFG-SHADOW-V1` (`RUNNING`, `f97254aabcaeb0b8`): `11/30` unique observation days (`23` accepted / `220` rejected, `18` resolved, `5` unresolved).
  - `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`RUNNING`, `6c454019d7daddf2`): `1/30` unique observation days — monitoring is **`DEGRADED`** (`MISSED_SCHEDULED_EXECUTION`) because `scripts/run_exp10_forward_shadow_cron.sh` lacks `+x` (`Permission denied` in `/tmp/exp10-forward-shadow.log` on Dec 2, Dec 3, Dec 4). Untouched per protected-experiment rules; requires owner-authorized `chmod +x`.
- **Telegram Authorization State:** `bot_runtime_state.telegram_signal_delivery.paused = true`, `TELEGRAM_DELIVERY_ENABLED` unset, `0` approved strategies.

---

## 2. Summary of Research & Diagnostic Results

| Family | Best Variant / Baseline | Cap / OOS | Exp20 / Exp30 | OOS PF20 | DD20 / DD30 | Cluster CI95 | Bonf. p | Key Limitation |
|---|---|---:|---|---|---|---|---:|---|
| Daily Pullback | `SQ-SWING-4H-DAILY-PULLBACK-V1` (`1833697ab6719b91`) | `487 / 125` | `+0.1101R` / `+0.0871R` | `1.170` | `18.44%` / `20.51%` | `[+0.0298, +0.3419]` | `0.1356` | Fails Bonferroni (`m=5`); `30bps DD = 20.51%` |
| Daily Pullback (Short) | `IMP-SWING-4H-PULLBACK-V4` (`4488476d6575ff1d`) | `250 / 66` | `+0.1637R` / `+0.1413R` | `1.199` | `18.69%` / `20.03%` | `[+0.0342, +0.4497]` | `0.1194` | Fails Bonferroni (`p_unadj=0.0239`) |
| Daily Pullback (Wide SL) | `IMP-SWING-4H-PULLBACK-V3` (`886b6005622da607`) | `418 / 105` | `+0.0967R` / `+0.0756R` | `1.170` | `16.82%` / `17.78%` | `[-0.0029, +0.2913]` | `0.2713` | CI barely crosses zero |
| Donchian | `IMP-SWING-1D-DONCHIAN-V2` (`ecbb65082df4a0e0`) | `117 / 35` | `+0.1147R` / `+0.1039R` | `1.517` | `9.46%` / `9.73%` | `[-0.1442, +0.4378]` | `1.0` | `TRXUSDT=61.85%`; CI crosses zero |
| Volatility Expansion | `SQ-INTRA-1H-VOL-EXP-V1` (`74ee6cb3da14bfb4`) | `105 / 32` | `+0.1384R` / `+0.0949R` | `0.557` | `13.44%` / `14.89%` | `[-0.1758, +0.4976]` | `1.0` | Recent OOS collapse (`0.557`) |
| Ichimoku | `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` (`c2699deb390831fc`) | `97 / 27` | `+0.0388R` / `+0.0292R` | `1.743` | `14.05%` / `14.44%` | `[-0.1852, +0.3669]` | `1.0` | Sample `< 100/30`; `ARBUSDT=240.91%` |

- **Portfolio Interaction:** Unfiltered combination of the 4 parent baselines yields `796` trades, `+80.4770R`, and `29.11%` combined maximum drawdown (low daily correlations `-0.0211` to `+0.1190`, but uncoordinated stacking exceeds `20%` DD).

---

## 3. Build, Test & Independent Audit Results

- `pnpm build`: **5/5 packages succeeded**
- `pnpm --filter @signal-engine/core test`: **39 files, 207/207 passed**
- `pnpm --filter @signal-engine/api test`: **7 files, 43/43 passed**
- `DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test pnpm --filter @signal-engine/worker test`: **11 files, 80/80 passed**
- `python3 -m unittest discover -s tests -p "test_*.py"`: **26/26 passed**
- `MONITORING_DATABASE_URL=postgresql://test:test@127.0.0.1:15532/signal_test node --test scripts/experiment_monitoring_runner.test.mjs`: **6/6 passed**
- **Independent Audit:** **0 Critical, 0 High**, 2 Medium (clarified in `strategy-diagnostic-report.md`), 1 Low (documented).

---

## 4. Recommended Next Research Actions

1. **Owner-Authorized `EXP-10` Cron Fix:** Run `chmod +x /home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cron.sh` (without backfilling Dec 2–4) so daily `EXP-10` shadow collection resumes cleanly.
2. **Continue Prospective Shadow Collection:** Allow `EXP-08` (`4/30`), `EXP-09` (`11/30`), and `EXP-10` (`1/30`) to reach `30+` unique observation days and `30+` resolved outcomes.
3. **Optional Prospective Shadow Registration for `SQ-SWING-4H-DAILY-PULLBACK-V1` / `IMP-SWING-4H-PULLBACK-V4`:** If desired, register a separate `SHADOW_ONLY` experiment to collect prospective out-of-sample evidence without changing frozen historical thresholds.
