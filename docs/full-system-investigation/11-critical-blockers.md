# 11 — Critical Blockers

**Date (UTC):** `2026-11-27T23:08Z`

---

## 1. Operational & Infrastructure Blockers

1. **Host Swap Exhaustion (`free_swap_mb=17`) & CPU Pressure (`load1=7.57`, `host:cpu=error`):**
   - **Impact:** `EXP-08-FORWARD-SHADOW-V1` cron (`scripts/run_forward_shadow_cron.sh`) skipped execution at `2026-11-27T23:02:01Z` (`SKIP resource_pressure free_swap_mb=17`).
   - **Root Cause:** Multiple Docker stacks (`signal-engine`, `signal-engine-staging`, `supabase`, `alveron`) share a 7.8 GiB RAM / 4.0 GiB swap VPS.
   - **Owner Action Required:** Authorize `OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh` (switches EXP-08 preflight to available RAM check like EXP-09) or free host swap/memory.

2. **Staging Containers Out of Sync & Only Ingesting 4/19 Crypto Symbols:**
   - **Impact:** Staging `system_health` reports `candles: degraded` (`15` of `19` symbols stale). Staging API/workers run an 8–10 day old build predating `3966ba6`.
   - **Owner Action Required:** Authorize staging container rebuild/restart and `CRYPTO_SYMBOLS` env alignment.

3. **Forex & Metals Live Data Unavailable (`TWELVE_DATA_API_KEY` Missing):**
   - **Impact:** `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD` have no live candle ingestion; `signal-engine-staging-worker-ingestion` logs `TWELVE_DATA_API_KEY missing; forex ingestion skipped`.
   - **Owner Action Required:** Provide `TWELVE_DATA_API_KEY` and authorize staging container refresh when ready for live Forex/metals ingestion.

---

## 2. Quantitative & Strategy Blockers

4. **Zero Qualified Strategies (`0/6` Core, `0/3` Source-Derived):**
   - **Impact:** No strategy passes all promotion gates (`maxDrawdown <= 20%`, `OOS PF >= 1.15`, `totalTrades >= 100`, `OOS trades >= 30`). All strategies remain `enabled=false, approved=false`.
   - **Forward Shadow Evidence:** `EXP-08` has `2` accepted (`PENDING_OUTCOME`) and `0` resolved outcomes; `EXP-09` has `11` accepted (`8 STOP_LOSS_HIT`, `3 PENDING_OUTCOME`). Insufficient independent forward evidence to claim profitability.

---

## 3. Code-Level Critical/High Blockers (Addressed in Milestones 1–7)

5. **Paper Tracker Lifecycle Bugs (`OT-01` through `OT-04`):** Stuck trades past `expiresAt`, missed SL after LTF-resolved TP1, ignored target gap fills, and `AMBIGUOUS` PnL pollution.
6. **News Source Credibility Downgrade (`AN-01`):** `sourceKey` mismatch causes Fed/ECB/SEC feeds to score `55` (`community_unverified`) instead of `97–98` (`official_primary`).
7. **Dashboard `latestCloseTime` Bug (`DA-01`) & CORS (`DA-02`):** Overview & Live Markets always show `null`/`"—"` for latest candle close time; CORS blocks `x-dashboard-token`.
8. **Backup Drill Script Broken (`SE-02`):** `scripts/test-backup-restore-drill.sh` fails against 20 migrations (hardcodes 10/11).
