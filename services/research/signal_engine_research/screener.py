"""Clean-room NumPy/Pandas vectorized hypothesis pre-screener (non-authoritative)."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .vectorized_screening.features import ema as _causal_ema


def screen_ema_pullback_vectorized(
    df: pd.DataFrame,
    ema_fast: int = 20,
    ema_slow: int = 50,
    atr_period: int = 14,
    stop_atr_mult: float = 1.5,
    rr_target: float = 2.0,
    round_trip_cost_bps: float = 20.0,
    direction: str = "SHORT",
    horizon_bars: int = 48,
) -> dict[str, Any]:
    """
    Fast causal vectorized pre-screener for preliminary hypothesis filtering.
    Note: Non-authoritative (`authoritative=False`). Surviving candidates must be
    validated with `outcome-v3` and `qualification-engine`.
    """
    if df.empty or len(df) < max(ema_slow, atr_period) + horizon_bars + 2:
        return {"authoritative": False, "trades": 0, "profitFactor": 0.0, "avgNetR": 0.0}

    ordered = df.sort_values("open_ms").reset_index(drop=True)
    close = ordered["close"].to_numpy(dtype=np.float64)
    high = ordered["high"].to_numpy(dtype=np.float64)
    low = ordered["low"].to_numpy(dtype=np.float64)
    open_px = ordered["open"].to_numpy(dtype=np.float64)

    fast = _causal_ema(pd.Series(close), span=ema_fast).to_numpy()
    slow = _causal_ema(pd.Series(close), span=ema_slow).to_numpy()

    prev_close = np.roll(close, 1)
    prev_close[0] = close[0]
    tr = np.maximum(high - low, np.maximum(np.abs(high - prev_close), np.abs(low - prev_close)))
    atr_arr = pd.Series(tr).rolling(atr_period).mean().to_numpy()

    prev_low = np.roll(low, 1)
    prev_high = np.roll(high, 1)
    prev_fast = np.roll(fast, 1)

    if direction.upper() == "SHORT":
        cond = (fast < slow) & (prev_high >= prev_fast * 0.998) & (close < fast) & (close < open_px)
    else:
        cond = (fast > slow) & (prev_low <= prev_fast * 1.002) & (close > fast) & (close > open_px)

    idx = np.where(cond)[0]
    idx = idx[(idx >= ema_slow + 2) & (idx < len(close) - horizon_bars - 1)]

    net_rs: list[float] = []
    cost_frac = round_trip_cost_bps / 10_000.0
    for i in idx:
        a = atr_arr[i]
        if not np.isfinite(a) or a <= 0:
            continue
        entry = close[i]
        risk = a * stop_atr_mult
        risk_frac = risk / entry
        cost_r = cost_frac / risk_frac if risk_frac > 0 else 0.0
        sl = entry + risk if direction.upper() == "SHORT" else entry - risk
        tp = entry - risk * rr_target if direction.upper() == "SHORT" else entry + risk * rr_target

        fut_h = high[i + 1 : i + 1 + horizon_bars]
        fut_l = low[i + 1 : i + 1 + horizon_bars]
        fut_c = close[i + horizon_bars]

        if direction.upper() == "SHORT":
            sl_hits = np.where(fut_h >= sl)[0]
            tp_hits = np.where(fut_l <= tp)[0]
        else:
            sl_hits = np.where(fut_l <= sl)[0]
            tp_hits = np.where(fut_h >= tp)[0]

        first_sl = int(sl_hits[0]) if len(sl_hits) else horizon_bars + 1
        first_tp = int(tp_hits[0]) if len(tp_hits) else horizon_bars + 1

        if first_sl <= first_tp and first_sl < horizon_bars:
            gross_r = -1.0
        elif first_tp < first_sl and first_tp < horizon_bars:
            gross_r = rr_target
        else:
            gross_r = ((entry - fut_c) / risk) if direction.upper() == "SHORT" else ((fut_c - entry) / risk)
        net_rs.append(float(gross_r - cost_r))

    if not net_rs:
        return {"authoritative": False, "trades": 0, "profitFactor": 0.0, "avgNetR": 0.0}

    arr = np.array(net_rs, dtype=np.float64)
    wins = arr[arr > 0].sum()
    losses = np.abs(arr[arr <= 0]).sum()
    pf = float(wins / losses) if losses > 0 else (999.0 if wins > 0 else 0.0)
    return {
        "authoritative": False,
        "mustValidateWith": "outcome-v3",
        "trades": int(len(arr)),
        "winRatePct": round(float((arr > 0).mean() * 100), 2),
        "profitFactor": round(pf, 4),
        "avgNetR": round(float(arr.mean()), 4),
    }
