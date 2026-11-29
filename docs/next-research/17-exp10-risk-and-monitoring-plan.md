# EXP-10 Risk, Concentration, Monitoring & Capacity Plan

**Audit Date (UTC):** 2026-11-30  
**Scope:** Market, concentration, statistical, operational, and VPS capacity planning for `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (preparation only).

---

## 1. Market, Statistical & Concentration Risks

1. **Symbol Concentration (`TRXUSDT` = `37.9%` of Historical Net R):**
   - Historical `108` capped trades yielded `+30.54R` net (`20 bps`), of which `TRXUSDT` contributed `+11.59R` (`13` trades), while `BTCUSDT` (`-0.99R`) and `SOLUSDT` (`-2.27R`) were negative (`11/19` symbols profitable).
   - **Mitigation:** Report `TRXUSDT` share, top-symbol contribution %, and portfolio R **excluding top symbol** on every EXP-10 report and dashboard card. Do **not** drop `TRXUSDT` from the 19-symbol universe without a separate owner decision.
2. **Statistical Inconclusiveness (`p = 0.06002 > 0.004167`):**
   - Strategy remains `INCONCLUSIVE` / `DISABLED`. Prospective SHADOW trades must be accumulated separately and never merged with historical backtest trades (`108`).
3. **Daily OHLC Intrabar Ambiguity:**
   - Daily bars cannot prove intraday SL-vs-TP order. Any bar touching both levels resolves conservatively as `AMBIGUOUS_SL` (`-1.0R`).
4. **Directional & Cluster Exposure:**
   - Crypto altcoins co-move strongly with BTC; `maxSameDirectionPositions = 2` and `maxConcurrentPositions = 5` cap simultaneous directional beta.

---

## 2. Monitoring & OPS Alerting (`apps/worker/src/monitoring.ts`)

`monitoring.ts` currently has **0** checks for `research_forward_experiments`. Existing `upsertAlert()` (`system_alerts`) can be reused to add a non-invasive `checkForwardExperimentsHealth(now)` monitor covering:

| Alert Key | Trigger Condition | Severity |
| :--- | :--- | :--- |
| `exp10:missed_daily_eval` | `state = RUNNING` and `now - last_evaluation_at > 26h` | `HIGH` |
| `exp10:stale_daily_candles` | `> 20%` (`>= 4/19`) symbols stale `> 36h` at daily run | `MEDIUM` |
| `exp10:eval_failures` | Consecutive cycle failures `>= 2` or `state IN ('DEGRADED','FAILED')` | `HIGH` |
| `exp10:hash_mismatch` | `configuration_hash !== '6c454019d7daddf2'` or unexpected `strategy_reference` | `CRITICAL` |
| `exp10:excessive_drawdown` | `drawdown_20bps_pct > 15.0%` | `HIGH` |
| `exp10:concentration_spike` | Single symbol accounts for `> 50%` of positive R (after `>= 10` closed trades) | `INFO` |
| `exp10:state_change` | Transition to `PAUSED`, `TERMINATED`, or `FAILED` | `MEDIUM` |

**Telegram Rule:** OPS alerts stay in `system_alerts` / dashboard only. No trading signals or Telegram broadcasts are sent for EXP-10 (any future private SHADOW notification requires separate owner approval).

---

## 3. VPS Capacity & Resource Budget (Live Baseline Observed 2026-11-30)

- **Host:** 4 vCPUs, `7.8 GiB` RAM (`3.2 GiB` available, `1.5 GiB` free), `4.0 GiB` swap (`3.6 GiB` used, `425 MiB` free), `/dev/sda1` `79G / 96G` (`82%`, `18G` free).
- **Live Pressure:** `CPU PSI avg60 = 32.62%` (`avg300 = 38.85%`), `Memory PSI avg60 = 0.02%`, load `2.56`.
- **EXP-10 Resource Footprint:**
  - Frequency: **Once per day at `00:08 UTC`** (staggered 6 minutes after `00:02 UTC` `EXP-08`/`EXP-09` runs).
  - Payload: `19` symbols × `120` daily candles (`~2,280` klines total = `< 500 KB` JSON, `95` Binance API weight out of `2,400/min` limit).
  - CPU & RAM: `< 2s` runtime, `< 60 MiB` transient RSS (`AVAIL_MEM_MB >= 512` preflight guard, `nice -n 10`).
  - DB Writes: `1` daily snapshot row + `0–5` signal rows/day (`< 10 KB/day`).
  - **Risk:** Negligible incremental impact compared to `1m`/`1h` loops, provided `EXP-10` runs sequentially at `00:08 UTC` and respects the `512 MiB` memory preflight.

---

## 4. Recovery & Backup Discipline

- **Idempotency:** `UNIQUE (signal_key)` + `UNIQUE (research_experiment_id, snapshot_date_utc)` ensure crash/restart/re-run at `00:08 UTC` or catch-up at `01:08 UTC` never duplicates signals or equity snapshots.
- **Catch-up:** On missed day(s), the runner evaluates closed bars in `[last_evaluation_at, nowMs]` chronologically (`max 7` days catch-up window) so portfolio caps remain causally ordered.
- **Backups:** Included automatically in staging `pg_dump -Fc` backups (`backups/`); never truncate `research_forward_*` tables.
