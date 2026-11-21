# Strategy Robustness, Extended Historical Validation & Forward Shadow Qualification — Final Report

**Date:** 2026-11-21  
**Branch:** `feat/strategy-robustness-forward-validation` (from `feat/strategy-specialization-regime-research` at `3ed5f2d`)  
**Frozen v1 Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Expanded v2 Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `19` symbols, `365` days `1h`, `420` days `4h`/`1d`, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)

---

## 1. Executive Summary & Definitive Research Verdict

1. **Why the Previous `62`-Day `ema-1h` OOS Result (`PF 2.2895`) Was Misleading:**
   - In `full_crypto_19_dataset.json`, `1h` only spanned `62` days (`2026-09-18`–`2026-11-20`), compressing the `20%` OOS partition into a `9`-day bearish window (`2026-11-09`–`2026-11-18`).
2. **365-Day (`304,304`-Candle) Validation Refutes Apparent `62`-Day Edges:**
   - **`EMA-1H-BASE-365D`** (`2,654` raw trades, `N_eff = 1,281`): `PF 0.9122` @ `20 bps`, `Max DD 92.33%`, `WF90` positive folds `14.29%` -> **`FAILED`**.
   - **`EMA-1H-SHORT-365D`** (`1,605` raw trades, `N_eff = 771`): `PF 1.0913`, `Max DD 71.94%`, `WF90` positive folds `28.57%`, `clusterCi95 [-0.0623, +0.1192]` -> **`RESEARCH_CANDIDATE`** (fails `Max DD <= 20%` & `WF >= 50%`).
   - **`EMA-1H-LOWVOL-365D`** (`903` raw trades, `N_eff = 542`): `PF 0.9531`, `Max DD 60.97%`, `WF90` `28.57%` -> **`FAILED`**.
   - **`HYP-EMA-1H-SHORT-LOWVOL-365D`** (`526` raw trades, `N_eff = 308`): `PF 1.1539`, `Max DD 47.68%`, `WF90` `28.57%`, `clusterCi95 [-0.1265, +0.1738]` -> **`RESEARCH_CANDIDATE`** (fails `Max DD <= 20%` & `WF >= 50%`).
   - **`EMA-4H-BASE-365D`** (`275` raw trades, `N_eff = 216`): `PF 0.4758`, `Max DD 72.88%` -> **`DEGRADED`**.
   - **`RBR-ALL-365D`** (`370` raw trades, `N_eff = 232`): `PF 0.8718`, `Max DD 44.23%`, `OOS PF 0.7913` -> **`FAILED`** (expanded sample resolves prior `INSUFFICIENT_SAMPLE`).
3. **Dependence-Aware Uncertainty & Parameter Stability:**
   - Cross-symbol clustering reduces effective sample size by `1.27x–2.08x`. Zero candidates achieve statistical significance after Bonferroni correction (`alpha = 0.01`).
   - All 5 parameter neighbors (`15/40`, `20/50` w/ `1.25/1.5/1.75` ATR stop, `25/60`) fail promotion gates (`All PF 0.8713–0.9185`, `Max DD 90.81%–96.23%`).

---

## 2. Infrastructure Delivered

- **Core:** [rolling-walk-forward.ts](file:///home/deploy/Signal-engine/packages/core/src/rolling-walk-forward.ts), [dependence-analysis.ts](file:///home/deploy/Signal-engine/packages/core/src/dependence-analysis.ts), [qualification-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/qualification-engine.ts), [robustness-validation.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/robustness-validation.spec.ts).
- **Database:** Migration [0019_robustness_and_forward_qualification.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0019_robustness_and_forward_qualification.sql) applied to `signal_engine_staging`; [robustness-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/robustness-repository.ts).
- **API:** 13 read-only `/api/v1/research/*` endpoints in [research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts).
- **Scripts:** [collect_extended_crypto_history.mjs](file:///home/deploy/Signal-engine/scripts/collect_extended_crypto_history.mjs), [run_extended_robustness_validation.mjs](file:///home/deploy/Signal-engine/scripts/run_extended_robustness_validation.mjs), [run_ema_param_stability.mjs](file:///home/deploy/Signal-engine/scripts/run_ema_param_stability.mjs).

---

## 3. Evidence Status & Safety Invariants

| Evidence Label | Status |
|---|---|
| `IMPLEMENTED` | `rolling-walk-forward.ts`, `dependence-analysis.ts`, `qualification-engine.ts`, migration `0019`, `robustness-repository.ts`, 13 read-only API routes, 304k-candle collector & validation scripts |
| `TESTED` | `pnpm typecheck` (`8/8`), `pnpm build` (`5/5`), `pnpm test --concurrency=2` (`8/8` turbo tasks: `core` `18` files / `100` tests, `api` `4` files / `23` tests, `worker` `3` files / `35` tests, `market-data` passed); `@signal-engine/database` integration tests against `se-pg-test`: `13 passed` (`0` skipped) |
| `OPERATIONALLY_VERIFIED` | Migration `0019` applied to `signal_engine_staging`; staging DB invariants verified (`0/6` strategies enabled/approved, `TONUSDT` disabled/unavailable, `37` existing shadow evaluations preserved) |
| `HISTORICALLY_VALIDATED` | Full 365-day (`304,304`-candle) replay & rolling walk-forward across `10/20/30/50 bps` |
| `SHADOW_OBSERVED` | `37` staging shadow evaluations preserved |
| `STATISTICALLY_VALIDATED` | `0` candidates pass dependence-aware statistical & walk-forward qualification gates |
| `QUALIFIED_FOR_REVIEW` | `0` |
| `APPROVED` | `0` |

- **Safety:** `tradingExecution=false`, `0/6` strategies enabled/approved, all new variants disabled/unapproved, `TONUSDT` `enabled=false, available=false`, `actualUserAccountExposureKnown=false`, `0` production changes, `0` Telegram messages, `0` Twelve Data credits spent, `main` untouched.
