# 04 — Consolidated Architecture

```mermaid
flowchart LR
  MD["Market Data (Binance USD-M / Twelve Data)"] --> DQ["Data Quality & Normalization"]
  DQ --> MI["Market Intelligence & Regime v2"]
  MI --> EV["Canonical Events (evt-v1) & Deduplication"]
  EV --> ST["Strategy Setups & Risk Engine"]
  ST --> OV3["Authoritative Outcome-v3 & Portfolio Accounting"]
  OV3 --> WF["Rolling Walk-Forward & Dependence Analysis"]
  WF --> QE["Qualification Engine & Shadow Tracker"]
  QE --> TG["Telegram Outbox (Gated)"]

  JSON["Immutable JSON Datasets"] --> PQ["Parquet Hive Catalog (PyArrow)"]
  PQ --> VS["Vectorized NumPy/Pandas Pre-Screener (Non-Authoritative)"]
  VS -->|"Surviving Candidates Only"| OV3
```

## Component Ownership & Boundaries
- **Authoritative (TypeScript):** Market events, signal identity, risk assessment, `outcome-v3`, `portfolio-accounting` (with consecutive-loss cooldown), `rolling-walk-forward`, `dependence-analysis`, `qualification-engine`, `shadow-tracker`, read-only NestJS APIs, BullMQ workers, and PostgreSQL/Drizzle persistence (`0001..0019`).
- **Research Acceleration (Python):** Partitioned Parquet catalog (`catalog.py`), causal vectorized pre-screener (`vectorized_screening/`, `screener.py` — explicitly `authoritative: false`), and parity validation (`validation.py`).
- **Unchanged Invariants:** No new microservices, DB tables, migrations, or API endpoints added.
