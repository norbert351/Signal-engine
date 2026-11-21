from __future__ import annotations

import numpy as np
import pandas as pd


def ema(series: pd.Series, span: int) -> pd.Series:
    """Causal exponential moving average."""
    return series.ewm(span=span, adjust=False, min_periods=span).mean()


def atr(df: pd.DataFrame, period: int = 14) -> pd.Series:
    """Causal Average True Range (Wilder smoothing)."""
    high = df["high"].astype(float)
    low = df["low"].astype(float)
    prev_close = df["close"].astype(float).shift(1)
    tr = pd.concat(
        [
            high - low,
            (high - prev_close).abs(),
            (low - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    return tr.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()


def adx(df: pd.DataFrame, period: int = 14) -> pd.Series:
    """Causal Average Directional Index."""
    high = df["high"].astype(float)
    low = df["low"].astype(float)
    up_move = high.diff()
    down_move = -low.diff()
    plus_dm = np.where((up_move > down_move) & (up_move > 0), up_move, 0.0)
    minus_dm = np.where((down_move > up_move) & (down_move > 0), down_move, 0.0)
    atr_s = atr(df, period=period).replace(0.0, np.nan)
    plus_di = 100.0 * pd.Series(plus_dm, index=df.index).ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean() / atr_s
    minus_di = 100.0 * pd.Series(minus_dm, index=df.index).ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean() / atr_s
    di_sum = (plus_di + minus_di).replace(0.0, np.nan)
    dx = 100.0 * (plus_di - minus_di).abs() / di_sum
    return dx.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()


def rsi(series: pd.Series, period: int = 14) -> pd.Series:
    """Causal Relative Strength Index."""
    delta = series.astype(float).diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    avg_gain = gain.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
    avg_loss = loss.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean().replace(0.0, np.nan)
    rs = avg_gain / avg_loss
    return 100.0 - (100.0 / (1.0 + rs))


def rolling_swing_high(high: pd.Series, lookback: int = 20) -> pd.Series:
    """Strictly causal prior rolling high (excludes current bar t)."""
    return high.astype(float).shift(1).rolling(window=lookback, min_periods=lookback).max()


def rolling_swing_low(low: pd.Series, lookback: int = 20) -> pd.Series:
    """Strictly causal prior rolling low (excludes current bar t)."""
    return low.astype(float).shift(1).rolling(window=lookback, min_periods=lookback).min()


def bb_bandwidth(close: pd.Series, window: int = 20, num_std: float = 2.0) -> pd.Series:
    """Causal Bollinger BandWidth = (upper - lower) / middle."""
    c = close.astype(float)
    mid = c.rolling(window=window, min_periods=window).mean()
    std = c.rolling(window=window, min_periods=window).std(ddof=0)
    return (2.0 * num_std * std) / mid.replace(0.0, np.nan)


def causal_percentile_rank(series: pd.Series, window: int = 100) -> pd.Series:
    """Causal rolling percentile rank in [0, 1] over trailing window."""
    return series.rolling(window=window, min_periods=window).rank(pct=True)


def volume_zscore(volume: pd.Series, window: int = 20) -> pd.Series:
    """Causal volume z-score using trailing mean/std including closed bar t."""
    v = volume.astype(float)
    mean = v.rolling(window=window, min_periods=window).mean()
    std = v.rolling(window=window, min_periods=window).std(ddof=0).replace(0.0, np.nan)
    return (v - mean) / std
