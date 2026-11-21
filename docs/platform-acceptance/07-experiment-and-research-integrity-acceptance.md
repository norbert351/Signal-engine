# 07 — Experiment and Research Integrity Acceptance (Area 6)

**Verdict:** **PASS WITH LIMITATIONS**

## 1. EXP-08 & EXP-09 Protection & Integrity (Before and After)
Read-only queries against `signal_engine_staging` (`research_forward_experiments`, `research_forward_signals`) confirmed identical state before and after all acceptance tests:
- **`EXP-08-FORWARD-SHADOW-V1`**:
  - `state`: `RUNNING`
  - `configuration_hash`: `b62f70677f206c08`
  - `started_at`: `2026-11-21 08:09:40.278+00`
  - `last_evaluation_at`: `2026-11-21 20:02:11.274+00`
  - `last_ingestion_at`: `2026-11-21 20:02:06.445+00`
  - Cron: `2 * * * * /home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh >> /tmp/exp08-forward-shadow.log 2>&1`
- **`EXP-09-HTF-A2-BFG-SHADOW-V1`**:
  - `state`: `RUNNING`
  - `configuration_hash`: `f97254aabcaeb0b8`
  - `started_at`: `2026-11-21 21:18:53.815+00`
  - `last_evaluation_at`: `2026-11-21 21:19:04.366+00`
  - `last_ingestion_at`: `2026-11-21 21:18:55.391+00`
  - Cron: `2 */4 * * * /home/deploy/Signal-engine/scripts/run_exp09_forward_shadow_cron.sh >> /tmp/exp09-forward-shadow.log 2>&1`
  - Prospective candle integrity (`openTime >= experimentStartedAtMs` and `complete === true`) verified in `forward-shadow-engine.spec.ts`.
- **`research_forward_signals`**: `0` rows before and `0` rows after acceptance testing.

## 2. Strategy & Statistical Integrity
- `strategy_configs`: `6` total strategies, `0` enabled, `0` approved.
- `TONUSDT`: `enabled=f`, `available=f`.
- `HTF-A2-TREND-PULLBACK-SHORT` remains `HISTORICALLY_ROBUST_CI_INCONCLUSIVE` / `FORWARD_SHADOW_OBSERVATION`; `EXP-08` and `EXP-09` are strictly separated from historical backtests and from each other.
- Python research suite (`services/research/.venv/bin/pytest -q services/research`) passed `69` tests.

## 3. Operational Limitation Observed
- `/tmp/exp08-forward-shadow.log` shows `EXP-08` skipped its `21:02Z` and `22:02Z` cycles due to low free swap (`SKIP resource_pressure free_swap_mb=109` and `free_swap_mb=12`). `EXP-09` (`2 */4 * * *`) has its first scheduled UTC 4h boundary at `00:02Z`. Cron wrappers and host swap were not modified per safety rules.
