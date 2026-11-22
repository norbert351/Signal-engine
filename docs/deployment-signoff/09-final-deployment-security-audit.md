# 09 — Final Deployment Security Audit

**Date:** 2026-11-22

---

## 1. Safety & Access Controls

- **Read-Only Invariants:** `tradingExecution=false`, `autoApproveAllowed=false`, `strategy_configs` `0/6` enabled/approved, `TONUSDT` `enabled=f, available=f`.
- **Dashboard Authentication (`DashboardGuard`):** Uses SHA-256 + `timingSafeEqual` on `x-dashboard-token` / `x-admin-api-key` / `Authorization: Bearer`. Unauthenticated and invalid-token requests return `401`. Token is stored only in browser `sessionStorage` and is never embedded in HTML/JS.
- **API Authorization (`AdminGuard`):** Protects mutating admin routes (`POST /strategies`, `PATCH /strategies/:id/*`, `POST /backtests`, `POST /system/backfills*`, `POST /system/retention`).
- **Rate Limiting & Headers:** `RateLimitGuard` enforces `RATE_LIMIT_PER_MINUTE` (default `120`), `securityHeadersMiddleware` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Permitted-Cross-Domain-Policies: none`, `Cache-Control: no-store`. `x-powered-by` is disabled.
- **Redaction (`SafeExceptionFilter` / `redactSensitiveText`):** Strips `stack`, `sql`, `parameters`, and redacts env secrets (`DEEPSEEK_API_KEY`, `ADMIN_API_KEY`, `DASHBOARD_ACCESS_TOKEN`, `POSTGRES_PASSWORD`, `TWELVE_DATA_API_KEY`, `TELEGRAM_BOT_TOKEN`).
- **Container & Network:** Non-root `USER node` in `Dockerfile.api` and `Dockerfile.worker`; API bound to `127.0.0.1` (`4400` prod, `4401` staging, `14402` isolated test); `no-new-privileges:true` in `docker-compose.yml`.

## 2. External Integrations & Secrets

- `DEEPSEEK_API_KEY` remains server-side in `.env` (`0600`), excluded from Git and browser bundles. Browser security assertions verified zero secret exposure across all 9 dashboard views.
- Forex/metals (`twelve_data`) remain unavailable in staging (`0` candles); no paid Twelve Data or DeepSeek requests were issued during this sign-off.
