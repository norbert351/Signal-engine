# EXP-10 Experiment Design: `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1`

**Strategy:** `NX-SWING-1D-DONCHIAN-TREND-V1` v1.0.0 (`configHash: 6c454019d7daddf2`)  
**Scope:** Prospective-only hypothetical SHADOW evaluation (`tradingExecution = false`, no exchange orders, no Telegram signal broadcasts).

---

## 1. Experiment Lifecycle & Transition Guards

Existing `ForwardExperimentState` (`DRAFT`, `BASELINE_VERIFIED`, `READY`, `RUNNING`, `PAUSED`, `DEGRADED`, `COMPLETED`, `FAILED`, `CANCELLED`) maps to the required 9-stage lifecycle by enforcing explicit transition guards (adding `OWNER_APPROVED` / `TERMINATED` or mapping `READY -> OWNER_APPROVED`, `CANCELLED -> TERMINATED`):

1. `PREPARED` (`DRAFT` / `BASELINE_VERIFIED`): Parity verified, spec frozen.
2. `OWNER_APPROVED` (`READY`): Explicit owner signoff recorded in `research_forward_audit_logs` (`actor`, `timestamp`, `configurationHash`).
3. `REGISTERED`: Row inserted into `research_forward_experiments` with `state = 'REGISTERED'` (or `'READY'`), `started_at = NULL`, `configuration_hash = '6c454019d7daddf2'`.
4. `RUNNING`: Activated only by explicit owner command; sets `started_at = now()` (immutable once set).
5. `PAUSED`: Sets `paused_at = now()`, logs reason in `research_forward_audit_logs`; **never resets `started_at` or prior signals**.
6. `RESUMED` (`PAUSED -> RUNNING`): Appends downtime duration `(now() - paused_at)` to `checkpoint.downtimeWindows`, clears `paused_at`, verifies `configuration_hash === '6c454019d7daddf2'`.
7. `COMPLETED`: Observation criteria met (`>= 90d` / `>= 25` closed trades / `>= 20` clusters) and closed cleanly; evidence preserved read-only.
8. `TERMINATED`: Owner or auto-stop termination (`expectancy < -0.10R` after 25 trades, or data integrity failure); evidence preserved read-only.
9. `FAILED`: Unrecoverable config hash mismatch or corrupt state; halts immediately, emits OPS alert, preserves audit trail.

**Hard Guard:** `EXP-10` must NEVER transition to `RUNNING` without a prior `OWNER_APPROVED` audit log entry.

---

## 2. Market-Data, Daily Scheduling & Candle Eligibility

- **Universe (`19` symbols):** `BTCUSDT, ETHUSDT, BNBUSDT, SOLUSDT, XRPUSDT, DOGEUSDT, ADAUSDT, LINKUSDT, AVAXUSDT, LTCUSDT, DOTUSDT, TRXUSDT, SUIUSDT, NEARUSDT, APTUSDT, ARBUSDT, OPUSDT, UNIUSDT, BCHUSDT`. (`TONUSDT` remains `enabled=false, available=false`.)
- **Timeframe:** `1d` closed candles only (`00:00:00 UTC` .. `23:59:59.999 UTC`), Binance USD-M public `/fapi/v1/klines?interval=1d&limit=120`.
- **Schedule:** Daily at **`00:08 UTC`** (`8 0 * * *`), staggered away from `:02` (`EXP-08` hourly, `EXP-09` 4-hourly) to avoid simultaneous CPU/API bursts.
- **Candle Eligibility Rule:**
  - A daily candle `B` is eligible if and only if:
    1. `B.closeTime <= nowMs` AND `B.complete === true`
    2. `B.openTime >= experimentStartedAtMs` (prospective-only; historical bars used solely for indicator warmup `>= 100` bars)
    3. `nowMs - B.closeTime <= 36 * 3_600_000` (per-symbol freshness guard)
    4. Valid OHLC (`o,h,l,c > 0`, `h >= max(o,c,l)`, `l <= min(o,c,h)`, `v >= 0`) and deduplicated by `openTime`.
- **Partial Symbol Outage Handling:** Each symbol is audited independently (`validateForwardCandles`). If `1` symbol is `STALE`/`UNAVAILABLE`, that symbol is logged as `SKIPPED_DATA_UNAVAILABLE` while the remaining healthy symbols are evaluated; if `>= 4` symbols (`> 20%`) fail freshness, the cycle records `PARTIAL`/`DEGRADED` and raises an OPS alert. Never fabricate synthetic candles.
- **Idempotency:** Deterministic `signal_key = fwd_<sha256(EXP-10|6c454019d7daddf2|<symbol>|1d|<candleCloseTime>|<direction>)[:32]>`, enforced by `UNIQUE (signal_key)` + `ON CONFLICT DO NOTHING`. Re-running `00:08 UTC` or recovering from a missed day cannot create duplicate observations.

---

## 3. Portfolio State, Hypothetical Execution & Cost Model

Exact frozen rules from [donchian-swing.ts](file:///home/deploy/Signal-engine/packages/core/src/donchian-swing.ts):
- **Indicators & Entry:** `EMA(20)`/`EMA(50)` (seeded at `vals[0]`), Wilder `ATR(14)`, Wilder `ADX(14) >= 18`, 20-bar Donchian channel (`[i-20 .. i-1]`).
- **Entry Price & Timestamp:** Because evaluation runs at `00:08 UTC` after day `i` closes (`23:59:59.999 UTC`), day `i+1` has already opened on Binance; **entry price = day `i+1` open** (`bars[i+1].open`, matching historical backtest). If day `i+1` bar is not yet available, defer until next retry/cycle.
- **Stop-Loss, Take-Profit & Hold:** `dist = max(2.0 * ATR(14), 0.03 * entryPrice)` (rejected if `stopPct > 0.25`), `TP = 3.0R`, `maxHoldBars = 45` (`1,080h`).
- **Same-Candle SL/TP Ambiguity:** Daily OHLC cannot establish intraday touch order; if a subsequent daily bar touches both `SL` and `TP`, resolve conservatively as **`AMBIGUOUS_SL` (`grossR = -1.0`)**.
- **Portfolio Caps & Allocation Order:**
  - Simultaneous signals sorted deterministically by `(entryTime ASC, symbol ASC)`.
  - `onePerSymbol = true`, `maxConcurrentPositions = 5`, `maxSameDirectionPositions = 2`.
  - Rejected signals persisted to `research_forward_signals` with `decision = 'REJECTED'` and `rejection_reason` (`PORTFOLIO_MAX_OPEN`, `PORTFOLIO_MAX_SAME_DIR`, `SYMBOL_ALREADY_OPEN`).
- **Transaction Costs & Funding (`20 bps` & `30 bps`):**
  - `holdHours = max(24, holdBars * 24)`
  - `fundingBps = 1.0 * (holdHours / 8)` (`3.0 bps/day`)
  - `netR20 = grossR - ((20 + fundingBps) / 10_000) / stopDistancePct`
  - `netR30 = grossR - ((30 + fundingBps) / 10_000) / stopDistancePct`
  - `riskPct = 1.0%` per trade; `positionNotionalPct = 0.01 / stopDistancePct`.

---

## 4. Evidence & Database Model

- **Reused Tables (`0020_isolated_forward_shadow.sql`):** `research_forward_experiments`, `research_forward_signals`, `research_forward_audit_logs`.
- **Additive Migration (`0022_exp10_forward_portfolio_snapshots.sql`):** Add `research_forward_daily_snapshots` `(id, research_experiment_id, snapshot_date_utc, configuration_hash, open_positions, closed_trades, equity_20bps, equity_30bps, drawdown_20bps_pct, drawdown_30bps_pct, healthy_symbols, missing_symbols, metadata, created_at)` with `UNIQUE (research_experiment_id, snapshot_date_utc)` so daily portfolio equity, drawdown, and symbol-freshness history are append-only and idempotent without altering `EXP-08`/`EXP-09` tables.
- **Dual-Cost & Concentration Storage:** Persist `grossR`, `costR20bps`, `netR20bps`, `costR30bps`, `netR30bps`, `fundingBps`, `gitCommit`, and `softwareVersion` in `research_forward_signals.metadata` (plus `realized_net_r = netR20bps`).

---

## 5. Separate Reporting & Stopping Policy

- **Five Separate Reports:** (A) Strategy-level, (B) Individual-symbol (explicitly showing `TRXUSDT` share, % of positive R from top symbol, and performance excluding top symbol), (C) Portfolio-level (capped equity & DD), (D) Market-regime (`TREND_UP`, `RANGE`, `TREND_DOWN`), (E) Data-quality & operational health.
- **Strict Separation:** Never count `REJECTED` signals as trades, never count `PENDING_OUTCOME` open positions as completed outcomes, and never mix historical backtest trades (`108`) with prospective SHADOW trades.
- **Platform Rules vs Proposed Review Triggers:**
  - *Existing platform rule:* Strategy remains `INCONCLUSIVE` / `DISABLED` until `evaluateQualificationMaturity()` (`qualification-engine.ts`) passes all gates including Bonferroni multiple-testing + owner signoff.
  - *Proposed EXP-10 observation window & pause/stop triggers:* Minimum `90` days, `>= 25` closed trades, `>= 20` independent clusters (target `180` days); **Pause** if `DD > 15%` or `6` consecutive losses or `> 20%` symbols stale for `48h`; **Terminate** if after `>= 25` closed trades `net20_exp < -0.10R` or unrecoverable integrity failure.
