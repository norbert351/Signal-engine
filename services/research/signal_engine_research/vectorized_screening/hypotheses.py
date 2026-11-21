from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .features import (
    atr,
    bb_bandwidth,
    causal_percentile_rank,
    ema,
    rolling_swing_high,
    rolling_swing_low,
    volume_zscore,
)
from .manifests import HypothesisManifest


HYPOTHESIS_REGISTRY: dict[str, HypothesisManifest] = {
    "HYP-LIQUIDITY-SWEEP-REVERSAL": HypothesisManifest(
        hypothesis_id="HYP-LIQUIDITY-SWEEP-REVERSAL",
        name="Liquidity Sweep & Failed Breakdown/Breakout Reversal",
        mechanism="When price sweeps a 24-bar liquidity pool (prior swing high/low) on elevated volume (>= 1.0 sigma) and immediately reclaims inside the range with a rejection wick, trapped breakout participants fuel a mean-reversion move.",
        timeframe="1h",
        direction="BOTH",
        entry_rule="Close reclaims prior 24-bar swing high/low after intrabar sweep with >=35% rejection wick and volume z-score >= 1.0.",
        stop_rule="Sweep extreme +/- 0.35 * ATR(14).",
        target_rule="2.0R fixed reward-to-risk.",
        max_hold_bars=36,
        cost_bps=20.0,
        parameters={
            "swing_lookback": 24,
            "vol_z_min": 1.0,
            "wick_ratio_min": 0.35,
            "atr_stop_buffer": 0.35,
            "rr_target": 2.0,
        },
    ),
    "HYP-VOLATILITY-COMPRESSION-EXPANSION": HypothesisManifest(
        hypothesis_id="HYP-VOLATILITY-COMPRESSION-EXPANSION",
        name="Volatility Compression Squeeze & Directional Expansion",
        mechanism="Multi-bar Bollinger BandWidth compression (<=20th percentile of trailing 100 bars) followed by a volume-confirmed 20-bar channel breakout aligned with EMA(50) trend captures volatility expansion regimes.",
        timeframe="1h",
        direction="BOTH",
        entry_rule="Prior 3 bars in bottom 20% BB bandwidth; current bar breaks 20-bar high/low with close aligned with EMA(50) and volume z-score >= 1.0.",
        stop_rule="1.5 * ATR(14) from entry.",
        target_rule="2.2R fixed reward-to-risk.",
        max_hold_bars=48,
        cost_bps=20.0,
        parameters={
            "bb_window": 20,
            "pct_window": 100,
            "squeeze_pct_max": 0.20,
            "min_squeeze_bars": 3,
            "channel_lookback": 20,
            "vol_z_min": 1.0,
            "atr_stop_mult": 1.5,
            "rr_target": 2.2,
        },
    ),
    "HYP-FUNDING-PRICE-CONFIRMATION": HypothesisManifest(
        hypothesis_id="HYP-FUNDING-PRICE-CONFIRMATION",
        name="Crowded Funding Extremes + Price Structure Confirmation",
        mechanism="Extreme perpetual funding rates indicate crowded leverage; entering against the crowded side only when price confirms a structural reversal (reclaiming/breaking EMA20 with volume) avoids catching falling knives.",
        timeframe="1h",
        direction="BOTH",
        entry_rule="Causal trailing fundingRate >= +0.0004 with bearish close < EMA(20) (SHORT) or <= -0.0004 with bullish close > EMA(20) (LONG) and volume z-score >= 0.5.",
        stop_rule="1.5 * ATR(14) from entry.",
        target_rule="2.0R fixed reward-to-risk.",
        max_hold_bars=48,
        cost_bps=20.0,
        parameters={
            "funding_threshold": 0.0004,
            "ema_window": 20,
            "vol_z_min": 0.5,
            "atr_stop_mult": 1.5,
            "rr_target": 2.0,
        },
    ),
}


def get_pre_registered_hypotheses() -> list[HypothesisManifest]:
    return list(HYPOTHESIS_REGISTRY.values())


def generate_hypothesis_a_signals(
    df: pd.DataFrame,
    manifest: HypothesisManifest,
    extra_data: pd.DataFrame | None = None,
) -> dict[str, np.ndarray] | None:
    p = manifest.parameters
    lookback = int(p.get("swing_lookback", 24))
    vol_z_min = float(p.get("vol_z_min", 1.0))
    wick_min = float(p.get("wick_ratio_min", 0.35))
    atr_buf = float(p.get("atr_stop_buffer", 0.35))
    rr = float(p.get("rr_target", 2.0))

    if len(df) < lookback + 20:
        return None

    high = df["high"].astype(float)
    low = df["low"].astype(float)
    open_ = df["open"].astype(float)
    close = df["close"].astype(float)
    rng = (high - low).replace(0.0, np.nan)

    prev_low = rolling_swing_low(low, lookback=lookback)
    prev_high = rolling_swing_high(high, lookback=lookback)
    atr_s = atr(df, period=14)
    vol_z = volume_zscore(df["volume"], window=20)

    lower_wick = (np.minimum(open_, close) - low) / rng
    upper_wick = (high - np.maximum(open_, close)) / rng

    long_mask = (
        (low < prev_low)
        & (close > prev_low)
        & (lower_wick >= wick_min)
        & (vol_z >= vol_z_min)
        & atr_s.notna()
    )
    short_mask = (
        (high > prev_high)
        & (close < prev_high)
        & (upper_wick >= wick_min)
        & (vol_z >= vol_z_min)
        & atr_s.notna()
    )

    if manifest.direction == "LONG":
        short_mask = pd.Series(False, index=df.index)
    elif manifest.direction == "SHORT":
        long_mask = pd.Series(False, index=df.index)

    # Disallow simultaneous both-direction bar
    both = long_mask & short_mask
    long_mask = long_mask & ~both
    short_mask = short_mask & ~both

    long_idx = np.flatnonzero(long_mask.to_numpy())
    short_idx = np.flatnonzero(short_mask.to_numpy())

    indices = np.concatenate([long_idx, short_idx])
    if len(indices) == 0:
        return None

    order = np.argsort(indices)
    indices = indices[order]
    is_long = np.isin(indices, long_idx)
    directions = np.where(is_long, "LONG", "SHORT")

    close_arr = close.to_numpy()
    low_arr = low.to_numpy()
    high_arr = high.to_numpy()
    atr_arr = atr_s.to_numpy()

    entries = close_arr[indices]
    stops = np.where(
        is_long,
        low_arr[indices] - atr_buf * atr_arr[indices],
        high_arr[indices] + atr_buf * atr_arr[indices],
    )
    risk = np.abs(entries - stops)
    targets = np.where(is_long, entries + rr * risk, entries - rr * risk)

    return {
        "indices": indices,
        "directions": directions,
        "entries": entries,
        "stops": stops,
        "targets": targets,
    }


def generate_hypothesis_b_signals(
    df: pd.DataFrame,
    manifest: HypothesisManifest,
    extra_data: pd.DataFrame | None = None,
) -> dict[str, np.ndarray] | None:
    p = manifest.parameters
    bb_win = int(p.get("bb_window", 20))
    pct_win = int(p.get("pct_window", 100))
    squeeze_max = float(p.get("squeeze_pct_max", 0.20))
    min_squeeze = int(p.get("min_squeeze_bars", 3))
    ch_lookback = int(p.get("channel_lookback", 20))
    vol_z_min = float(p.get("vol_z_min", 1.0))
    atr_mult = float(p.get("atr_stop_mult", 1.5))
    rr = float(p.get("rr_target", 2.2))

    if len(df) < pct_win + bb_win + 10:
        return None

    close = df["close"].astype(float)
    bw = bb_bandwidth(close, window=bb_win)
    bw_pct = causal_percentile_rank(bw, window=pct_win)
    # Require prior min_squeeze bars (t-min_squeeze .. t-1) to be compressed
    was_squeezed = (
        (bw_pct.shift(1) <= squeeze_max)
        .rolling(window=min_squeeze, min_periods=min_squeeze)
        .min()
        == 1.0
    )

    prev_high = rolling_swing_high(df["high"], lookback=ch_lookback)
    prev_low = rolling_swing_low(df["low"], lookback=ch_lookback)
    ema50 = ema(close, span=50)
    atr_s = atr(df, period=14)
    vol_z = volume_zscore(df["volume"], window=20)

    long_mask = (
        was_squeezed
        & (close > prev_high)
        & (close > ema50)
        & (vol_z >= vol_z_min)
        & atr_s.notna()
    )
    short_mask = (
        was_squeezed
        & (close < prev_low)
        & (close < ema50)
        & (vol_z >= vol_z_min)
        & atr_s.notna()
    )

    if manifest.direction == "LONG":
        short_mask = pd.Series(False, index=df.index)
    elif manifest.direction == "SHORT":
        long_mask = pd.Series(False, index=df.index)

    long_idx = np.flatnonzero(long_mask.to_numpy())
    short_idx = np.flatnonzero(short_mask.to_numpy())
    indices = np.concatenate([long_idx, short_idx])
    if len(indices) == 0:
        return None

    order = np.argsort(indices)
    indices = indices[order]
    is_long = np.isin(indices, long_idx)
    directions = np.where(is_long, "LONG", "SHORT")

    close_arr = close.to_numpy()
    atr_arr = atr_s.to_numpy()
    entries = close_arr[indices]
    stops = np.where(is_long, entries - atr_mult * atr_arr[indices], entries + atr_mult * atr_arr[indices])
    risk = np.abs(entries - stops)
    targets = np.where(is_long, entries + rr * risk, entries - rr * risk)

    return {
        "indices": indices,
        "directions": directions,
        "entries": entries,
        "stops": stops,
        "targets": targets,
    }


def generate_hypothesis_c_signals(
    df: pd.DataFrame,
    manifest: HypothesisManifest,
    extra_data: pd.DataFrame | None = None,
) -> dict[str, np.ndarray] | None:
    """
    Requires extra_data DataFrame with columns [fundingTime, fundingRate].
    Strictly causal merge_asof on close_ms >= fundingTime (no future funding leak).
    """
    if extra_data is None or extra_data.empty or "fundingTime" not in extra_data.columns or "fundingRate" not in extra_data.columns:
        return None

    p = manifest.parameters
    thresh = float(p.get("funding_threshold", 0.0004))
    ema_win = int(p.get("ema_window", 20))
    vol_z_min = float(p.get("vol_z_min", 0.5))
    atr_mult = float(p.get("atr_stop_mult", 1.5))
    rr = float(p.get("rr_target", 2.0))

    if len(df) < ema_win + 20:
        return None

    bars_sorted = df.sort_values("close_ms").reset_index(drop=True)
    funding_sorted = extra_data[["fundingTime", "fundingRate"]].copy()
    funding_sorted["fundingTime"] = funding_sorted["fundingTime"].astype(np.int64)
    funding_sorted["fundingRate"] = funding_sorted["fundingRate"].astype(float)
    funding_sorted = funding_sorted.sort_values("fundingTime")

    merged = pd.merge_asof(
        bars_sorted,
        funding_sorted,
        left_on="close_ms",
        right_on="fundingTime",
        direction="backward",
        tolerance=12 * 3_600_000,
    )

    close = merged["close"].astype(float)
    open_ = merged["open"].astype(float)
    ema20 = ema(close, span=ema_win)
    atr_s = atr(merged, period=14)
    vol_z = volume_zscore(merged["volume"], window=20)
    fr = merged["fundingRate"]

    # Negative crowded funding + bullish reclaim -> LONG; positive crowded funding + bearish break -> SHORT
    long_mask = (
        fr.notna()
        & (fr <= -thresh)
        & (close > ema20)
        & (close > open_)
        & (vol_z >= vol_z_min)
        & atr_s.notna()
    )
    short_mask = (
        fr.notna()
        & (fr >= thresh)
        & (close < ema20)
        & (close < open_)
        & (vol_z >= vol_z_min)
        & atr_s.notna()
    )

    if manifest.direction == "LONG":
        short_mask = pd.Series(False, index=merged.index)
    elif manifest.direction == "SHORT":
        long_mask = pd.Series(False, index=merged.index)

    long_idx = np.flatnonzero(long_mask.to_numpy())
    short_idx = np.flatnonzero(short_mask.to_numpy())
    indices = np.concatenate([long_idx, short_idx])
    if len(indices) == 0:
        return None

    order = np.argsort(indices)
    indices = indices[order]
    is_long = np.isin(indices, long_idx)
    directions = np.where(is_long, "LONG", "SHORT")

    close_arr = close.to_numpy()
    atr_arr = atr_s.to_numpy()
    entries = close_arr[indices]
    stops = np.where(is_long, entries - atr_mult * atr_arr[indices], entries + atr_mult * atr_arr[indices])
    risk = np.abs(entries - stops)
    targets = np.where(is_long, entries + rr * risk, entries - rr * risk)

    return {
        "indices": indices,
        "directions": directions,
        "entries": entries,
        "stops": stops,
        "targets": targets,
    }
