# Track B Evaluation Report: Swing (`4h`, `1d`)

**Track:** `TRACK_B_SWING` (`4h` & `1d` = 3 years; 19 enabled `binance_usdm` symbols)  
**Source Results:** [track_b_swing_results.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/track_b_swing_results.json)  
**Outcome:** **`0/6` Qualified (`6/6` remain `DISABLED`)** — qualification gates preserved unchanged.

---

## 1. Track B Comparative Results (Portfolio-Capped: `maxOpen=5`, `maxSameDir=2`, `20 bps` + `1 bps/8h` funding)

| Strategy ID | TF | Raw / Capped (OOS) | `N_eff` (Clusters) | `train+val` Exp | OOS Exp | Overall Exp (`20bps` / `30bps`) | PF (`20bps` / `30bps`) | OOS PF | Max DD | 95% Cluster CI | WF Pos | Pos Syms | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `NX-SWING-4H-MS-BOS-V1` | `4h` | `120 / 91` (`22`) | `89.4` (`79`) | `+0.0242R` | `-0.1742R` | `-0.0237R` / `-0.0530R` | `0.97` / `0.93` | `0.77` | `12.34%` | `[-0.3358, +0.3587]` | `0.50` | `10/19` | `DISABLED` |
| `NX-SWING-4H-EMA-TREND-V1` | `4h` | `1844 / 507` (`123`) | `503.0` (`447`) | `+0.0473R` | `-0.0562R` | `+0.0222R` / `-0.0021R` | `1.03` / `1.00` | `0.92` | `20.41%` | `[-0.0753, +0.1989]` | `0.50` | `10/19` | `DISABLED` |
| `NX-SWING-4H-OB-MITIGATION-V1` | `4h` | `1257 / 372` (`84`) | `369.9` (`332`) | `-0.0430R` | `+0.1417R` | `-0.0013R` / `-0.0235R` | `1.00` / `0.97` | `1.24` | `30.39%` | `[-0.1615, +0.1808]` | `0.25` | `10/19` | `DISABLED` |
| `NX-SWING-4H-STAGE-REV-V1` | `4h` | `2346 / 639` (`178`) | `630.0` (`543`) | `+0.0034R` | `-0.1301R` | `-0.0338R` / `-0.0574R` | `0.95` / `0.92` | `0.83` | `32.46%` | `[-0.1628, +0.0839]` | `0.50` | `8/19` | `DISABLED` |
| **`NX-SWING-1D-DONCHIAN-TREND-V1`** | `1d` | `403 / 108` (`33`) | `107.2` (`97`) | **`+0.1767R`** | **`+0.5238R`** | **`+0.2828R` / `+0.2724R`** | **`1.47` / `1.45`** | **`1.96`** | **`9.03%`** | **`[+0.0041, +0.6449]`** | **`0.75`** | **`11/19`** | `DISABLED` (`13/14` gates) |
| **`NX-SWING-1D-PULLBACK-SWING-V1`** | `1d` | `311 / 99` (`28`) | `98.8` (`93`) | **`+0.2221R`** | `+0.0451R` | **`+0.1720R` / `+0.1641R`** | **`1.34` / `1.32`** | `1.07` | **`8.27%`** | `[-0.0922, +0.4536]` | **`1.00`** | **`14/19`** | `DISABLED` (`9/14` gates) |

- **Ambiguous intrabar touches:** `0` on `5/6` strategies (`1` on `NX-SWING-4H-STAGE-REV-V1`).
- **Cost resilience (`20 bps` -> `30 bps`) on `1d`:** Only `-0.0104R` (`Donchian`) and `-0.0079R` (`Pullback`) impact, confirming the structural cost advantage of daily swing horizons.

---

## 2. Deep Dive: `NX-SWING-1D-DONCHIAN-TREND-V1` (Passed 13/14 Gates)

- **Passed (13/14):** `totalTrades=108 >= 100`, `oosTrades=33 >= 30`, `nEff=107.2 >= 30`, `overallPf20=1.47 >= 1.0`, `overallPf30=1.45 >= 1.0`, `oosPf=1.96 >= 1.15`, `trainValExp=+0.1767R > 0`, `oosNetExp=+0.5238R > 0`, `maxDrawdown=9.03% <= 20%`, `walkForward=0.75 >= 0.50`, `crossSymbolConsistent (11/19)`, `clusterCi95Lower=+0.0041 > 0`, `parameterStable (+0.3228R at +10% SL)`.
- **BTC Regime Consistency:**
  - `TREND_UP` (`50` trades): `+0.1521R`, `PF = 1.233`
  - `RANGE` (`28` trades): `+0.4653R`, `PF = 1.810`
  - `TREND_DOWN` (`30` trades): `+0.3301R`, `PF = 1.607`
- **Single Failed Gate:** `bonferroniSignificant` (`p = 0.06002` vs `alpha = 0.004167` for `N = 12`). Over `3` years on `1d` with portfolio caps (`97` clusters), statistical power is bounded by cluster count even with `+0.2828R` expectancy.

---

## 3. Track B Scientific Findings & Next Research Options

1. **Clear Horizon Separation Confirmed:** `4h` swing strategies clustered around breakeven (`PF 0.95–1.03`), whereas **`1d` trend-following (`Donchian` + `EMA Pullback`) produced strong, cost-resilient positive expectancy (`PF 1.34–1.47`, `DD 8.27%–9.03%`) across all 3 BTC regimes**.
2. **Why `0/6` Qualified:** Preserving the strict Bonferroni gate (`alpha = 0.004167`) and `totalTrades >= 100` / `oosTrades >= 30` prevented premature promotion on `97–99` daily clusters.
3. **Recommended Next Research Direction (awaiting owner decision):**
   - Test `NX-SWING-1D-DONCHIAN-TREND-V1` on **4–5 years** of Binance USD-M daily history (where symbol listing history allows) to test whether `p < 0.00417` is achieved with higher cluster count, **or** request explicit owner authorization to advance `NX-SWING-1D-DONCHIAN-TREND-V1` (`13/14` gates passed) to an isolated forward shadow experiment (`SHADOW` only, `tradingExecution = false`).
