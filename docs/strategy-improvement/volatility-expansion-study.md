# Volatility Expansion Research Study (`SQ-INTRA-1H-VOL-EXP-V1`)

**Date (UTC):** `2026-12-04`
**Parent Strategy:** `SQ-INTRA-1H-VOL-EXP-V1` (`f2293ebe57856f7b`, `RESEARCH_RETAINED`)

---

## 1. Controlled Variants Tested (`m = 4` Family)

| Variant ID | Hash | Hypothesis | Cap / OOS | Exp20 / OOS PF | DD20 | Cluster CI95 | LOYO `excl_2024` | Outcome |
|---|---|---|---:|---|---|---|---|---|
| `SQ-INTRA-1H-VOL-EXP-V1` | `74ee6cb3da14bfb4` | Baseline `1h` ATR compression->expansion | `105 / 32` | `+0.1384R` / `0.557` | `13.44%` | `[-0.1758, +0.4976]` | `-0.0469R` | **FAIL OOS** |
| `IMP-INTRA-1H-VOL-EXP-V1` | `09556ab4850605e2` | Causal `ADX>=22` + `HTF ADX>=20` | `72 / 21` | `+0.0251R` / `0.382` | `13.15%` | `[-0.3916, +0.3865]` | `-0.1179R` | **REJECT** |
| `IMP-INTRA-1H-VOL-EXP-V2` | `c6b948c224278998` | `ADX>=20` + `vol >= 1.3x SMA20` | `93 / 28` | `+0.1770R` / `0.536` | `12.55%` | `[-0.1372, +0.5773]` | `-0.0425R` | **REJECT** |
| `IMP-INTRA-1H-VOL-EXP-V3` | `fa41319ab706d4a5` | `SHORT`-only + `ADX>=20` | `52 / 16` | `+0.2754R` / `0.374` | `10.73%` | `[-0.2316, +0.8154]` | `+0.1192R` | **REJECT** |

---

## 2. Findings

- On current live `1h` data (`32` OOS trades), `SQ-INTRA-1H-VOL-EXP-V1` collapsed to `oosPF = 0.557`, and **none** of the causal ADX, volume, or short-only filters restored OOS performance (`oosPF = 0.374–0.536`).
- **Recommendation:** Downgrade priority / consider `RETIRE` in future portfolio review; do not allocate shadow resources.
