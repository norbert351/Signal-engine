# 08 — Recommended Target Architecture

**Date:** 2026-11-21

The target architecture preserves our exact stack (NestJS/TS + Python FastAPI + PostgreSQL/Drizzle + Redis/BullMQ + Binance USD-M + Twelve Data + DeepSeek + Telegram) and isolates any external libraries behind clean adapters:

- **NestJS & TypeScript (`apps/api`, `apps/worker`, `packages/core`, `packages/market-data`, `packages/database`):**
  - Authoritative ingestion (`BinanceUsdMProvider`, `TwelveDataProvider`), canonical events (`evt-v1`), signal pipeline (`sig-id-v1`), `regime-v2`, `risk-engine-v1`, `outcome-v3`, `shadow-tracker`, `qualification-engine`, read-only APIs, and gated Telegram outbox.
- **Python Research Service (`services/research`):**
  - **Parquet/PyArrow Data Catalog** (adapted from NautilusTrader's `ParquetDataCatalog` pattern) for fast 365d+ dataset I/O.
  - **NumPy/Pandas Vectorized Pre-Screener** (adapted from `vectorbt` pattern, 100% Apache/MIT-clean dependencies) for rapid hypothesis discovery, feeding into authoritative `outcome-v3` + `rolling-walk-forward` + `dependence-analysis` validation.
  - **OpenBB-style `Fetcher` Adapter** (optional) if future orthogonal research feeds (e.g., funding/OI/macro) are added.

```mermaid
flowchart LR
  BIN["Binance USD-M (Public)"] --> ING["TS Ingestion Worker"]
  TD["Twelve Data (Forex/Metals, Quota-Guarded)"] --> ING
  ING --> PG["PostgreSQL + Drizzle"]
  PG --> PARQ["PyArrow / Parquet Catalog (Python)"]
  PARQ --> VSCR["Vectorized Hypothesis Pre-Screener (NumPy/Pandas)"]
  VSCR --> AUTH["Authoritative Validation (outcome-v3 + Rolling WF + N_eff)"]
  AUTH --> QUAL["Qualification Engine (Non-Lowerable Gates)"]
  PG --> SHAD["Continuous Shadow Scanner (regime-v2 + evt-v1 + sig-id-v1)"]
  SHAD --> PG
  PG --> API["NestJS Read-Only Research API"]
  QUAL -->|"Manual Approval Only (Currently 0/6)"| TG["Gated Telegram Outbox"]
  PG --> DS["Optional Async DeepSeek Commentary"]
```
