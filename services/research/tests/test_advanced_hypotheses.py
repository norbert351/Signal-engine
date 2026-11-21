"""Causality and schema tests for advanced market-behaviour hypothesis generators."""

from __future__ import annotations

import numpy as np
import pandas as pd

from signal_engine_research.vectorized_screening.advanced_hypotheses import (
    ADVANCED_HYPOTHESIS_REGISTRY,
    generate_mb_crossmarket_01,
    generate_mb_derivatives_01,
    generate_mb_liquidity_01,
    generate_mb_liquidity_02,
    generate_mb_volatility_01,
    generate_mb_volatility_02,
)


def _synthetic_ohlcv(n: int = 240, seed: int = 42, symbol: str = "ETHUSDT") -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    returns = rng.normal(0.0, 0.012, size=n)
    close = 100.0 * np.exp(np.cumsum(returns))
    open_ = np.roll(close, 1)
    open_[0] = 100.0
    spread = np.abs(rng.normal(0.008, 0.006, size=n)) * close
    high = np.maximum(open_, close) + spread
    low = np.minimum(open_, close) - spread
    vol = rng.lognormal(mean=8.0, sigma=0.8, size=n)
    open_ms = np.arange(n, dtype=np.int64) * 3_600_000 + 1_700_000_000_000
    close_ms = open_ms + 3_599_999
    return pd.DataFrame(
        {
            "symbol": symbol,
            "timeframe": "1h",
            "open_ms": open_ms,
            "close_ms": close_ms,
            "open": open_,
            "high": high,
            "low": low,
            "close": close,
            "volume": vol,
        }
    )


def test_advanced_hypotheses_causal_prefix_invariance() -> None:
    df_full = _synthetic_ohlcv(260, seed=7, symbol="ETHUSDT")
    cutoff = 180
    df_prefix = df_full.iloc[:cutoff].copy()

    funding_full = pd.DataFrame(
        {
            "fundingTime": df_full["close_ms"].iloc[::8].to_numpy(),
            "fundingRate": np.linspace(-0.0005, 0.0001, len(df_full.iloc[::8])),
        }
    )
    funding_prefix = funding_full[funding_full["fundingTime"] <= int(df_prefix["close_ms"].iloc[-1])].copy()

    btc_full = pd.DataFrame(
        {
            "close_ms": df_full["close_ms"].to_numpy(),
            "btc_ret_24": np.zeros(len(df_full)),
            "btc_calm": np.ones(len(df_full), dtype=bool),
        }
    )
    btc_prefix = btc_full.iloc[:cutoff].copy()

    cases = [
        ("MB-LIQUIDITY-01", generate_mb_liquidity_01, None, None),
        ("MB-LIQUIDITY-02", generate_mb_liquidity_02, None, None),
        ("MB-VOLATILITY-01", generate_mb_volatility_01, None, None),
        ("MB-VOLATILITY-02", generate_mb_volatility_02, None, None),
        ("MB-DERIVATIVES-01", generate_mb_derivatives_01, funding_full, funding_prefix),
        ("MB-CROSSMARKET-01", generate_mb_crossmarket_01, btc_full, btc_prefix),
    ]

    for hyp_id, fn, ext_full, ext_pref in cases:
        manifest = ADVANCED_HYPOTHESIS_REGISTRY[hyp_id]
        res_full = fn(df_full, manifest, ext_full)
        res_pref = fn(df_prefix, manifest, ext_pref)
        if res_full is None:
            assert res_pref is None
            continue
        mask_full = res_full["indices"] < cutoff
        idx_full = res_full["indices"][mask_full]
        idx_pref = res_pref["indices"] if res_pref is not None else np.array([], dtype=int)
        assert np.array_equal(idx_full, idx_pref), f"Lookahead detected in {hyp_id}"
        if len(idx_pref) > 0:
            assert np.array_equal(res_full["directions"][mask_full], res_pref["directions"])
            assert np.allclose(res_full["entries"][mask_full], res_pref["entries"], atol=1e-12)
