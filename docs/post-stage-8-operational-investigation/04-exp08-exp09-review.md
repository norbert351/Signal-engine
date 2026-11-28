# 04 — EXP-08 and EXP-09 Operational Review

**Date (UTC):** `2026-11-28T05:56Z`  
**Status:** Read-Only Inspection Complete (Zero Modifications)

---

## 1. Experiment State & Integrity

| Experiment | Config Hash | State | Started (`UTC`) | Last Ingestion | Last Evaluation | Last Outcome |
|---|---|---|---|---|---|---|
| `EXP-08-FORWARD-SHADOW-V1` | `b62f70677f206c08` | `RUNNING` | `2026-11-21 08:09:40` | `2026-11-28 05:02:09` | `2026-11-28 05:02:16` | `NULL` |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `f97254aabcaeb0b8` | `RUNNING` | `2026-11-21 21:18:53` | `2026-11-28 03:02:09` | `2026-11-28 03:02:21` | `2026-11-27 07:02:28` |

- **EXP-08 Counts:** `2` Accepted (`PENDING_OUTCOME`), `13` Rejected (`NOT_APPLICABLE`).
- **EXP-09 Counts:** `11` Accepted (`3` `PENDING_OUTCOME`, `8` `STOP_LOSS_HIT`), `95` Rejected (`NOT_APPLICABLE`).
- **Deterministic Rejections:** `max_concurrent_positions` (57), `max_per_cluster` (27), `cluster_risk_budget_exhausted` (9), `one_per_symbol` (9), `symbol_loss_cooldown` (6).

---

## 2. EXP-09 Correlated Stop-Loss Investigation (`2026-11-23T13:59:59.999Z`)

Five of the eight `STOP_LOSS_HIT` outcomes resolved on the exact same `2026-11-23 13:59:59.999+00` candle (with `BNBUSDT` stopping out earlier on `2026-11-22 12:59:59.999+00`):
- `ADAUSDT` (`4h`, eval `11-22 03:59:59Z`, SHORT `0.1419`, SL `0.1485`, `-1.0338R`)
- `AVAXUSDT` (`4h`, eval `11-22 03:59:59Z`, SHORT `6.5090`, SL `6.8217`, `-1.0328R`)
- `BCHUSDT` (`4h`, eval `11-22 07:59:59Z`, SHORT `194.84`, SL `203.37`, `-1.0371R`)
- `DOGEUSDT` (`4h`, eval `11-22 15:59:59Z`, SHORT `0.05523`, SL `0.05749`, `-1.0422R`)
- `SOLUSDT` (`4h`, eval `11-22 15:59:59Z`, SHORT `70.29`, SL `73.11`, `-1.0430R`)

**Correlation Findings:** All 5 were **same-direction (`SHORT`) 4h entries** opened within a 12-hour window on `2026-11-22` with ~`3.9–4.7%` stop distances (`SL > entry`, `TP < entry`). They stopped out simultaneously due to **common altcoin market beta / shared directional exposure** during a broad market bounce. The sample (`n=11` accepted) is too small for statistical conclusions.

---

## 3. EXP-08 Cron Preflight & False Skips

- [scripts/run_forward_shadow_cron.sh](file:///home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh#L7-L12) skips execution whenever `FREE_SWAP_MB < 128`.
- **Observed False Skips:** `/tmp/exp08-forward-shadow.log` shows 4 consecutive skipped runs (`2026-11-27T23:02:01Z` `free_swap_mb=17`, `2026-11-28T00:02:03Z` `15`, `01:02:01Z` `50`, `02:02:01Z` `70`) before resuming at `03:02:05Z`–`05:02:05Z`.
- Because host `MemAvailable` was `~2.8–3.0 GiB` and `memory PSI = 0.00%` (`si=0, so=0`), those 4 skips were **false skips** caused by historical swap allocation rather than active memory pressure.
- The multi-signal replacement in [exp08-preflight.patch](file:///home/deploy/Signal-engine/docs/final-deployment-qualification/exp08-preflight.patch) evaluates `MemAvailable`, `SwapFree`, `memory PSI`, `loadPerCpu`, and `diskFreeGb` via `evaluateResourcePreflight()`, but remains **inactive** pending owner authorization (`OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh`).
