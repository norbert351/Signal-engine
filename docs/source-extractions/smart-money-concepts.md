# Source Extraction F: Smart Money Concepts in the Forex Market

- **Source Title:** Smart Money Concepts in the Forex Market
- **Author:** Unspecified
- **Original Filename:** `SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf`
- **Page Coverage:** 67 PDF pages (`pdf_page_index_1`: 1–67; preliminary markdown was truncated at 55,314 chars vs 91,892 chars in full PDF)
- **Visual Assets:** 48 assets in [smart-money-concepts/](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/smart-money-concepts/)
- **Market Context:** Specifically written for the **Forex market** (currency pairs, central bank / institutional liquidity, macro fundamental drivers). Transfer to crypto/metals requires explicit validation rather than blind assumption.

---

## 1. Main Concepts

1. **Forex Market Mechanics & Fundamental Context:**
   - Distinguishes institutional ("Smart Money") order flow from retail patterns.
   - Notes both technical liquidity dynamics and Forex fundamental drivers (interest rate differentials, central bank policy, macro news events).
2. **Market Cycles & Structure:**
   - **Break of Structure (`BOS`):** Continuation break in the direction of the prevailing trend (confirming HH in uptrend, LL in downtrend).
   - **Change of Character (`ChoCH`):** First structural break against the prevailing trend, signaling potential transition from bullish to bearish or vice versa.
3. **Imbalances / Fair Value Gaps (`FVG`):**
   - Three-candle price inefficiency where candle 1's high does not overlap candle 3's low (bullish imbalance) or candle 1's low does not overlap candle 3's high (bearish imbalance). Price tends to rebalance/mitigate these inefficiencies.
4. **Supply & Demand Zone Taxonomy:**
   - **Reversal Zones:**
     - `RBD` (**Rally-Base-Drop**): Supply zone created at a peak before a sharp drop.
     - `DBR` (**Drop-Base-Rally**): Demand zone created at a trough before a sharp rally.
   - **Continuation Zones:**
     - `RBR` (**Rally-Base-Rally**): Demand zone formed during an uptrend pause before continuing higher.
     - `DBD` (**Drop-Base-Drop**): Supply zone formed during a downtrend pause before continuing lower.
5. **Zone Refinement:**
   - Start with an HTF (Daily / `4H`) unmitigated Supply/Demand zone (Point of Interest / POI).
   - Drill down to LTF (`1H` / `15M` / `5M`) inside that HTF zone to locate the refined base / order block / unmitigated candle that caused the imbalance and BOS, tightening stop loss and increasing R:R.

---

## 2. Multi-Timeframe Strategy & Execution Workflow

- **Setup Conditions:**
  1. Determine HTF directional bias (`Daily` / `4H` BOS).
  2. Mark fresh, unmitigated HTF Supply (`RBD`/`DBD`) or Demand (`DBR`/`RBR`) zones that created an **imbalance** and **BOS**.
  3. Refine the zone on `1H`/`15M` if clear; wait for price to return and mitigate the POI.
- **Trigger & Confirmation (LTF Confirmation):**
  - Wait for price to tap into the HTF POI, then switch to LTF (`15M` / `5M` / `1M` in examples) and wait for a **Change of Character (`ChoCH`)** / LTF `BOS` in the intended direction (confirming institutional reaction rather than blindly setting limit orders).
- **Entry Logic:**
  - Enter on the pullback to the refined LTF demand/supply zone or order block created by the LTF `ChoCH`/`BOS`.
- **Stop-Loss & Invalidation Logic:**
  - Place stop loss just beyond the refined LTF zone extreme (or HTF zone extreme for conservative setups). Invalidated if price closes cleanly beyond the Supply/Demand zone.
- **Target & Management Logic:**
  - Target opposing unmitigated HTF liquidity / structural highs or lows (`BOS` targets).

---

## 3. Capital & Risk Management & No-Trade Conditions

- **Risk Rules:**
  - Fixed fractional risk (`1%` or less per trade in examples), strict adherence to `R:R` targets, avoid over-leveraging during high-impact Forex news releases.
- **No-Trade Conditions:**
  - Already-mitigated ("used") Supply/Demand zones.
  - Zones that failed to produce an imbalance or a Break of Structure.
  - Entering against HTF order flow without clear LTF `ChoCH` confirmation.
  - **Cross-Asset Caution:** Because the source is Forex-specific (24/5 FX sessions, pip spreads, central-bank cycles), applying fixed FX pip assumptions or session assumptions directly to 24/7 crypto or metals without volatility normalization is **UNSUPPORTED** by the source.

---

## 4. Unclear / Missing Information

- Exact minimum candle-body impulse ratio required to qualify a "Rally" or "Drop" leg vs "Base" candles is **UNSPECIFIED** numerically (described visually as strong impulsive departure leaving imbalance).
- Exact number of base candles allowed in `RBD`/`RBR`/`DBR`/`DBD` is **UNSPECIFIED** (examples typically show 1–4 consolidating candles).
