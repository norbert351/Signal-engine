# 00 — Platform Audit

**Date (UTC):** `2026-11-27T23:16Z`  
**Branch:** `ops/final-deployment-signoff`  
**Baseline HEAD:** `79e7848`

---

## 1. Executive Summary

Signal Engine is a multi-package TypeScript + Python monorepo (`pnpm` + Turborepo) with a NestJS API (`apps/api`), BullMQ worker suite (`apps/worker`), shared quantitative core (`packages/core`), Drizzle/PostgreSQL persistence (`packages/database`), market-data adapters (`packages/market-data`), and a FastAPI Python research service (`services/research`).

Baseline verification prior to edits:
- `pnpm typecheck`: **8/8 tasks passed**
- `pnpm test -- --run`: **8/8 tasks passed** (`core`, `api` 37/37, `worker` 40/40, `market-data`, `database` unit)
- `TEST_DATABASE_URL=... pnpm --filter @signal-engine/database test -- --run`: **14/14 integration tests passed**
- `services/research/.venv/bin/pytest services/research/tests -q`: **69/69 tests passed**

---

## 2. Component Inventory & Status

| Component | Status | Notes |
|---|---|---|
| `packages/core` | **Working** | Deterministic indicators, `regime-engine-v2`, `multi-timeframe`, `market-structure`, `trade-outcome` (`outcome-v3`), `risk`, `signal-pipeline`, `signal-ranking`, `forward-shadow-engine`, `deepseek-research`, `ai-engine`, `news-intelligence`, `resource-policy`. |
| `packages/market-data` | **Working (minor gaps)** | `BinanceUsdMProvider` & `TwelveDataProvider` with retry/backoff, UTC normalization, OHLC validation, `findMissingCandles`, `assessMarketDataQuality`. Forex metadata & quota state not persisted to `system_health` during `ingestForex()`. |
| `packages/database` | **Working** | Drizzle schema + 20 migrations, repositories for signals, ingestion, scanner, research, intelligence, forward-shadow, system health. |
| `apps/worker` | **Partial** | `ingestion.ts` still includes `TONUSDT` in default `cryptoSymbols` list; `ingestForex()` skips `updateInstrumentMetadata()` and `system_health` quota persistence; `paper-tracker.ts` assumes stop-first on same-bar collision instead of recording ambiguity; `intelligence-worker.ts` has no public RSS/feed polling adapter. |
| `apps/api` | **Partial** | Rich REST endpoints across `dashboard`, `research`, `intelligence`, `system`, `signals`, `instruments`, `news`, `events`. `dashboard/live-markets` lacks data age, missing candles, provider status, historical coverage, and signal eligibility. `dashboard/market-intelligence` does not invoke `runMarketResearchAiAnalysis` (cached/audited). |
| `apps/api/src/dashboard.ui.ts` | **Partial** | 9-view terminal UI works, but lacks a dedicated **Market Scanner** view, lacks **Rejected Candidates** in Signal Discovery, lacks a price/level chart in Signal Detail, and renders Market Intelligence / Research / Settings mostly as raw JSON `<pre>` blocks. |
| `services/research` | **Working** | FastAPI backtesting & walk-forward engine; 69/69 pytest tests passing; parity verified against TS core. |
| `EXP-08` & `EXP-09` | **Protected / Running** | `EXP-08` (`b62f70677f206c08`) & `EXP-09` (`f97254aabcaeb0b8`) untouched. |

---

## 3. Component Dependency Map

```text
[Binance USD-M] ──▶ [packages/market-data] ──▶ [apps/worker: ingestion] ──▶ [PostgreSQL: candles, instruments]
[Twelve Data]   ──┘                                                               │
                                                                                  ▼
[Public News Feeds] ──▶ [apps/worker: intelligence-worker] ───────────────▶ [PostgreSQL: news, events, ai_model_runs]
                                                                                  │
[packages/core] ◀── [apps/worker: scanner / shadow / paper / monitor] ◀───────────┘
       │                                  │
       ▼                                  ▼
[services/research (FastAPI)] ◀── [apps/worker: backtests]     [apps/api (NestJS)] ──▶ [Dashboard UI]
```

---

## 4. Safety & Restriction Verification

- `tradingExecution=false` enforced across API controllers and UI.
- `autoApproveAllowed=false`; all 6 core strategies and 3 event strategies remain `enabled=false, approved=false`.
- `TONUSDT` remains disabled and unavailable.
- `TWELVE_DATA_API_KEY` not configured; 0 Twelve Data credits spent.
- `EXP-08` and `EXP-09` configurations, schedules, and historical records untouched.
