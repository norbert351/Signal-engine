# Track A Evaluation Report: Intraday (`15m`, `1h`)

**Track:** `TRACK_A_INTRADAY` (`15m` = 2 years, `1h` = 3 years; 19 enabled `binance_usdm` symbols)  
**Source Results:** [track_a_intraday_results.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/track_a_intraday_results.json)  
**Outcome:** **`0/6` Qualified (`6/6` remain `DISABLED`)** — qualification gates preserved unchanged.

---

## 1. Track A Comparative Results (Portfolio-Capped: `maxOpen=5`, `maxSameDir=2`, `20 bps` + `1 bps/8h` funding)

| Strategy ID | TF | Raw / Capped (OOS) | `N_eff` (Clusters) | `train+val` Exp | OOS Exp | Overall Exp (`20bps` / `30bps`) | PF (`20bps` / `30bps`) | OOS PF | Max DD | 95% Cluster CI | WF Pos | Pos Syms | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `NX-INTRA-1H-MS-REGIME-V1` | `1h` | `181 / 167` (`36`) | `165.0` (`143`) | `-0.1102R` | `-0.1709R` | `-0.1233R` / `-0.1718R` | `0.82` / `0.76` | `0.74` | `29.62%` | `[-0.3196, +0.0571]` | `0.25` | `4/19` | `DISABLED` |
| `NX-INTRA-1H-OB-CHOCH-V1` | `1h` | `5969 / 2104` (`496`) | `2058.4` (`1664`) | `-0.0910R` | `-0.1457R` | `-0.1039R` / `-0.1491R` | `0.85` / `0.79` | `0.78` | `92.69%` | `[-0.1827, -0.0385]` | `0.00` | `3/19` | `DISABLED` |
| `NX-INTRA-1H-EMA-PULLBACK-V1` | `1h` | `4349 / 1779` (`434`) | `1743.1` (`1369`) | `-0.0519R` | `-0.1497R` | `-0.0758R` / `-0.1257R` | `0.89` / `0.83` | `0.79` | `81.29%` | `[-0.1423, -0.0015]` | `0.00` | `6/19` | `DISABLED` |
| `NX-INTRA-1H-VWAP-SR-CROSS-V1` | `1h` | `8164 / 2740` (`684`) | `2691.7` (`2114`) | `-0.0667R` | `-0.0982R` | `-0.0746R` / `-0.1178R` | `0.87` / `0.81` | `0.84` | `91.30%` | `[-0.1297, -0.0298]` | `0.00` | `5/19` | `DISABLED` |
| `NX-INTRA-15M-SWEEP-BMS-V1` | `15m` | `499 / 414` (`115`) | `408.6` (`343`) | `-0.1078R` | `-0.1989R` | `-0.1331R` / `-0.2182R` | `0.82` / `0.73` | `0.74` | `51.22%` | `[-0.2766, +0.0100]` | `0.00` | `8/19` | `DISABLED` |
| `NX-INTRA-15M-VOL-BREAKOUT-V1` | `15m` | `12327 / 4369` (`1123`) | `4091.7` (`2530`) | `-0.1169R` | `-0.0810R` | `-0.1077R` / `-0.1993R` | `0.86` / `0.77` | `0.90` | `99.71%` | `[-0.2547, -0.1555]` | `0.00` | `3/19` | `DISABLED` |

- **Ambiguous intrabar touches:** `0–2` per strategy (`<= 0.05%` of trades).
- **`+10%` SL sensitivity expectancy:** `-0.0806R` to `-0.1193R` (all negative).

---

## 2. Track A Scientific Findings

1. **Stop floors & regime gates reduced bleed vs `v1`, but did not create a positive intraday edge:** Moving stops to `>= 0.80%` (`15m`) and `>= 1.25%` (`1h`) with `ADX`/`HTF` filters raised `15m` PF20 from `0.67–0.73` (`v1`) to `0.82–0.86`, confirming that `v1` stops were too tight, yet net expectancy remained `-0.075R` to `-0.133R` over 2–3 years.
2. **Every Track A variant failed `train+val > 0`, `OOS > 0`, `PF >= 1.0`, `DD <= 20%`, `WF >= 0.50`, `Cluster CI > 0`, and Bonferroni significance.**
3. **Recommendation for Track A:** Do **not** deploy or shadow-activate any `15m`/`1h` rule-based variant from this set. Intraday crypto perpetuals at `20–30 bps` round-trip cost require either structural alpha beyond OHLCV indicator/SMC patterns or lower execution costs (maker-rebate microstructure) not assumed here.
