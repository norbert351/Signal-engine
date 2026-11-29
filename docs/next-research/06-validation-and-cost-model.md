# Phase E1: Validation Windows & Transaction Cost Model

**Tracks:** Strictly separated between **Track A (Intraday: `15m`, `1h`)** and **Track B (Swing: `4h`, `1d`)**.

---

## 1. Chronological Split Design (Zero Lookahead / Zero Overlap)

| Horizon | Total Depth | Train Window | Validation Window | Out-of-Sample (OOS) |
| :--- | :--- | :--- | :--- | :--- |
| **Track A (`15m`)** | `24 months` (`730d`) | First `12 months` (50%) | Next `6 months` (25%) | Final `6 months` (25%) |
| **Track A (`1h`)** | `36 months` (`1095d`) | First `18 months` (50%) | Next `9 months` (25%) | Final `9 months` (25%) |
| **Track B (`4h`)** | `36 months` (`1095d`) | First `18 months` (50%) | Next `9 months` (25%) | Final `9 months` (25%) |
| **Track B (`1d`)** | `36 months` (`1095d`) | First `18 months` (50%) | Next `9 months` (25%) | Final `9 months` (25%) |

- Walk-forward evaluation uses expanding/rolling chronological folds inside each track (`>= 4` OOS folds) with no parameter re-fitting on OOS data.
- `train + val` expectancy must be **strictly positive** (`> 0`) independently of OOS; OOS luck alone cannot rescue negative `train+val` (as enforced in `v1`/`v2`).

---

## 2. Binance USD-M Transaction Cost & Funding Model

From `packages/core/src/cost-model.ts`:
- **Primary Cost Model (`cost-v2-20bps`):** `20 bps` round-trip (taker/maker blend + spread + slippage).
- **Stress Cost Model (`cost-v3-30bps`):** `30 bps` round-trip adverse liquidity/volatility stress.
- **Tiered Liquidity Model (`cost-v2-tiered`):** Tier-1 (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `BNBUSDT`: `16 bps`), Tier-2 (`20 bps`), Tier-3 (`24 bps`).
- **Funding Rate Carry:** `1.0 bps` per 8-hour funding interval (`3.0 bps/day`) accrued over exact open holding duration — especially critical for Track B multi-day holds.

---

## 3. Intrabar Execution & `AMBIGUOUS` Bar Handling

- Signal entry occurs strictly on **next bar open** after signal bar close (zero intra-bar lookahead).
- Where `1m` candles cover the trade bar, SL vs TP order is resolved deterministically at 1-minute resolution.
- Where `1m` coverage is absent (deep historical window prior to `1m` retention), any bar touching **both** SL and TP is flagged `AMBIGUOUS`, logged explicitly, and **conservatively resolved as a Stop-Loss hit** in primary & stress runs (no optimistic tie-breaking).
