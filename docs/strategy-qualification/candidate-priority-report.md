# Signal Engine — Candidate Prioritization & Weakness Report

**Date (UTC):** `2026-12-02`
**Scope:** Existing promising research candidates (`SQ-SWING-4H-DAILY-PULLBACK-V1`, `SQ-INTRA-1H-VOL-EXP-V1`, `NX-SWING-1D-DONCHIAN-TREND-V1`, `NX-SWING-1D-PULLBACK-SWING-V1`, `NX-SWING-4H-EMA-TREND-V1`, `OSS-SWING-1D-ICHIMOKU-CLOUD-V1`) and active shadow experiments (`EXP-08`, `EXP-09`, `EXP-10`).

> **Governance Rule:** A high Research-Priority Score prioritizes further independent validation or prospective shadow observation only. It **never** confers statistical qualification or Telegram publication eligibility.

---

## 1. Transparent Research-Priority Scoring Model (0–100)

| Component | Weight | Criteria |
|---|---:|---|
| OOS Expectancy & OOS PF | 25 | `oosNetExp > 0` and `oosPf >= 1.15` without train-to-OOS decay |
| Sample Adequacy | 15 | `cappedTrades >= 100`, `oosTrades >= 30`, `nEff >= 30` |
| Statistical Significance & CI | 20 | Positive `clusterCi95Lower` (+12) and multiple-testing proximity (+8) |
| Walk-Forward & Cross-Symbol | 20 | `walkForwardPositiveRatio >= 0.75` and broad positive symbol share |
| Drawdown & Cost Resilience | 20 | `maxDd <= 20%` and `overallPf30bps >= 1.15` |

---

## 2. Candidate Ranking Table

| Rank | Strategy ID | Priority Score | Current Registry Status | Key Strengths | Blocking Statistical Gaps |
|---:|---|---:|---|---|---|
| **1** | `SQ-SWING-4H-DAILY-PULLBACK-V1` | **78 / 100** | `RESEARCH_RETAINED` | `485` capped / `123` OOS; `oosPf20=1.175`; `clusterCi95=[+0.0321, +0.3420]`; `WF=1.0`; positive in `2024/2025/2026` & `13/19` symbols; `LOSO=+0.0857R` | Fails Bonferroni (`p=0.027153 > 0.00625`); `maxDd=18.44%` near `20%` limit |
| **2** | `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`) | **72 / 100** | `SHADOW_ONLY` | `108` capped / `33` OOS; `oosPf20=1.9430`; `overallPf30=1.4418`; `maxDd=9.03%`; positive in all 3 BTC regimes | `TRXUSDT` = `38.44%` of net R (`+0.1954R` excl. TRX); PCG32 CI `[-0.0183, +0.5986]` crosses zero; `bonfP=0.463576 > 0.004167` |
| **3** | `SQ-INTRA-1H-VOL-EXP-V1` | **56 / 100** | `RESEARCH_RETAINED` | `148` capped / `47` OOS; `overallPf20=1.4728`; `maxDd=7.48%`; `WF=1.0`; `13/19` symbols; `LOSO=+0.2118R` | Severe OOS decay (`+0.3929R` TV -> `+0.0329R` OOS, `oosPf20=1.05`); `2024->2026` decay; CI crosses zero |
| **4** | `NX-SWING-1D-PULLBACK-SWING-V1` | **48 / 100** | `RESEARCH_RETAINED` | `maxDd=8.27%`; `overallPf30=1.3219`; `14/19` symbols; `WF=1.0`; positive across all 3 BTC regimes | Insufficient sample (`99 < 100`, `28 OOS < 30`); `oosPf20=1.0742 < 1.15`; CI crosses zero |
| **5** | `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` | **34 / 100** | `INSUFFICIENT_EVIDENCE` | Causal Kumo/TK breakout (`oosExp20=+0.5098R`) | `oosTrades=24 < 30`; CI `[-0.1435, +0.5243]` crosses zero; `pBonf=0.71219` |
| **6** | `NX-SWING-4H-EMA-TREND-V1` | **22 / 100** | `RESEARCH_RETAINED` | `507` capped / `123` OOS | Negative OOS (`-0.0562R`, `oosPf20=0.9203`); `overallPf30=0.997 < 1.0`; `maxDd=20.41% > 20%` |

---

## 3. Active Shadow Experiments (`EXP-08`, `EXP-09`, `EXP-10`)

- **`EXP-08-FORWARD-SHADOW-V1` (`MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED`, `b62f70677f206c08`):** `3/30` unique observation days (`4` accepted / `13` rejected, `3` resolved outcomes). `INSUFFICIENT_EVIDENCE`.
- **`EXP-09-HTF-A2-BFG-SHADOW-V1` (`HTF-A2-TREND-PULLBACK-SHORT:4h_SHORT:BFG_SL_MIN15_R6`, `f97254aabcaeb0b8`):** `8/30` unique observation days (`16` accepted / `177` rejected, `16` resolved outcomes). `INSUFFICIENT_EVIDENCE`.
- **`EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`NX-SWING-1D-DONCHIAN-TREND-V1`, `6c454019d7daddf2`):** `1/30` unique observation days (`0` signals). `INSUFFICIENT_EVIDENCE` (`SHADOW_ONLY`).

---

## 4. Detailed Weakness & Concentration Analysis

1. **`SQ-SWING-4H-DAILY-PULLBACK-V1`:**
   - **Cost Sensitivity:** `overallPf` drops from `1.1681` (20 bps) to `1.1304` (30 bps); higher-cost execution (>30 bps) compresses edge materially.
   - **Drawdown:** `18.44%` at 20 bps sits just `1.56` percentage points below the `20%` hard gate.
   - **Symbol Concentration:** Top symbol is `BTCUSDT`; excluding `BTCUSDT`, expectancy remains positive (`+0.0857R`, `-22.5%` relative drop).
   - **Multiple-Testing:** `p = 0.027153` passes unadjusted `0.05`, but fails `m = 8` Bonferroni (`0.00625`).
2. **`NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`):**
   - **Symbol Concentration:** `TRXUSDT` alone contributes `+11.5879R` (`38.44%` of total `+30.1486R` net R at 20 bps), followed by `UNIUSDT` (`22.6%`). Excluding `TRXUSDT`, expectancy drops from `+0.2792R` to `+0.1954R`.
   - **Walk-Forward Dip:** Fold 2 is negative (`-0.2348R`, 27 trades), though Folds 1, 3, and 4 are positive (`+0.4244R`, `+0.3444R`, `+0.5827R`).
   - **Low-Frequency Sample:** Only `108` capped trades (`33` OOS) over 3 years (`1,097` 1d bars/symbol), making prospective accumulation slow (~1–3 signals/month).
3. **`SQ-INTRA-1H-VOL-EXP-V1`:**
   - **Temporal Decay:** Expectancy declines monotonically from `2024` (`+0.6392R`, 47 trades) -> `2025` (`+0.1569R`, 40 trades) -> `2026` (`+0.0806R`, 61 trades), causing OOS failure (`oosPf20 = 1.05 < 1.15`).
   - **Top Symbol:** `ARBUSDT`; excluding it leaves `+0.2118R` overall, but recent-regime edge is thin.
4. **`NX-SWING-4H-EMA-TREND-V1`:**
   - **Regime Vulnerability:** Only positive in `TREND_UP` (`+0.0691R`, `pf=1.101`); negative in `RANGE` (`-0.0095R`) and `TREND_DOWN` (`-0.0200R`), and negative overall in OOS (`-0.0562R`).
