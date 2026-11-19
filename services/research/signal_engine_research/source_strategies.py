from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any

from .backtest import Bar


def _num(value: Any) -> float:
    return float(value)


def _close_time(bar: Bar) -> int:
    return int(bar.close_timestamp if bar.close_timestamp is not None else bar.timestamp)


def _ema(values: list[float], period: int) -> list[float]:
    if len(values) < period or period < 1:
        return []
    alpha = 2.0 / (period + 1.0)
    cur = sum(values[:period]) / period
    out = [cur]
    for v in values[period:]:
        cur = v * alpha + cur * (1.0 - alpha)
        out.append(cur)
    return out


def _atr(bars: list[Bar], period: int = 14) -> float:
    if len(bars) < period + 1:
        return 0.0
    trs: list[float] = []
    for i in range(1, len(bars)):
        h = _num(bars[i].high)
        l = _num(bars[i].low)
        pc = _num(bars[i - 1].close)
        trs.append(max(h - l, abs(h - pc), abs(l - pc)))
    cur = sum(trs[:period]) / period
    for tr in trs[period:]:
        cur = (cur * (period - 1) + tr) / period
    return cur


def _confirmed_swings(bars: list[Bar], left: int = 2, right: int = 2) -> tuple[list[tuple[int, float]], list[tuple[int, float]]]:
    """Return strictly confirmed swing highs and swing lows (no lookahead)."""
    highs: list[tuple[int, float]] = []
    lows: list[tuple[int, float]] = []
    end = len(bars) - right
    for i in range(left, end):
        hi = _num(bars[i].high)
        lo = _num(bars[i].low)
        if all(hi > _num(bars[j].high) for j in range(i - left, i + right + 1) if j != i):
            highs.append((i, hi))
        if all(lo < _num(bars[j].low) for j in range(i - left, i + right + 1) if j != i):
            lows.append((i, lo))
    return highs, lows


def eval_ctb_sr_pin_engulf(prepared: dict[str, Any], cfg: dict[str, Any], timeframe: str) -> Any:
    """
    CTB-SR-PIN-ENGULF (Candlestick Trading Bible pp. 10-120):
    1. HTF/EMA20 vs EMA50 trend alignment.
    2. Price touches confirmed S/R swing cluster within srTouchAtr * ATR(14).
    3. Completed candle forms Pin Bar (Hammer/Shooting Star) or Bullish/Bearish Engulfing.
    SL: beyond signal candle wick extreme +/- slAtrBuffer * ATR(14).
    """
    from .strategies import _build

    entry_bars: list[Bar] = prepared["entry"]
    if len(entry_bars) < 60:
        return None
    last = entry_bars[-1]
    prior = entry_bars[-2]
    atr_val = prepared["atr"]
    if atr_val <= 0:
        return None

    closes = [_num(b.close) for b in entry_bars]
    ema20 = _ema(closes, int(cfg.get("emaFast", 20)))
    ema50 = _ema(closes, int(cfg.get("emaSlow", 50)))
    if not ema20 or not ema50:
        return None

    if ema20[-1] > ema50[-1]:
        direction = "LONG"
    elif ema20[-1] < ema50[-1]:
        direction = "SHORT"
    else:
        return None

    sr_touch_atr = float(cfg.get("srTouchAtr", 0.5))
    sl_atr_buf = float(cfg.get("slAtrBuffer", 0.2))
    wick_ratio = float(cfg.get("pinWickRatio", 2.0))
    lookback = int(cfg.get("srLookback", 60))

    hist = entry_bars[-lookback:-1] if len(entry_bars) > lookback else entry_bars[:-1]
    swing_highs, swing_lows = _confirmed_swings(hist, 2, 2)

    o, h, l, c = _num(last.open), _num(last.high), _num(last.low), _num(last.close)
    po, pc = _num(prior.open), _num(prior.close)
    rng = h - l
    if rng <= 0:
        return None
    body = abs(c - o)
    upper_wick = h - max(o, c)
    lower_wick = min(o, c) - l

    if direction == "LONG":
        near_sr = any(abs(l - lvl) <= sr_touch_atr * atr_val or abs(c - lvl) <= sr_touch_atr * atr_val for _, lvl in swing_lows[-6:])
        if not near_sr:
            return None
        pin = (
            body > 0
            and lower_wick >= wick_ratio * body
            and upper_wick <= 0.5 * body
            and min(o, c) >= l + rng * (2.0 / 3.0)
        )
        engulf = c > o and pc < po and c >= po and o <= pc
        if not (pin or engulf):
            return None
        stop = l - sl_atr_buf * atr_val
        pattern = "pin_bar" if pin else "bullish_engulfing"
    else:
        near_sr = any(abs(h - lvl) <= sr_touch_atr * atr_val or abs(c - lvl) <= sr_touch_atr * atr_val for _, lvl in swing_highs[-6:])
        if not near_sr:
            return None
        pin = (
            body > 0
            and upper_wick >= wick_ratio * body
            and lower_wick <= 0.5 * body
            and max(o, c) <= h - rng * (2.0 / 3.0)
        )
        engulf = c < o and pc > po and c <= po and o >= pc
        if not (pin or engulf):
            return None
        stop = h + sl_atr_buf * atr_val
        pattern = "shooting_star" if pin else "bearish_engulfing"

    return _build(
        "ctb-sr-pin-engulf",
        "CTB S/R + Trend + Pin/Engulfing",
        direction,
        prepared,
        stop,
        cfg,
        timeframe,
        ["EMA20/50 trend aligned", f"Confirmed S/R touch within {sr_touch_atr} ATR", f"Pattern trigger: {pattern}"],
        [f"Invalidated beyond {stop:.6f}"],
        {"pattern": pattern, "atr": atr_val, "sourceRef": "the-candlestick-trading-bible pp. 10-120"},
        0.8,
        0.8,
    )


def eval_wade_sweep_bms(prepared: dict[str, Any], cfg: dict[str, Any], timeframe: str) -> Any:
    """
    WADE-SWEEP-BMS (Wade FX Setups pp. 46-118):
    1. Confirmed prior swing high/low (left=2, right=2).
    2. Liquidity Sweep (SH): bar wicks beyond prior swing low/high and closes back inside.
    3. Break in Market Structure (BMS): subsequent completed candle within bmsWindow bars closes beyond opposing internal swing.
    SL: beyond sweep wick extreme +/- slAtrBuffer * ATR(14).
    """
    from .strategies import _build

    entry_bars: list[Bar] = prepared["entry"]
    if len(entry_bars) < 40:
        return None
    atr_val = prepared["atr"]
    if atr_val <= 0:
        return None

    bms_window = int(cfg.get("bmsWindow", 8))
    sl_atr_buf = float(cfg.get("slAtrBuffer", 0.2))
    swing_lr = int(cfg.get("swingLeftRight", 2))

    last = entry_bars[-1]
    last_close = _num(last.close)
    hist = entry_bars[-60:] if len(entry_bars) >= 60 else entry_bars
    swing_highs, swing_lows = _confirmed_swings(hist[:-1], swing_lr, swing_lr)
    if len(swing_highs) < 2 or len(swing_lows) < 2:
        return None

    # Check recent bars within bms_window for a liquidity sweep followed by BMS on last bar
    n = len(hist)
    start_scan = max(swing_lr + 2, n - 1 - bms_window)

    # Long: sweep of prior confirmed swing low, then last bar closes above most recent confirmed swing high
    ref_low_idx, ref_low = swing_lows[-2]
    ref_high_idx, ref_high = swing_highs[-1]
    for idx in range(start_scan, n - 1):
        b = hist[idx]
        if idx > ref_low_idx and _num(b.low) < ref_low and _num(b.close) > ref_low:
            if last_close > ref_high and ref_high_idx >= ref_low_idx:
                sweep_low = min(_num(hist[k].low) for k in range(idx, n))
                stop = sweep_low - sl_atr_buf * atr_val
                return _build(
                    "wade-sweep-bms",
                    "Wade Liquidity Sweep + BMS",
                    "LONG",
                    prepared,
                    stop,
                    cfg,
                    timeframe,
                    ["Confirmed swing low liquidity sweep", "Bullish Break in Market Structure (BMS) close"],
                    [f"Invalidated below sweep low {stop:.6f}"],
                    {"sweptLevel": ref_low, "bmsLevel": ref_high, "sourceRef": "wade-fx-setups pp. 46-118"},
                    0.85,
                    0.85,
                )

    # Short: sweep of prior confirmed swing high, then last bar closes below most recent confirmed swing low
    ref_high_idx2, ref_high2 = swing_highs[-2]
    ref_low_idx2, ref_low2 = swing_lows[-1]
    for idx in range(start_scan, n - 1):
        b = hist[idx]
        if idx > ref_high_idx2 and _num(b.high) > ref_high2 and _num(b.close) < ref_high2:
            if last_close < ref_low2 and ref_low_idx2 >= ref_high_idx2:
                sweep_high = max(_num(hist[k].high) for k in range(idx, n))
                stop = sweep_high + sl_atr_buf * atr_val
                return _build(
                    "wade-sweep-bms",
                    "Wade Liquidity Sweep + BMS",
                    "SHORT",
                    prepared,
                    stop,
                    cfg,
                    timeframe,
                    ["Confirmed swing high liquidity sweep", "Bearish Break in Market Structure (BMS) close"],
                    [f"Invalidated above sweep high {stop:.6f}"],
                    {"sweptLevel": ref_high2, "bmsLevel": ref_low2, "sourceRef": "wade-fx-setups pp. 46-118"},
                    0.85,
                    0.85,
                )

    return None


def eval_emp_day_1(prepared: dict[str, Any], cfg: dict[str, Any], timeframe: str) -> Any:
    """
    EMP-DAY-1 (EmperorBTC Crypto Day Trading Strategy 1, TA 2.pdf pp. 142-149):
    Prior UTC day Fibonacci Pivots + Session-Anchored VWAP + Stoch RSI K/D cross (no OB/OS gating).
    """
    from .strategies import _build

    entry_bars: list[Bar] = prepared["entry"]
    if len(entry_bars) < 50:
        return None
    atr_val = prepared["atr"]
    if atr_val <= 0:
        return None

    # Compute prior completed UTC day Fibonacci pivots
    last = entry_bars[-1]
    last_day = datetime.fromtimestamp(_close_time(last) / 1000, tz=timezone.utc).date()
    prior_day_bars = [
        b for b in entry_bars if datetime.fromtimestamp(_close_time(b) / 1000, tz=timezone.utc).date() < last_day
    ]
    if not prior_day_bars:
        return None
    prev_day = datetime.fromtimestamp(_close_time(prior_day_bars[-1]) / 1000, tz=timezone.utc).date()
    day_bars = [
        b for b in prior_day_bars if datetime.fromtimestamp(_close_time(b) / 1000, tz=timezone.utc).date() == prev_day
    ]
    if not day_bars:
        return None
    hp = max(_num(b.high) for b in day_bars)
    lp = min(_num(b.low) for b in day_bars)
    cp = _num(day_bars[-1].close)
    p = (hp + lp + cp) / 3.0
    r = hp - lp
    pivots = [p, p + 0.382 * r, p + 0.618 * r, p + r, p - 0.382 * r, p - 0.618 * r, p - r]

    # Session-anchored VWAP for current UTC day
    today_bars = [
        b for b in entry_bars if datetime.fromtimestamp(_close_time(b) / 1000, tz=timezone.utc).date() == last_day
    ]
    if not today_bars:
        return None
    pv_sum = sum(((_num(b.high) + _num(b.low) + _num(b.close)) / 3.0) * max(_num(b.volume), 1.0) for b in today_bars)
    v_sum = sum(max(_num(b.volume), 1.0) for b in today_bars)
    vwap = pv_sum / v_sum if v_sum > 0 else _num(last.close)

    # Stoch RSI (14, 14, 3, 3) on closes
    closes = [_num(b.close) for b in entry_bars[-40:]]
    deltas = [closes[i] - closes[i - 1] for i in range(1, len(closes))]
    rsis: list[float] = []
    for i in range(14, len(deltas) + 1):
        win = deltas[i - 14 : i]
        gains = sum(d for d in win if d > 0) / 14.0
        losses = abs(sum(d for d in win if d < 0)) / 14.0
        rs = gains / losses if losses > 0 else 100.0
        rsis.append(100.0 - 100.0 / (1.0 + rs))
    if len(rsis) < 18:
        return None
    stochs: list[float] = []
    for i in range(14, len(rsis) + 1):
        w = rsis[i - 14 : i]
        lo_r, hi_r = min(w), max(w)
        stochs.append((rsis[i - 1] - lo_r) / (hi_r - lo_r) * 100.0 if hi_r > lo_r else 50.0)
    if len(stochs) < 4:
        return None
    k_now = sum(stochs[-3:]) / 3.0
    k_prev = sum(stochs[-4:-1]) / 3.0
    d_now = (k_now + k_prev) / 2.0
    d_prev = k_prev

    c = _num(last.close)
    near_pivot = any(abs(c - lvl) <= 0.35 * atr_val or (_num(last.low) <= lvl <= _num(last.high)) for lvl in pivots)
    if not near_pivot:
        return None

    if k_prev <= d_prev and k_now > d_now and c > vwap:
        stop = min(_num(b.low) for b in entry_bars[-5:]) - 0.25 * atr_val
        return _build(
            "emp-day-1",
            "EmperorBTC Day Trading 1",
            "LONG",
            prepared,
            stop,
            cfg,
            timeframe,
            ["Prior UTC day Fib pivot confluence", "Close above session VWAP", "Stoch RSI bullish K/D cross"],
            [f"Invalidated below {stop:.6f}"],
            {"vwap": vwap, "sourceRef": "TA 2.pdf pp. 142-149"},
            0.75,
            0.75,
        )
    if k_prev >= d_prev and k_now < d_now and c < vwap:
        stop = max(_num(b.high) for b in entry_bars[-5:]) + 0.25 * atr_val
        return _build(
            "emp-day-1",
            "EmperorBTC Day Trading 1",
            "SHORT",
            prepared,
            stop,
            cfg,
            timeframe,
            ["Prior UTC day Fib pivot confluence", "Close below session VWAP", "Stoch RSI bearish K/D cross"],
            [f"Invalidated above {stop:.6f}"],
            {"vwap": vwap, "sourceRef": "TA 2.pdf pp. 142-149"},
            0.75,
            0.75,
        )
    return None
