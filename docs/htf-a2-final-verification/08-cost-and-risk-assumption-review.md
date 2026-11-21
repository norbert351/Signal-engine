# 08 — Cost and Risk Assumption Review

- **Cost Sensitivity (`BFG_SL_MIN15__R6`, `334` accepted, `70` OOS):**
  - `cost-v1-10bps`: `PF = 1.3519`, `OOS PF = 1.9318`, `NetR = +0.1866R`, `DD = 17.97%`
  - `cost-v2-20bps` (Primary): `PF = 1.3271`, `OOS PF = 1.8966`, `NetR = +0.1760R`, `DD = 18.45%`
  - `cost-v3-30bps`: `PF = 1.2834`, `OOS PF = 1.8371`, `NetR = +0.1560R`, `DD = 19.55%` (passes `<= 20%` DD)
  - `cost-v4-50bps` (Stressed): `PF = 1.1838`, `OOS PF = 1.7021`, `NetR = +0.1064R`, **`DD = 23.23%`** (**fails `<= 20%` DD gate**; explicitly retained and not hidden)
  - `cost-v2-tiered` (Majors `BTC/ETH/SOL/BNB/XRP` vs Alts tiered): `PF = 1.3062`, `OOS PF = 1.8745`, `NetR = +0.1665R`, `DD = 19.10%`
- **Risk & Liquidity Tiers:** `cost-v2-20bps` (or `cost-v2-tiered` for symbol-tiered slippage) is appropriate for Binance USD-M perpetuals; `50 bps` stress represents extreme illiquidity where `1.0%` base risk exceeds the `20%` DD cap (`23.23%`). No paid providers or Twelve Data credits were used.
