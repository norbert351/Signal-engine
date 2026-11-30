# 06. Source Knowledge and Implementation Consistency

**Status:** PASS  
**Sources Verified:**
- `docs/source-extractions/wade-fx-setups.md` (`research/source-materials/4_5994601076114852448.pdf`)
- `docs/source-extractions/smart-money-concepts.md` (`research/source-materials/SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf`)
- Plus 4 additional verified extractions in `docs/source-extractions/` (`candlestick-trading-bible.md`, `emperorbtc-manual.md`, `emperorbtc-stop-loss.md`, `rayner-reversal.md`) and 6 PDFs in `research/source-materials/`.

## 1. Rule-by-Rule Consistency Matrix

| Concept | Source Reference | Implementation (`packages/core/src/mtf-structure.ts`) | Match? | Evidence Type & Notes |
|---|---|---|---|---|
| Break of Structure (`BOS`) | `smart-money-concepts.md` §1.2; `wade-fx-setups.md` §1.1 (BMS) | `b.close > lastConfirmedHigh.price` when `trendBias !== -1` (`BOS_BULL`); `b.close < lastConfirmedLow.price` when `trendBias !== 1` (`BOS_BEAR`) | **MATCHES** | Original-source + Engineering (`close` beyond confirmed pivot, `leftBars=3, rightBars=3`). |
| Change of Character (`ChoCH`) | `smart-money-concepts.md` §1.2; `wade-fx-setups.md` §1.1 (SMS) | First `close` beyond opposing confirmed pivot when `trendBias` is opposite (`CHOCH_BULL` / `CHOCH_BEAR`) | **MATCHES** | Original-source + Engineering. |
| Liquidity Sweep (`SH`) | `wade-fx-setups.md` §1.3, §2 Setup A1 | Wick pierces pivot (`b.high > high`) and closes back inside (`b.close < high`) -> `LIQUIDITY_SWEEP_BEAR` (and symmetric `BULL`) | **MATCHES** | Original-source + Engineering (requires confirmed rejection close). |
| Fair Value Gap (`FVG`) | `smart-money-concepts.md` §1.3; `wade-fx-setups.md` §1.4 | 3-bar non-overlapping gap (`b.low > b0.high` or `b.high < b0.low`) with `>= 0.25 * ATR(14)` filter and mitigation tracking | **MATCHES** | Original-source + Engineering (`0.25 * ATR` noise floor is an engineering interpretation). |
| Causal Pivot Confirmation | Engineering requirement (not numerical in PDFs) | Pivot at `p = i - rightBars` confirmed strictly at `i >= p + rightBars` | **PASS** | Prevents future-bar lookahead while preserving swing definition. |
| Cross-Asset Transfer Caution | `smart-money-concepts.md` §3; `wade-fx-setups.md` §1.5 | Tested empirically on 24/7 crypto; all SMC/BOS/FVG/OB variants remain `DISABLED` (`qualified: false`) | **MATCHES** | Historical market-data evidence confirms FX concepts cannot be assumed profitable on 24/7 crypto. |
