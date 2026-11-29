#!/usr/bin/env python3
"""
Generate reproducible shared parity fixtures for NX-SWING-1D-DONCHIAN-TREND-V1 (v1.0.0, hash 6c454019d7daddf2)
covering all 16 required test cases, and store them in:
  research/crypto_next_generation/fixtures/donchian_parity_fixtures.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import run_nextgen_backtests as rb

OUT_PATH = ROOT / "research" / "crypto_next_generation" / "fixtures" / "donchian_parity_fixtures.json"
DAY_MS = 86_400_000
BASE_MS = 1_700_000_000_000 // DAY_MS * DAY_MS


def make_uptrend_bars(n: int = 120, start_price: float = 100.0, step: float = 2.0, amp: float = 0.4) -> list[dict]:
    bars = []
    for i in range(n):
        c = start_price + i * step
        o = c - 0.5
        h = c + amp
        l = o - amp
        bars.append({
            "openTime": BASE_MS + i * DAY_MS,
            "closeTime": BASE_MS + (i + 1) * DAY_MS - 1,
            "open": round(o, 6),
            "high": round(h, 6),
            "low": round(l, 6),
            "close": round(c, 6),
            "volume": 1000.0 + i * 5.0,
            "complete": True,
        })
    return bars


def make_downtrend_bars(n: int = 120, start_price: float = 400.0, step: float = 2.0, amp: float = 0.4) -> list[dict]:
    bars = []
    for i in range(n):
        c = start_price - i * step
        o = c + 0.5
        h = o + amp
        l = c - amp
        bars.append({
            "openTime": BASE_MS + i * DAY_MS,
            "closeTime": BASE_MS + (i + 1) * DAY_MS - 1,
            "open": round(o, 6),
            "high": round(h, 6),
            "low": round(l, 6),
            "close": round(c, 6),
            "volume": 1000.0 + i * 5.0,
            "complete": True,
        })
    return bars


def build_fixtures() -> dict:
    # 1. Normal Donchian trend continuation
    f1 = make_uptrend_bars(130, 100.0, 2.0, 0.4)

    # 2. Channel breakout (flat consolidation then sharp breakout above 20d high)
    f2 = make_uptrend_bars(110, 100.0, 2.0, 0.4)
    for i in range(85, 105):
        f2[i]["open"] = 270.0
        f2[i]["high"] = 272.0
        f2[i]["low"] = 269.0
        f2[i]["close"] = 271.0
    f2[105]["open"] = 271.0
    f2[105]["high"] = 285.0
    f2[105]["low"] = 270.5
    f2[105]["close"] = 284.0

    # 3. Failed breakout (SL hit on next bar)
    f3 = make_uptrend_bars(120, 100.0, 2.0, 0.4)
    f3[65]["close"] = 300.0
    f3[65]["high"] = 301.0
    f3[66]["open"] = 300.0
    f3[66]["low"] = 200.0  # hits SL immediately
    f3[66]["high"] = 301.0

    # 4. Trend reversal (uptrend -> sharp downtrend -> EMA20 < EMA50 & breakdown)
    f4 = make_uptrend_bars(75, 100.0, 1.5, 0.4)
    for i in range(75, 140):
        c = 212.5 - (i - 74) * 2.5
        f4.append({
            "openTime": BASE_MS + i * DAY_MS,
            "closeTime": BASE_MS + (i + 1) * DAY_MS - 1,
            "open": round(c + 0.5, 6),
            "high": round(c + 0.8, 6),
            "low": round(c - 0.8, 6),
            "close": round(c, 6),
            "volume": 1200.0,
            "complete": True,
        })

    # 5. Sideways market (oscillating flat -> ADX < 18 -> 0 trades)
    f5 = []
    for i in range(120):
        c = 100.0 + (0.8 if i % 2 == 0 else -0.8)
        f5.append({
            "openTime": BASE_MS + i * DAY_MS,
            "closeTime": BASE_MS + (i + 1) * DAY_MS - 1,
            "open": 100.0,
            "high": 101.2,
            "low": 98.8,
            "close": c,
            "volume": 1000.0,
            "complete": True,
        })

    # 6. Insufficient historical candles (< 100)
    f6 = make_uptrend_bars(80, 100.0, 2.0, 0.4)

    # 7. Missing candles (gap of 3 days at index 70)
    f7 = make_uptrend_bars(120, 100.0, 2.0, 0.4)
    del f7[70:73]

    # 8. Duplicate candles (duplicate openTime at index 62)
    f8 = make_uptrend_bars(120, 100.0, 2.0, 0.4)
    f8.insert(63, dict(f8[62]))

    # 9. Incomplete daily candle (complete=False at breakout bar)
    f9 = make_uptrend_bars(120, 100.0, 2.0, 0.4)
    f9[65]["complete"] = False

    # 10. Invalid OHLC relationship (high < close at index 64)
    f10 = make_uptrend_bars(120, 100.0, 2.0, 0.4)
    f10[64]["high"] = f10[64]["close"] - 1.0

    # 11. Boundary condition around channel (close == prior 20d high -> no trigger)
    f11 = make_uptrend_bars(120, 100.0, 2.0, 0.4)
    prior_hi = max(b["high"] for b in f11[41:61])
    f11[61]["close"] = prior_hi  # exact equality, must NOT trigger (strict > required)
    f11[61]["high"] = prior_hi + 0.1

    # 12. Stop-loss and take-profit collision (AMBIGUOUS_SL)
    f12 = make_uptrend_bars(120, 100.0, 2.0, 0.4)
    f12[62]["open"] = 224.0
    f12[62]["high"] = 350.0  # hits TP
    f12[62]["low"] = 100.0   # AND hits SL on same bar

    # 13-15. Portfolio multi-symbol fixtures (6 simultaneous LONGs + 3 simultaneous SHORTs)
    multi_symbols = {}
    for idx in range(6):
        multi_symbols[f"LONG{idx}USDT"] = make_uptrend_bars(125, 100.0 + idx * 5, 2.0, 0.4)
    for idx in range(3):
        multi_symbols[f"SHRT{idx}USDT"] = make_downtrend_bars(125, 400.0 + idx * 5, 2.0, 0.4)

    # 16. Position closure and subsequent re-entry
    f16 = make_uptrend_bars(160, 100.0, 2.2, 0.4)

    cases = [
        {"id": "FIX-01-TREND-CONTINUATION", "symbol": "BTCUSDT", "bars": f1},
        {"id": "FIX-02-CHANNEL-BREAKOUT", "symbol": "ETHUSDT", "bars": f2},
        {"id": "FIX-03-FAILED-BREAKOUT", "symbol": "SOLUSDT", "bars": f3},
        {"id": "FIX-04-TREND-REVERSAL", "symbol": "BNBUSDT", "bars": f4},
        {"id": "FIX-05-SIDEWAYS-MARKET", "symbol": "XRPUSDT", "bars": f5},
        {"id": "FIX-06-INSUFFICIENT-CANDLES", "symbol": "ADAUSDT", "bars": f6},
        {"id": "FIX-07-MISSING-CANDLES", "symbol": "LINKUSDT", "bars": f7},
        {"id": "FIX-08-DUPLICATE-CANDLES", "symbol": "AVAXUSDT", "bars": f8},
        {"id": "FIX-09-INCOMPLETE-CANDLE", "symbol": "LTCUSDT", "bars": f9},
        {"id": "FIX-10-INVALID-OHLC", "symbol": "DOTUSDT", "bars": f10},
        {"id": "FIX-11-CHANNEL-BOUNDARY", "symbol": "TRXUSDT", "bars": f11},
        {"id": "FIX-12-SL-TP-COLLISION", "symbol": "SUIUSDT", "bars": f12},
        {"id": "FIX-16-CLOSURE-AND-REENTRY", "symbol": "NEARUSDT", "bars": f16},
    ]

    bundle = {
        "schemaVersion": "1.0.0",
        "strategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "strategyVersion": "1.0.0",
        "configHash": "6c454019d7daddf2",
        "referenceImplementation": "scripts/run_nextgen_backtests.py",
        "singleSymbolCases": cases,
        "portfolioCase": {
            "id": "FIX-13-14-15-PORTFOLIO-CAPS",
            "symbols": multi_symbols,
        },
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(bundle, indent=2) + "\n")
    print(f"Wrote {len(cases)} single-symbol cases + 1 portfolio case -> {OUT_PATH}")
    return bundle


if __name__ == "__main__":
    build_fixtures()
