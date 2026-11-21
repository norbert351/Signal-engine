"""Pre-registered orthogonal market-behaviour hypotheses (MB-LIQUIDITY, MB-VOLATILITY, MB-DERIVATIVES, MB-CROSSMARKET)."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .features import (
    atr,
    ema,
    rolling_swing_high,
    rolling_swing_low,
    rsi,
    volume_zscore,
)
from .manifests import HypothesisManifest


ADVANCED_HYPOTHESIS_REGISTRY: dict[str, HypothesisManifest] = {
    "MB-LIQUIDITY-01": HypothesisManifest(
        hypothesis_id="MB-LIQUIDITY-01",
        name="Failed Range Breakout / Acceptance-Rejection Reversal",
        mechanism="Prior 1-2 bar close outside 24-bar range traps breakout participants; closing back inside on elevated volume forces liquidation back into the range.",
        timeframe="1h",
        direction="BOTH",
        entry_rule="Bar t-1 or t-2 closed beyond 24-bar swing high/low; bar t closes back inside range with vol_z >= 0.5.",
        stop_rule="Failed breakout extreme +/- 0.5 * ATR(14).",
        target_rule="2.0R fixed reward-to-risk.",
        max_hold_bars=36,
        cost_bps=20.0,
        parameters={"range_lookback": 24, "vol_z_min": 0.5, "atr_stop_buffer": 0.5, "rr_target": 2.0},
    ),
    "MB-LIQUIDITY-02": HypothesisManifest(
        hypothesis_id="MB-LIQUIDITY-02",
        name="Price-Volume Absorption & Structural Displacement",
        mechanism="Repeated high-volume, small-body tests near a 48-bar structural extreme indicate resting liquidity; a clean displacement bar away from the level signals repricing.",
        timeframe="1h",
        direction="BOTH",
        entry_rule=">=2 of prior 4 bars within 0.35*ATR of 48-bar extreme with body < 0.5*ATR and vol_z >= 0.5; bar t prints displacement >= 1.2*ATR away with vol_z >= 0.75.",
        stop_rule="1.5 * ATR(14) from entry.",
        target_rule="2.0R fixed reward-to-risk.",
        max_hold_bars=36,
        cost_bps=20.0,
        parameters={"sr_lookback": 48, "vol_z_min": 0.75, "disp_atr": 1.2, "atr_stop_mult": 1.5, "rr_target": 2.0},
    ),
    "MB-VOLATILITY-01": HypothesisManifest(
        hypothesis_id="MB-VOLATILITY-01",
        name="Volatility Shock Exhaustion & Normalization Reversion",
        mechanism="Extreme 3-bar dislocation (>=3.0*ATR) + climax bar (TR>=2.2*ATR, vol_z>=2.0) followed by a smaller counter-direction stabilization bar fades panic flow toward EMA(20).",
        timeframe="1h",
        direction="BOTH",
        entry_rule="Bar t-1 shock (TR>=2.2*ATR, vol_z>=2.0, 3-bar move>=3.0*ATR); bar t closes counter-shock with smaller range.",
        stop_rule="Shock extreme +/- 0.5 * ATR(14).",
        target_rule="1.8R fixed reward-to-risk.",
        max_hold_bars=24,
        cost_bps=20.0,
        parameters={"tr_mult": 2.2, "ext_atr": 3.0, "vol_z_min": 2.0, "atr_stop_buffer": 0.5, "rr_target": 1.8},
    ),
    "MB-VOLATILITY-02": HypothesisManifest(
        hypothesis_id="MB-VOLATILITY-02",
        name="Breakout Acceptance & Low-Volume Retest Continuation",
        mechanism="Waiting for a 48-bar channel breakout aligned with EMA(50), followed by a quiet pullback (vol_z < 0) toward EMA(20) and trend resumption, avoids buying breakout spikes.",
        timeframe="1h",
        direction="BOTH",
        entry_rule="Breakout 2..6 bars ago; bar t-1 pullback vol_z < 0 near EMA(20); bar t resumes beyond EMA(20) in trend direction.",
        stop_rule="1.5 * ATR(14) from entry.",
        target_rule="2.0R fixed reward-to-risk.",
        max_hold_bars=48,
        cost_bps=20.0,
        parameters={"channel_lookback": 48, "atr_stop_mult": 1.5, "rr_target": 2.0},
    ),
    "MB-DERIVATIVES-01": HypothesisManifest(
        hypothesis_id="MB-DERIVATIVES-01",
        name="Relative Negative Funding Extreme & Reclaim",
        mechanism="Because Binance positive funding is clamped near +1 bps, relative negative funding extremes (causal 90-interval z <= -2.0, mean_3 < -1 bps) + EMA(20) reclaim capture short-covering.",
        timeframe="1h",
        direction="LONG",
        entry_rule="Causal funding z_90 <= -2.0, 3-interval mean < -0.0001, close > EMA(20), bullish bar, RSI(14) > 45.",
        stop_rule="1.5 * ATR(14) from entry.",
        target_rule="2.0R fixed reward-to-risk.",
        max_hold_bars=48,
        cost_bps=20.0,
        parameters={"z_window": 90, "z_thresh": -2.0, "mean_thresh": -0.0001, "atr_stop_mult": 1.5, "rr_target": 2.0},
    ),
    "MB-CROSSMARKET-01": HypothesisManifest(
        hypothesis_id="MB-CROSSMARKET-01",
        name="Idiosyncratic Altcoin Strength in Calm BTC Regime",
        mechanism="Filtering out BTC beta (median r=0.733), strong idiosyncratic 24-bar altcoin outperformance (excess return z >= 2.0) with volume while BTC is calm reflects genuine asset-specific demand.",
        timeframe="1h",
        direction="LONG",
        entry_rule="Non-BTC 24-bar excess return vs BTC z_100 >= 2.0, vol_z >= 1.0, close > EMA(50), calm BTC (|btc_ret_24| < 2*btc_atr_pct).",
        stop_rule="1.5 * ATR(14) from entry.",
        target_rule="2.0R fixed reward-to-risk.",
        max_hold_bars=36,
        cost_bps=20.0,
        parameters={"ret_win": 24, "z_win": 100, "z_min": 2.0, "vol_z_min": 1.0, "atr_stop_mult": 1.5, "rr_target": 2.0},
    ),
}


def _pack_signals(
    long_mask: pd.Series,
    short_mask: pd.Series,
    direction: str,
    entries: np.ndarray,
    stops_long: np.ndarray,
    stops_short: np.ndarray,
    rr: float,
) -> dict[str, np.ndarray] | None:
    if direction == "LONG":
        short_mask = pd.Series(False, index=long_mask.index)
    elif direction == "SHORT":
        long_mask = pd.Series(False, index=long_mask.index)

    both = long_mask & short_mask
    long_mask = long_mask & ~both
    short_mask = short_mask & ~both

    long_idx = np.flatnonzero(long_mask.to_numpy(dtype=bool))
    short_idx = np.flatnonzero(short_mask.to_numpy(dtype=bool))
    indices = np.concatenate([long_idx, short_idx])
    if len(indices) == 0:
        return None

    order = np.argsort(indices)
    indices = indices[order]
    is_long = np.isin(indices, long_idx)
    directions = np.where(is_long, "LONG", "SHORT")

    ent = entries[indices]
    stp = np.where(is_long, stops_long[indices], stops_short[indices])
    risk = np.abs(ent - stp)
    tgt = np.where(is_long, ent + rr * risk, ent - rr * risk)
    return {
        "indices": indices,
        "directions": directions,
        "entries": ent,
        "stops": stp,
        "targets": tgt,
    }


def generate_mb_liquidity_01(
    df: pd.DataFrame, manifest: HypothesisManifest, extra_data: Any = None
) -> dict[str, np.ndarray] | None:
    p = manifest.parameters
    lb = int(p.get("range_lookback", 24))
    vol_z_min = float(p.get("vol_z_min", 0.5))
    buf = float(p.get("atr_stop_buffer", 0.5))
    rr = float(p.get("rr_target", 2.0))
    if len(df) < lb + 25:
        return None

    high = df["high"].astype(float)
    low = df["low"].astype(float)
    close = df["close"].astype(float)
    rng_high = rolling_swing_high(high, lookback=lb)
    rng_low = rolling_swing_low(low, lookback=lb)
    atr_s = atr(df, 14)
    vol_z = volume_zscore(df["volume"], 20)

    # Prior bar t-1 or t-2 closed outside the range that was known at t-1/t-2
    broke_up_1 = (close.shift(1) > rng_high.shift(1))
    broke_up_2 = (close.shift(2) > rng_high.shift(2))
    broke_dn_1 = (close.shift(1) < rng_low.shift(1))
    broke_dn_2 = (close.shift(2) < rng_low.shift(2))

    # Reference range level from before the breakout (t-2 for 1-bar fail, t-3 for 2-bar fail)
    ref_high = pd.Series(np.where(broke_up_1, rng_high.shift(1), rng_high.shift(2)), index=df.index)
    ref_low = pd.Series(np.where(broke_dn_1, rng_low.shift(1), rng_low.shift(2)), index=df.index)

    short_mask = (broke_up_1 | broke_up_2) & (close < ref_high) & (vol_z >= vol_z_min) & atr_s.notna()
    long_mask = (broke_dn_1 | broke_dn_2) & (close > ref_low) & (vol_z >= vol_z_min) & atr_s.notna()

    recent_high = high.rolling(3, min_periods=1).max().to_numpy()
    recent_low = low.rolling(3, min_periods=1).min().to_numpy()
    atr_arr = atr_s.to_numpy()
    return _pack_signals(
        long_mask,
        short_mask,
        manifest.direction,
        close.to_numpy(),
        recent_low - buf * atr_arr,
        recent_high + buf * atr_arr,
        rr,
    )


def generate_mb_liquidity_02(
    df: pd.DataFrame, manifest: HypothesisManifest, extra_data: Any = None
) -> dict[str, np.ndarray] | None:
    p = manifest.parameters
    lb = int(p.get("sr_lookback", 48))
    vol_z_min = float(p.get("vol_z_min", 0.75))
    disp_atr = float(p.get("disp_atr", 1.2))
    atr_mult = float(p.get("atr_stop_mult", 1.5))
    rr = float(p.get("rr_target", 2.0))
    if len(df) < lb + 25:
        return None

    high = df["high"].astype(float)
    low = df["low"].astype(float)
    open_ = df["open"].astype(float)
    close = df["close"].astype(float)
    atr_s = atr(df, 14)
    vol_z = volume_zscore(df["volume"], 20)
    rng = (high - low).replace(0.0, np.nan)
    body = (close - open_).abs()

    prior_high = rolling_swing_high(high, lookback=lb)
    prior_low = rolling_swing_low(low, lookback=lb)

    small_body_high_vol = (body < 0.5 * atr_s) & (vol_z >= 0.5)
    near_low = small_body_high_vol & ((low - prior_low).abs() <= 0.35 * atr_s)
    near_high = small_body_high_vol & ((high - prior_high).abs() <= 0.35 * atr_s)

    absorbed_low = near_low.shift(1).rolling(4, min_periods=4).sum() >= 2
    absorbed_high = near_high.shift(1).rolling(4, min_periods=4).sum() >= 2

    bull_disp = ((close - open_) >= disp_atr * atr_s) & ((close - low) / rng >= 0.75) & (vol_z >= vol_z_min)
    bear_disp = ((open_ - close) >= disp_atr * atr_s) & ((high - close) / rng >= 0.75) & (vol_z >= vol_z_min)

    long_mask = absorbed_low & bull_disp & atr_s.notna()
    short_mask = absorbed_high & bear_disp & atr_s.notna()

    c_arr = close.to_numpy()
    a_arr = atr_s.to_numpy()
    return _pack_signals(
        long_mask,
        short_mask,
        manifest.direction,
        c_arr,
        c_arr - atr_mult * a_arr,
        c_arr + atr_mult * a_arr,
        rr,
    )


def generate_mb_volatility_01(
    df: pd.DataFrame, manifest: HypothesisManifest, extra_data: Any = None
) -> dict[str, np.ndarray] | None:
    p = manifest.parameters
    tr_mult = float(p.get("tr_mult", 2.2))
    ext_atr = float(p.get("ext_atr", 3.0))
    vol_z_min = float(p.get("vol_z_min", 2.0))
    buf = float(p.get("atr_stop_buffer", 0.5))
    rr = float(p.get("rr_target", 1.8))
    if len(df) < 40:
        return None

    high = df["high"].astype(float)
    low = df["low"].astype(float)
    open_ = df["open"].astype(float)
    close = df["close"].astype(float)
    atr_s = atr(df, 14)
    vol_z = volume_zscore(df["volume"], 20)
    bar_rng = high - low

    prev_close = close.shift(1)
    tr = pd.concat([bar_rng, (high - prev_close).abs(), (low - prev_close).abs()], axis=1).max(axis=1)
    move3 = close - close.shift(3)

    shock_up = (
        (tr.shift(1) >= tr_mult * atr_s.shift(1))
        & (vol_z.shift(1) >= vol_z_min)
        & (move3.shift(1) >= ext_atr * atr_s.shift(1))
        & (close.shift(1) > open_.shift(1))
    )
    shock_dn = (
        (tr.shift(1) >= tr_mult * atr_s.shift(1))
        & (vol_z.shift(1) >= vol_z_min)
        & (move3.shift(1) <= -ext_atr * atr_s.shift(1))
        & (close.shift(1) < open_.shift(1))
    )

    short_mask = shock_up & (close < open_) & (bar_rng < bar_rng.shift(1)) & atr_s.notna()
    long_mask = shock_dn & (close > open_) & (bar_rng < bar_rng.shift(1)) & atr_s.notna()

    c_arr = close.to_numpy()
    a_arr = atr_s.to_numpy()
    shock_high = high.rolling(2, min_periods=1).max().to_numpy()
    shock_low = low.rolling(2, min_periods=1).min().to_numpy()
    return _pack_signals(
        long_mask,
        short_mask,
        manifest.direction,
        c_arr,
        shock_low - buf * a_arr,
        shock_high + buf * a_arr,
        rr,
    )


def generate_mb_volatility_02(
    df: pd.DataFrame, manifest: HypothesisManifest, extra_data: Any = None
) -> dict[str, np.ndarray] | None:
    p = manifest.parameters
    lb = int(p.get("channel_lookback", 48))
    atr_mult = float(p.get("atr_stop_mult", 1.5))
    rr = float(p.get("rr_target", 2.0))
    if len(df) < lb + 60:
        return None

    high = df["high"].astype(float)
    low = df["low"].astype(float)
    open_ = df["open"].astype(float)
    close = df["close"].astype(float)
    ema20 = ema(close, 20)
    ema50 = ema(close, 50)
    atr_s = atr(df, 14)
    vol_z = volume_zscore(df["volume"], 20)
    prev_high = rolling_swing_high(high, lookback=lb)
    prev_low = rolling_swing_low(low, lookback=lb)

    bo_up = (close > prev_high) & (close > ema50) & (vol_z >= 0.5)
    bo_dn = (close < prev_low) & (close < ema50) & (vol_z >= 0.5)

    recent_bo_up = bo_up.shift(2).rolling(5, min_periods=1).max() == 1.0
    recent_bo_dn = bo_dn.shift(2).rolling(5, min_periods=1).max() == 1.0

    pb_up = (vol_z.shift(1) < 0.0) & (low.shift(1) <= ema20.shift(1) + 0.3 * atr_s.shift(1)) & (close.shift(1) > ema50.shift(1))
    pb_dn = (vol_z.shift(1) < 0.0) & (high.shift(1) >= ema20.shift(1) - 0.3 * atr_s.shift(1)) & (close.shift(1) < ema50.shift(1))

    long_mask = recent_bo_up & pb_up & (close > ema20) & (close > open_) & atr_s.notna()
    short_mask = recent_bo_dn & pb_dn & (close < ema20) & (close < open_) & atr_s.notna()

    c_arr = close.to_numpy()
    a_arr = atr_s.to_numpy()
    return _pack_signals(
        long_mask,
        short_mask,
        manifest.direction,
        c_arr,
        c_arr - atr_mult * a_arr,
        c_arr + atr_mult * a_arr,
        rr,
    )


def generate_mb_derivatives_01(
    df: pd.DataFrame, manifest: HypothesisManifest, extra_data: Any = None
) -> dict[str, np.ndarray] | None:
    if extra_data is None or not isinstance(extra_data, pd.DataFrame) or extra_data.empty:
        return None
    p = manifest.parameters
    z_win = int(p.get("z_window", 90))
    z_thresh = float(p.get("z_thresh", -2.0))
    mean_thresh = float(p.get("mean_thresh", -0.0001))
    atr_mult = float(p.get("atr_stop_mult", 1.5))
    rr = float(p.get("rr_target", 2.0))
    if len(df) < 40:
        return None

    fr_df = extra_data[["fundingTime", "fundingRate"]].copy()
    fr_df["fundingTime"] = fr_df["fundingTime"].astype(np.int64)
    fr_df["fundingRate"] = fr_df["fundingRate"].astype(float)
    fr_df = fr_df.sort_values("fundingTime").reset_index(drop=True)
    fr_mean = fr_df["fundingRate"].rolling(z_win, min_periods=30).mean()
    fr_std = fr_df["fundingRate"].rolling(z_win, min_periods=30).std(ddof=0).replace(0.0, np.nan)
    fr_df["fr_z"] = (fr_df["fundingRate"] - fr_mean) / fr_std
    fr_df["fr_mean3"] = fr_df["fundingRate"].rolling(3, min_periods=3).mean()

    bars = df.sort_values("close_ms").reset_index(drop=True)
    merged = pd.merge_asof(
        bars,
        fr_df[["fundingTime", "fr_z", "fr_mean3"]],
        left_on="close_ms",
        right_on="fundingTime",
        direction="backward",
        tolerance=12 * 3_600_000,
    )

    close = merged["close"].astype(float)
    open_ = merged["open"].astype(float)
    ema20 = ema(close, 20)
    rsi14 = rsi(close, 14)
    atr_s = atr(merged, 14)

    long_mask = (
        merged["fr_z"].notna()
        & (merged["fr_z"] <= z_thresh)
        & (merged["fr_mean3"] <= mean_thresh)
        & (close > ema20)
        & (close > open_)
        & (rsi14 > 45.0)
        & atr_s.notna()
    )
    short_mask = pd.Series(False, index=merged.index)

    c_arr = close.to_numpy()
    a_arr = atr_s.to_numpy()
    return _pack_signals(
        long_mask,
        short_mask,
        manifest.direction,
        c_arr,
        c_arr - atr_mult * a_arr,
        c_arr + atr_mult * a_arr,
        rr,
    )


def generate_mb_crossmarket_01(
    df: pd.DataFrame, manifest: HypothesisManifest, extra_data: Any = None
) -> dict[str, np.ndarray] | None:
    if extra_data is None or not isinstance(extra_data, pd.DataFrame) or extra_data.empty:
        return None
    if str(df["symbol"].iloc[0]) == "BTCUSDT":
        return None

    p = manifest.parameters
    ret_win = int(p.get("ret_win", 24))
    z_win = int(p.get("z_win", 100))
    z_min = float(p.get("z_min", 2.0))
    vol_z_min = float(p.get("vol_z_min", 1.0))
    atr_mult = float(p.get("atr_stop_mult", 1.5))
    rr = float(p.get("rr_target", 2.0))
    if len(df) < z_win + ret_win + 20:
        return None

    bars = df.sort_values("close_ms").reset_index(drop=True)
    btc = extra_data[["close_ms", "btc_ret_24", "btc_calm"]].sort_values("close_ms")
    merged = pd.merge_asof(
        bars,
        btc,
        on="close_ms",
        direction="backward",
        tolerance=3_600_000,
    )

    close = merged["close"].astype(float)
    alt_ret = close.pct_change(ret_win)
    excess = alt_ret - merged["btc_ret_24"].astype(float)
    ex_mean = excess.rolling(z_win, min_periods=50).mean()
    ex_std = excess.rolling(z_win, min_periods=50).std(ddof=0).replace(0.0, np.nan)
    ex_z = (excess - ex_mean) / ex_std

    ema50 = ema(close, 50)
    atr_s = atr(merged, 14)
    vol_z = volume_zscore(merged["volume"], 20)

    long_mask = (
        merged["btc_calm"].fillna(False).astype(bool)
        & (ex_z >= z_min)
        & (vol_z >= vol_z_min)
        & (close > ema50)
        & atr_s.notna()
    )
    short_mask = pd.Series(False, index=merged.index)

    c_arr = close.to_numpy()
    a_arr = atr_s.to_numpy()
    return _pack_signals(
        long_mask,
        short_mask,
        manifest.direction,
        c_arr,
        c_arr - atr_mult * a_arr,
        c_arr + atr_mult * a_arr,
        rr,
    )
