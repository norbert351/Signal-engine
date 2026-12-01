# Execution, Schedule & Evidence Quality Monitoring

## 1. Monitored Experiment Registry (`DEFAULT_MONITORED_EXPERIMENT_REGISTRY`)

| Experiment ID | Expected Hash | Cron (UTC) | Cadence / Grace | Observation Unit |
| --- | --- | --- | --- | --- |
| `EXP-08-FORWARD-SHADOW-V1` | `b62f70677f206c08` | `2 * * * *` | 1h / 25m | `HOURLY` |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `f97254aabcaeb0b8` | `2 */4 * * *` | 4h / 30m | `4H` |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `6c454019d7daddf2` | `8 0 * * *` | 24h / 45m | `DAILY` |

## 2. Execution & Schedule Logic (`packages/core/src/experiment-monitoring.ts`)

- **Dual Timezone Reporting**: Every assessment records both UTC ISO timestamps and `Africa/Lagos` (`+01:00`, WAT, no DST) via `formatAfricaLagos(ms)`.
- **Schedule Classification**:
  - `CONFIGURATION_MISMATCH`: `observedConfigHash !== profile.expectedConfigHash`
  - `FAILED`: `recentExecutionError` present or missing script/cron while `RUNNING`
  - `MISSED`: `lastEvaluationAtMs === null` beyond grace window, or `lastEvaluationAtMs < prevExpectedMs - profile.cadenceMs` (at least one full prior scheduled cycle skipped)
  - `DELAYED`: `nowMs - prevExpectedMs > profile.graceWindowMs && lastEvalMs < prevExpectedMs`
  - `HEALTHY_WITH_SIGNALS` / `HEALTHY_NO_SIGNALS`: on-schedule evaluation

## 3. Evidence Quality & Unique Observation Days

- **Deduplicated Observation Days**: `uniqueObservationDays` counts unique `UTC YYYY-MM-DD` dates across `snapshots` and `signals` using a `Set<string>`, preventing repeated same-day invocations from inflating forward observation counts.
- **5-Dimension Scoring**:
  1. `operationalIntegrity`
  2. `marketDataIntegrity`
  3. `signalEvidenceIntegrity`
  4. `outcomeIntegrity`
  5. `statisticalReadiness`
- **Statistical Readiness Gates**: `readyForResearchReevaluation` requires `uniqueObservationDays >= 30` and `resolvedOutcomes >= 30`. `statisticallyQualifiedForLive` remains `false`. EXP-10's frozen historical baseline (`+0.2791534811R` net 20bps, Cluster CI95 `[-0.0183R, +0.5986R]`, Bonferroni `p = 0.463576`) is reported separately from prospective forward evidence.

## 4. Independent Monitoring Runner & Cron

- **Runner**: `scripts/run_experiment_monitoring.mjs` (invoked via `scripts/run_experiment_monitoring_cron.sh` with `< 256 MB` RAM guard, URL-encoded PostgreSQL credentials, and atomic `{ flag: "wx" }` lockfile).
- **Idempotency**: Persists at most one `research_monitoring_runs` record per UTC hour bucket (`mon:exp-mon-v1:<YYYY-MM-DDTHH>:scheduled_cron`) and writes `research/experiment_monitoring/latest_monitoring_report.json`.
- **Cron Schedule**: `15 */2 * * * /home/deploy/Signal-engine/scripts/run_experiment_monitoring_cron.sh >> /tmp/se-experiment-monitoring.log 2>&1` (runs every 2 hours at `:15`, non-overlapping with `:02` and `:08` experiment crons).
