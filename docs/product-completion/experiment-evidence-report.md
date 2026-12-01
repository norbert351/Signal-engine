# Forward Experiment Monitoring & Evidence Management Report

## 1. Protected Experiment States (Verified Unchanged)
| Experiment | State | Frozen Hash | Cron Schedule |
| --- | --- | --- | --- |
| `EXP-08-FORWARD-SHADOW-V1` | `RUNNING` | `b62f70677f206c08` | `2 * * * *` |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `RUNNING` | `f97254aabcaeb0b8` | `2 */4 * * *` |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `RUNNING` | `6c454019d7daddf2` | `8 0 * * *` |

## 2. Monitoring Isolation & Cadence
- Monitoring runs every 2 hours (`15 */2 * * *`) via `scripts/run_experiment_monitoring_cron.sh` using least-privilege `signal_monitor` (`MONITORING_DATABASE_URL`, `DATABASE_URL` unset).
- Host cron timezone offset (`cronUtcOffsetMinutes`) ensures `EXP-09` (`2 */4 * * *`) and `EXP-10` (`8 0 * * *`) are evaluated accurately without false `DELAYED` alerts.
- `uniqueObservationDays` deduplicates same-day snapshots/signals and excludes invalid/stale records.
- `statisticallyQualifiedForLive` remains `false` for all experiments; `readyForResearchReevaluation` (`>=30` days and `>=30` resolved outcomes) only gates future research review.
