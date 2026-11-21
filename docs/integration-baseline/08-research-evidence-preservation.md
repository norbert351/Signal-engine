# 08 — Research Evidence Preservation

All completed alpha discovery artifacts and failed results from Track A remain preserved unmodified:
- **Pre-Registered Hypotheses:** `HYP-LIQUIDITY-SWEEP-REVERSAL`, `HYP-VOLATILITY-COMPRESSION-EXPANSION`, `HYP-FUNDING-PRICE-CONFIRMATION` ([02-hypothesis-registry.md](file:///home/deploy/Signal-engine/docs/research-acceleration/02-hypothesis-registry.md)).
- **Funding Data Audit:** Public Binance USD-M `/fapi/v1/fundingRate` covered `19/19` symbols at `>= 80%` (`0` Twelve Data credits spent).
- **Pre-Screen Results:** `0/3` hypotheses survived preliminary screening ([03-alpha-discovery-pre-screen.md](file:///home/deploy/Signal-engine/docs/research-acceleration/03-alpha-discovery-pre-screen.md)).
- **Authoritative `outcome-v3` Audit:** `HYP-LIQUIDITY-SWEEP-REVERSAL:1h_SHORT` (`1,736` signals, `1,358` portfolio-accepted) independently confirmed `status = "FAILED"` (Full PF `0.9125`, OOS PF `1.0202`, Max Drawdown `86.5207%`, `3/8` positive rolling WF folds, `N_eff = 796`, `autoApproveAllowed = false`).
- **Original Datasets Untouched:** `full_crypto_19_dataset.json` (`bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`) and `extended_crypto_19_dataset_v2.json` (`b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`).
