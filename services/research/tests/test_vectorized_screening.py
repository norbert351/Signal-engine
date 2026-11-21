from __future__ import annotations

import numpy as np
import pandas as pd

from signal_engine_research.vectorized_screening import (
    HYPOTHESIS_REGISTRY,
    atr,
    bb_bandwidth,
    causal_percentile_rank,
    ema,
    generate_hypothesis_a_signals,
    generate_hypothesis_b_signals,
    generate_hypothesis_c_signals,
    rolling_swing_high,
    rolling_swing_low,
    run_vectorized_screen,
    volume_zscore,
)


def _synthetic_ohlcv(n: int = 220, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    t0 = 1_760_000_000_000
    closes = [100.0]
    for _ in range(n - 1):
        closes.append(max(10.0, closes[-1] * (1.0 + rng.normal(0.0, 0.01))))
    rows = []
    for i, c in enumerate(closes):
        o = closes[i - 1] if i > 0 else c
        h = max(o, c) * (1.0 + abs(rng.normal(0.002, 0.002)))
        l = min(o, c) * (1.0 - abs(rng.normal(0.002, 0.002)))
        rows.append(
            {
                "symbol": "BTCUSDT",
                "timeframe": "1h",
                "open_ms": t0 + i * 3_600_000,
                "close_ms": t0 + i * 3_600_000 + 3_599_999,
                "open": float(o),
                "high": float(h),
                "low": float(l),
                "close": float(c),
                "volume": float(1000.0 + abs(rng.normal(0, 300.0))),
            }
        )
    return pd.DataFrame(rows)


def test_causal_features_no_lookahead():
    df_full = _synthetic_ohlcv(180)
    df_prefix = df_full.iloc[:120].copy()

    for fn in [
        lambda d: ema(d["close"], 20),
        lambda d: atr(d, 14),
        lambda d: rolling_swing_high(d["high"], 20),
        lambda d: rolling_swing_low(d["low"], 20),
        lambda d: bb_bandwidth(d["close"], 20),
        lambda d: causal_percentile_rank(bb_bandwidth(d["close"], 20), 50),
        lambda d: volume_zscore(d["volume"], 20),
    ]:
        s_full = fn(df_full).iloc[:120]
        s_pref = fn(df_prefix)
        np.testing.assert_allclose(
            s_full.fillna(-9999.0).to_numpy(),
            s_pref.fillna(-9999.0).to_numpy(),
            rtol=1e-12,
            atol=1e-12,
        )


def test_hypothesis_a_and_b_screen_non_authoritative():
    df = _synthetic_ohlcv(260)
    # Inject a clean liquidity sweep at bar 200
    df.loc[200, "low"] = float(df.loc[176:199, "low"].min()) * 0.985
    df.loc[200, "open"] = float(df.loc[176:199, "low"].min()) * 1.002
    df.loc[200, "close"] = float(df.loc[176:199, "low"].min()) * 1.004
    df.loc[200, "volume"] = float(df["volume"].mean() + 4.0 * df["volume"].std())

    res_a = run_vectorized_screen(
        df, generate_hypothesis_a_signals, HYPOTHESIS_REGISTRY["HYP-LIQUIDITY-SWEEP-REVERSAL"]
    )
    assert res_a["authoritative"] is False
    assert res_a["totalTrades"] >= 1

    res_b = run_vectorized_screen(
        df, generate_hypothesis_b_signals, HYPOTHESIS_REGISTRY["HYP-VOLATILITY-COMPRESSION-EXPANSION"]
    )
    assert res_b["authoritative"] is False
    assert "profitFactor" in res_b


def test_hypothesis_c_requires_funding_and_is_causal():
    df = _synthetic_ohlcv(120)
    manifest_c = HYPOTHESIS_REGISTRY["HYP-FUNDING-PRICE-CONFIRMATION"]
    assert generate_hypothesis_c_signals(df, manifest_c, None) is None

    funding = pd.DataFrame(
        [
            {"fundingTime": int(df.loc[60, "open_ms"]), "fundingRate": -0.0008},
        ]
    )
    df.loc[62, "close"] = float(df.loc[40:61, "close"].max()) * 1.02
    df.loc[62, "open"] = float(df.loc[62, "close"]) * 0.99
    df.loc[62, "volume"] = float(df["volume"].mean() + 3.0 * df["volume"].std())

    sigs = generate_hypothesis_c_signals(df, manifest_c, funding)
    assert sigs is not None
    assert all(int(idx) >= 60 for idx in sigs["indices"])
