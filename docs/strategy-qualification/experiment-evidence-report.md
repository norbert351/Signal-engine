# Signal Engine — Experiment Monitoring & Continuous Evidence Report

**Report Date (UTC):** `2026-12-01` (Latest Monitoring Cycle: `2026-12-01T23:15:06.472Z` / `2026-12-02T00:15:06.472+01:00 Africa/Lagos`)
**Monitoring Version:** `exp-mon-v1`
**Overall Portfolio Status:** `HEALTHY` (0 execution failures, 0 duplicate snapshots, 0 configuration drift)

---

## 1. Protected Experiments & Schedule Verification

Verified directly in `signal_engine_staging.research_forward_experiments` and host `crontab -l` (UTC):

| Experiment ID | Strategy Reference | State | Frozen Config Hash | Cron Schedule (UTC) |
|---|---|---|---|---|
| `EXP-08-FORWARD-SHADOW-V1` | `MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED` | `RUNNING` | `b62f70677f206c08` | `2 * * * *` (hourly at `:02`) |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `HTF-A2-TREND-PULLBACK-SHORT:4h_SHORT:BFG_SL_MIN15_R6` | `RUNNING` | `f97254aabcaeb0b8` | `2 */4 * * *` (every 4h at `:02`) |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `NX-SWING-1D-DONCHIAN-TREND-V1:1.0.0:1d_DONCHIAN20` | `RUNNING` | `6c454019d7daddf2` | `8 0 * * *` (daily at `00:08`) |
| Monitoring Runner | `run_experiment_monitoring_cron.sh` | `ACTIVE` | — | `15 */2 * * *` (every 2h at `:15`) |

---

## 2. Daily Operational & Evidence Progress Summary

| Experiment | Unique Obs. Days | Target Days | Valid Snapshots (Dupes) | Accepted / Rejected Signals | Resolved / Unresolved | Operational Health | Statistical Readiness |
|---|---:|---:|---:|---:|---:|---|---|
| `EXP-08-FORWARD-SHADOW-V1` | `3` | `30` | `0` (`0`) | `4 / 13` | `3 / 1` | `HEALTHY_WITH_SIGNALS` | `INSUFFICIENT_EVIDENCE` (`3 < 30` days, `3 < 30` OOS) |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `8` | `30` | `0` (`0`) | `16 / 177` | `16 / 0` | `HEALTHY_WITH_SIGNALS` | `INSUFFICIENT_EVIDENCE` (`8 < 30` days, `16 < 30` OOS) |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `1` | `30` | `1` (`0`) | `0 / 0` | `0 / 0` | `HEALTHY_NO_SIGNALS` | `INSUFFICIENT_EVIDENCE` (`1 < 30` days, `0 < 30` OOS) |

---

## 3. Governance & Continuous Research Boundaries

1. **No Evidence Inflation:** Duplicate runs are deduplicated (`duplicates=0`); historical candles are never replayed as prospective shadow evidence.
2. **Separation of Concerns:** Operational health (`HEALTHY`) is strictly separated from statistical qualification (`false` across all 3 experiments), owner approval (`0` approved), and Telegram publication (`paused = true`, `TELEGRAM_DELIVERY_ENABLED` unset).
3. **Continuous Research Track:** Source-derived hypotheses (`SQ-*`, `NX-*`, `OSS-*`, `ORIG-*`) remain isolated in `RESEARCH_RETAINED` / `INSUFFICIENT_EVIDENCE` / `RETIRED` states until passing all historical + prospective gates.
