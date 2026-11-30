# EXP-10 Final Registration Audit (`G1`–`G15`)

**Audit Date (UTC):** 2026-11-30  
**Outcome:** **`EXP-10 REGISTERED — OWNER_APPROVED — NOT RUNNING`**  
**Branch:** `feat/crypto-signal-pipeline` (base audited commit `3a76e3f`, updated with price-provenance & `healthySymbols` audit fixes)

---

## 1. Starting State & Environment Verification

- **Branch & History:** `feat/crypto-signal-pipeline`, commit `3a76e3f` present.
- **Target Database:** `signal_engine_staging` inside `signal-engine-staging-postgres` (verified prior to migration `0022`; `EXP-10` absent, `EXP-08` `b62f70677f206c08:RUNNING`, `EXP-09` `f97254aabcaeb0b8:RUNNING`, `TONUSDT` `false:false`).
- **Execution Isolation:** `EXP10_ENABLED=unset`, no `EXP-10` cron in `crontab -l`, no `EXP-10` process running.

---

## 2. Independent Code Audit & Remediation Applied

During independent inspection of `scripts/run_exp10_forward_shadow_cycle.mjs` and `packages/core/src/exp10-shadow.ts`, two gaps were identified and fixed before registration:
1. **Price Provenance & Timestamp Freshness (`Section 5`):**
   - Updated `fetchPublicBinance1dAndLive` in [run_exp10_forward_shadow_cycle.mjs](file:///home/deploy/Signal-engine/scripts/run_exp10_forward_shadow_cycle.mjs) to fetch Binance USD-M `/fapi/v1/ticker/price` alongside `/fapi/v1/klines?interval=1d`, capturing `livePriceAtEval`, `livePriceTimestampMs`, and `livePriceSource = "binance_usdm_ticker_price"`.
   - Enforced in [exp10-shadow.ts](file:///home/deploy/Signal-engine/packages/core/src/exp10-shadow.ts) (`evaluateExp10OnDailyClose`) that `livePriceTimestampMs` is finite, `<= evalTimeMs` (`FUTURE_LIVE_PRICE` rejected), and `<= 15m` old (`STALE_LIVE_PRICE` rejected), with unit tests in [exp10-shadow.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/exp10-shadow.spec.ts).
2. **Accurate `healthySymbols` Accounting (`Section 7`):**
   - Moved `healthySymbols = ACTIVE_SYMBOLS.length - uniqueMissing.length` after `evaluateExp10OnDailyClose()` so symbols failing `STALE`/`INSUFFICIENT`/`INVALID` checks are excluded.

---

## 3. Registration Gate Matrix (`G1`–`G15`: `15/15 PASS`)

| Gate | Requirement | Result | Evidence |
| :--- | :--- | :--- | :--- |
| `G1` | Frozen strategy & config hash verified | **PASS** | `NX-SWING-1D-DONCHIAN-TREND-V1` v1.0.0, `6c454019d7daddf2` unchanged; `403` raw / `108` capped TS/Python parity (`0` mismatches); status `INCONCLUSIVE` (`p=0.06002`). |
| `G2` | Price provenance & freshness verified | **PASS** | Binance USD-M `/fapi/v1/ticker/price` timestamp checked (`<= evalTimeMs`, `<= 15m` stale); `STALE_LIVE_PRICE` / `FUTURE_LIVE_PRICE` rejected. |
| `G3` | Prospective entry timing verified | **PASS** | `PROSPECTIVE_LIVE_PRICE_AT_EVAL` uses `livePriceAtEval` at `evalTimeMs`; never fills at `00:00 UTC` open; logs `referenceNextBarOpen` & slippage telemetry; rejects `STOP_ALREADY_BREACHED_AT_EVAL`. |
| `G4` | Completed daily candle handling verified | **PASS** | `complete !== false && closeTime <= evalTimeMs`, `36h` daily freshness guard, `openTime >= experimentStartedAtMs`, duplicate/invalid OHLC rejected, partial-symbol isolation. |
| `G5` | Portfolio constraints verified | **PASS** | `maxOpen=5`, `maxSameDir=2`, `onePerSymbol=true`, `(entryTime, symbol)` deterministic sort, `REJECTED` signals persisted with reason. |
| `G6` | Hypothetical execution & costs verified | **PASS** | `20 bps` & `30 bps` + `1.0 bps/8h` funding, `3.0R` TP, `45`-bar max hold, conservative `AMBIGUOUS_SL` (`-1.0R`). |
| `G7` | Database migration & integrity verified | **PASS** | `0022_exp10_forward_portfolio_snapshots.sql` verified on `se-pg-test` & applied to `signal_engine_staging`; `research_forward_daily_snapshots` & `UNIQUE` indexes active. |
| `G8` | Lifecycle & owner approval guards verified | **PASS** | `canTransitionExp10State` blocks `-> RUNNING` without `ownerApproved=true`; registered in `OWNER_APPROVED` with `started_at = NULL` + durable audit log. |
| `G9` | Idempotency & recovery verified | **PASS** | `UNIQUE(signal_key)` + `UNIQUE(research_experiment_id, snapshot_date_utc)`, `/tmp` lockfile, `EXP10_ENABLED=true` + `state=RUNNING` fail-closed guards. |
| `G10` | Dashboard & analytics verified | **PASS** | `prospectiveExperiments.exp10`, `analytics/risk`, `@Get("experiments/exp10")` with `hypotheticalOnly: true`, `tradingExecution: false`, `TRXUSDT` concentration, and regime breakdown. |
| `G11` | Monitoring & alerting verified | **PASS** | `evaluateExp10AlertConditions` & `checkExp10ForwardHealth` in `monitoring.ts` (`system_alerts` only; zero Telegram). |
| `G12` | `EXP-08` & `EXP-09` protected state verified | **PASS** | `EXP-08` (`b62f70677f206c08:RUNNING`) and `EXP-09` (`f97254aabcaeb0b8:RUNNING`) untouched before & after. |
| `G13` | No production changes or execution paths | **PASS** | `tradingExecution=false`, `TONUSDT` `false:false`, production `:4400` & `main` untouched. |
| `G14` | All required tests passed | **PASS** | `pnpm -r build` (5/5), `core` (`29` files / `153` tests), `api` (`6` / `38`), `worker` (`9` / `59` on `se-pg-test`), Python `unittest` (`10/10`). |
| `G15` | Resource & operational readiness acceptable | **PASS** | `3.3 GiB` avail RAM, `CPU PSI avg60=44.48%`, `Mem PSI avg60=0.02%`, `18G` free disk; `EXP-10` not started/scheduled. |
