# 08. End-to-End Evidence Pipeline Audit

- **Trade Identity & Immutability:** Stable `tradeId` + `immutableHash` across extraction, replay, clustering, and bootstrap; duplicate IDs and rejected overflow trades are excluded cleanly.
- **Causality & Prefix Invariance:** MFE/MAE reconstruction strictly bounds `[entryTimeMs, exitTimeMs]`; exit regime uses only `closeTime <= exitTimeMs`; snapshot boundaries isolate live candles arriving after `oosEndMs`.
- **Cluster Methodology:** Bounded unequal-cluster Kish `nEff` retained (`<= rawN`), with `TIME_WINDOW`, `MARKET_EVENT`, and `SYMBOL_OVERLAP` sensitivity preserved.
