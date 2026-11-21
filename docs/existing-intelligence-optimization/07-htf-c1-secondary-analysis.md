# 07 — HTF-C1 Secondary Analysis

Reference: `HTF-C1-TREND-ALIGNED-SR-REV` (Frozen baseline: `538` accepted, `153` OOS, `NetR = +0.0046R`, `PF = 1.0072`, `OOS PF = 1.2442`, `DD = 40.90%`, `WF = 3/6`).

## Ablation Summary (`stage_a_ablation_and_attribution.json`)
- `A_BASELINE`: `acc=538`, `PF=1.0072`, `OOS PF=1.2442`, `NetR=+0.0046R`, `DD=40.90%`, `WF=3/6`
- `B_MARKET_STRUCTURE`: `acc=379`, `PF=0.9431`, `OOS PF=0.8832`, `NetR=-0.0378R` (degraded)
- `C_REGIME_V2`: `acc=197`, `PF=0.9198`, `OOS PF=0.9259`, `NetR=-0.0533R` (degraded)
- `D2_LIQUIDITY_STRICT_SWEEP`: `acc=341`, `PF=1.0273`, `OOS PF=1.3317`, `NetR=+0.0173R`, `DD=28.79%` (marginal)
- `E_CANDLESTICK`: `acc=232`, `PF=0.7880`, `NetR=-0.1484R` (severely degraded)
- **`F_MTF_ALIGNMENT`**: `acc=303`, `PF=1.2044`, `OOS PF=1.1784`, `NetR=+0.1195R`, `DD=28.84%`, `WF=3/6`
- `G_CROSS_MARKET_BTC`: `acc=487`, `PF=1.0344`, `OOS PF=1.1294`, `NetR=+0.0217R`, `DD=32.01%`

## Assessment
`F_MTF_ALIGNMENT` improves `HTF-C1` PF (`1.0072 -> 1.2044`), but `DD` remains `28.84% > 20%` and other intelligence layers (`B`, `C`, `E`, `H`) degrade it. `HTF-C1` remains **unqualified** and should stay a low-priority secondary candidate behind `HTF-A2`.
