# 07 — Staging and Production Isolation & Security

**Date (UTC):** `2026-11-28T05:56Z`  
**Result:** **ISOLATION VERIFIED — ZERO CROSS-ENVIRONMENT RISKS DETECTED**

---

## 1. Isolation Matrix

| Check | Production (`:4400`) | Staging (`:4401`) | Test DB (`:15532`) |
|---|---|---|---|
| **API Health** | `200 OK`, `uptimeSeconds: 1131271` (~13.1d) | `200 OK`, `uptimeSeconds: 21396` (~5.9h) | `Up 2 weeks` |
| **`tradingExecution`** | `false` | `false` | N/A |
| **Docker Network** | `signal-engine_default` | `signal-engine-staging_default` | Host port `0.0.0.0:15532->5432/tcp` |
| **Postgres Volume** | `signal-engine_postgres_data` | `signal-engine-staging_postgres_data` | Isolated container |
| **Redis Volume** | `signal-engine_redis_data` | `signal-engine-staging_redis_data` | N/A |
| **Telegram Bot Token** | Production env | `TELEGRAM_BOT_TOKEN_SET=false` | N/A |
| **Container Restarts / OOM** | `0` / `false` | `0` / `false` | `0` / `false` |

---

## 2. Authentication & Safety Checks

- `tokenInHtml: false` on `http://127.0.0.1:4401` (`DASHBOARD_ACCESS_TOKEN` unset in staging env).
- `AdminGuard` enforced: `POST http://127.0.0.1:4401/api/v1/strategies` returned `401` with no auth and `401` with an invalid `x-admin-api-key`.
- `TONUSDT` remains `enabled=false, available=false` (`0` candles).
- `0/6` core strategies enabled/approved; `0/3` event strategies enabled.
