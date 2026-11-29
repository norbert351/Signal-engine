# 00 — Current State Baseline (Post-Phase 4)

**Timestamp (UTC):** `2026-11-29T20:56Z`  
**Repository:** `/home/deploy/Signal-engine`  
**Branch:** `feat/crypto-signal-pipeline`  
**HEAD:** `5c7277d` (`feat(phase4): add OPS alerting, AI daily cost cap, chaos tests, runbooks, and production readiness pack`)  
**Remote:** `origin` -> `https://github.com/norbert351/Signal-engine.git`  
**Untracked File Preserved:** `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`

---

## 1. Protected Systems & Safety Invariants
- **Production Stack (`:4400`):** All 10 `signal-engine-*-1` containers `Up 2 weeks`, unmodified.
- **`EXP-08-FORWARD-SHADOW-V1`:** `state = RUNNING`, `configuration_hash = b62f70677f206c08`, `last_evaluation_at = 2026-11-29 20:02:11.416+00`.
- **`EXP-09-HTF-A2-BFG-SHADOW-V1`:** `state = RUNNING`, `configuration_hash = f97254aabcaeb0b8`, `last_evaluation_at = 2026-11-29 19:02:18.827+00`.
- **`TONUSDT`:** `enabled = false`, `available = false`.
- **`strategy_configs`:** `6` core strategies (`0` enabled, `0` approved).
- **`tradingExecution`:** `false` (verified on `http://127.0.0.1:4401/api/v1/health`).
- **`se-pg-test`:** Bound to `0.0.0.0:15532->5432/tcp, [::]:15532->5432/tcp`.

## 2. Strategy State (12 Pre-Registered Crypto KB Variants)
- All `12/12` variants in [crypto_strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_strategy_specs.json) remain **`DISABLED`** (`0` SHADOW, `0` EXPERIMENTAL, `0` QUALIFIED).

## 3. Host Metrics & CPU Pressure
- **RAM:** `7,941 MiB` total, `3,484 MiB` available, `SwapFree: 435 MiB` (`memory PSI avg10 = 0.00%`).
- **CPU Pressure:** `CPU PSI some avg10=65.50%`, `avg60=50.24%`, `avg300=42.67%`, `loadavg = 6.24, 3.80, 3.49` (4 vCPUs).
- **Per-Container Snapshot:** `signal-engine-staging-worker-ingestion` (`57.30%` CPU during tick), `signal-engine-staging-postgres` (`9.43%`), `supabase_storage_api` (`8.23%`), `signal-engine-staging-redis` (`7.55%`), `supabase_pg_meta_api` (`2.86%`).

## 4. Dependency Audit & Telegram Staging Config
- **`pnpm audit --prod`:** `1` high-severity advisory: `drizzle-orm <0.45.2` (`GHSA-gpj5-g38j-94v9`) in `packages/database`, `apps/api`, and `apps/worker`.
- **Telegram Staging (`.env.staging`):** `TELEGRAM_BOT_TOKEN` (`set=False, len=0`), `TELEGRAM_CHAT_ID` (`set=False, len=0`), `TELEGRAM_CHAT_IDS` (`set=False, len=0`).
