#!/usr/bin/env python3
"""
Next-Generation Crypto Research Backtest & Qualification Evaluator
Evaluates the 12 frozen pre-registered strategies across:
  - Track A: Intraday (15m, 1h)
  - Track B: Swing (4h, 1d)
Strictly separates Track A and Track B results, enforces frozen configHash verification,
chronological 50/25/25 Train/Val/OOS splits, next-bar-open entry, conservative AMBIGUOUS
bar resolution, 20bps/30bps cost + 1bps/8h funding carry, 4h-cluster N_eff + bootstrap CI,
Bonferroni multiple-testing (N=12), 4-fold walk-forward, +/-10% parameter sensitivity,
and portfolio exposure caps (max 5 open, max 2 same-direction).
"""
from __future__ import annotations

import argparse
import fcntl
import json
import math
import random
import subprocess
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import freeze_nextgen_specs as fs

SPEC_PATH = ROOT / "research" / "crypto_next_generation" / "strategy_specs.json"
TRACK_A_OUT = ROOT / "research" / "crypto_next_generation" / "track_a_intraday_results.json"
TRACK_B_OUT = ROOT / "research" / "crypto_next_generation" / "track_b_swing_results.json"
LOCK_PATH = Path("/tmp/se-nextgen-backtest.lock")

PERIOD_MS = {
    "15m": 900_000,
    "1h": 3_600_000,
    "4h": 14_400_000,
    "1d": 86_400_000,
}


@dataclass(frozen=True)
class Bar:
    open_ms: int
    open: float
    high: float
    low: float
    close: float
    volume: float


@dataclass
class Trade:
    symbol: str
    timeframe: str
    direction: str  # "LONG" | "SHORT"
    entry_ms: int
    exit_ms: int
    entry_price: float
    sl_price: float
    tp_price: float
    stop_pct: float
    gross_r: float
    hold_bars: int
    exit_reason: str  # "TP" | "SL" | "TIME" | "AMBIGUOUS_SL"
    split: str  # "TRAIN" | "VAL" | "OOS"
    btc_regime: str


def net_r_for_cost(trade: Trade, cost_bps: float, funding_bps_per_8h: float = 1.0) -> float:
    period_hours = PERIOD_MS[trade.timeframe] / 3_600_000.0
    hold_hours = max(period_hours, trade.hold_bars * period_hours)
    funding_bps = funding_bps_per_8h * (hold_hours / 8.0)
    total_cost_pct = (cost_bps + funding_bps) / 10_000.0
    cost_r = total_cost_pct / max(trade.stop_pct, 1e-6)
    return trade.gross_r - cost_r


# ---------------- Technical Indicators (O(N)) ----------------

def ema_series(vals: list[float], period: int) -> list[float]:
    if not vals:
        return []
    k = 2.0 / (period + 1)
    out = [vals[0]]
    for v in vals[1:]:
        out.append(v * k + out[-1] * (1.0 - k))
    return out


def sma_series(vals: list[float], period: int) -> list[float]:
    out: list[float] = []
    acc = 0.0
    for i, v in enumerate(vals):
        acc += v
        if i >= period:
            acc -= vals[i - period]
        denom = min(i + 1, period)
        out.append(acc / denom)
    return out


def atr_series(bars: list[Bar], period: int = 14) -> list[float]:
    if not bars:
        return []
    trs = [bars[0].high - bars[0].low]
    for i in range(1, len(bars)):
        b, p = bars[i], bars[i - 1]
        tr = max(b.high - b.low, abs(b.high - p.close), abs(b.low - p.close))
        trs.append(tr)
    out = [trs[0]]
    alpha = 1.0 / period
    for tr in trs[1:]:
        out.append(out[-1] * (1.0 - alpha) + tr * alpha)
    return out


def adx_series(bars: list[Bar], period: int = 14) -> list[float]:
    n = len(bars)
    if n < 2:
        return [0.0] * n
    plus_dm = [0.0] * n
    minus_dm = [0.0] * n
    tr = [bars[0].high - bars[0].low] * n
    for i in range(1, n):
        up = bars[i].high - bars[i - 1].high
        dn = bars[i - 1].low - bars[i].low
        plus_dm[i] = up if (up > dn and up > 0) else 0.0
        minus_dm[i] = dn if (dn > up and dn > 0) else 0.0
        tr[i] = max(
            bars[i].high - bars[i].low,
            abs(bars[i].high - bars[i - 1].close),
            abs(bars[i].low - bars[i - 1].close),
        )
    alpha = 1.0 / period
    sm_tr = tr[0]
    sm_p = 0.0
    sm_m = 0.0
    dx_list = [0.0] * n
    for i in range(1, n):
        sm_tr = sm_tr * (1.0 - alpha) + tr[i] * alpha
        sm_p = sm_p * (1.0 - alpha) + plus_dm[i] * alpha
        sm_m = sm_m * (1.0 - alpha) + minus_dm[i] * alpha
        if sm_tr > 0:
            pdi = 100.0 * sm_p / sm_tr
            mdi = 100.0 * sm_m / sm_tr
            denom = pdi + mdi
            dx_list[i] = 100.0 * abs(pdi - mdi) / denom if denom > 0 else 0.0
    adx = [0.0] * n
    for i in range(1, n):
        adx[i] = adx[i - 1] * (1.0 - alpha) + dx_list[i] * alpha
    return adx


def rsi_series(closes: list[float], period: int = 14) -> list[float]:
    n = len(closes)
    out = [50.0] * n
    if n < 2:
        return out
    alpha = 1.0 / period
    avg_g = 0.0
    avg_l = 0.0
    for i in range(1, n):
        diff = closes[i] - closes[i - 1]
        g = max(0.0, diff)
        l = max(0.0, -diff)
        avg_g = avg_g * (1.0 - alpha) + g * alpha
        avg_l = avg_l * (1.0 - alpha) + l * alpha
        if avg_l == 0.0:
            out[i] = 100.0 if avg_g > 0 else 50.0
        else:
            rs = avg_g / avg_l
            out[i] = 100.0 - (100.0 / (1.0 + rs))
    return out


def stoch_rsi_series(closes: list[float], period: int = 14) -> tuple[list[float], list[float]]:
    rsi = rsi_series(closes, period)
    n = len(rsi)
    raw_k = [50.0] * n
    for i in range(period, n):
        win = rsi[i - period + 1 : i + 1]
        lo, hi = min(win), max(win)
        raw_k[i] = 100.0 * (rsi[i] - lo) / (hi - lo) if hi > lo else 50.0
    k = sma_series(raw_k, 3)
    d = sma_series(k, 3)
    return k, d


def bb_width_series(closes: list[float], period: int = 20) -> list[float]:
    sma = sma_series(closes, period)
    out = [0.0] * len(closes)
    for i in range(period - 1, len(closes)):
        win = closes[i - period + 1 : i + 1]
        mu = sma[i]
        var = sum((x - mu) ** 2 for x in win) / period
        sd = math.sqrt(var)
        out[i] = (4.0 * sd / mu) if mu > 0 else 0.0
    return out


def utc_daily_vwap_and_pivots(bars: list[Bar]) -> tuple[list[float], list[float], list[float], list[float]]:
    n = len(bars)
    vwap = [bars[i].close for i in range(n)]
    pp = [bars[i].close for i in range(n)]
    r1 = [bars[i].high for i in range(n)]
    s1 = [bars[i].low for i in range(n)]
    cur_day = -1
    pv_sum = 0.0
    v_sum = 0.0
    day_h, day_l, day_c = 0.0, 0.0, 0.0
    prev_pp, prev_r1, prev_s1 = bars[0].close, bars[0].high, bars[0].low
    for i, b in enumerate(bars):
        day = b.open_ms // 86_400_000
        if day != cur_day:
            if cur_day != -1:
                prev_pp = (day_h + day_l + day_c) / 3.0
                prev_r1 = 2.0 * prev_pp - day_l
                prev_s1 = 2.0 * prev_pp - day_h
            cur_day = day
            pv_sum = 0.0
            v_sum = 0.0
            day_h, day_l, day_c = b.high, b.low, b.close
        else:
            day_h = max(day_h, b.high)
            day_l = min(day_l, b.low)
            day_c = b.close
        tp = (b.high + b.low + b.close) / 3.0
        pv_sum += tp * max(b.volume, 1e-9)
        v_sum += max(b.volume, 1e-9)
        vwap[i] = pv_sum / v_sum if v_sum > 0 else b.close
        pp[i] = prev_pp
        r1[i] = prev_r1
        s1[i] = prev_s1
    return vwap, pp, r1, s1


# ---------------- HTF Alignment Helper ----------------

def align_htf_state(ltf_bars: list[Bar], htf_bars: list[Bar], htf_period_ms: int) -> list[tuple[int, float, float]]:
    """
    For each LTF bar i, return (htf_bias, htf_adx, htf_close_vs_ema50) from the latest CLOSED HTF bar.
    Zero lookahead: HTF bar j is closed only when ltf_bar.open_ms >= htf_bar.open_ms + htf_period_ms.
    """
    if not htf_bars:
        return [(0, 0.0, 0.0)] * len(ltf_bars)
    closes = [b.close for b in htf_bars]
    ema20 = ema_series(closes, 20)
    ema50 = ema_series(closes, 50)
    adx = adx_series(htf_bars, 14)

    out: list[tuple[int, float, float]] = []
    j = -1
    n_htf = len(htf_bars)
    for b in ltf_bars:
        while j + 1 < n_htf and (htf_bars[j + 1].open_ms + htf_period_ms) <= b.open_ms:
            j += 1
        if j < 50:
            out.append((0, 0.0, 0.0))
        else:
            bias = 1 if (closes[j] > ema50[j] and ema20[j] > ema50[j]) else (-1 if (closes[j] < ema50[j] and ema20[j] < ema50[j]) else 0)
            out.append((bias, adx[j], (closes[j] - ema50[j]) / ema50[j] if ema50[j] > 0 else 0.0))
    return out


def btc_regime_map(btc_bars: list[Bar]) -> dict[int, str]:
    closes = [b.close for b in btc_bars]
    ema20 = ema_series(closes, 20)
    ema50 = ema_series(closes, 50)
    adx = adx_series(btc_bars, 14)
    regimes: dict[int, str] = {}
    for i, b in enumerate(btc_bars):
        if i < 50 or adx[i] < 18:
            regimes[b.open_ms] = "RANGE"
        elif ema20[i] > ema50[i]:
            regimes[b.open_ms] = "TREND_UP"
        else:
            regimes[b.open_ms] = "TREND_DOWN"
    return regimes


# ---------------- Trade Simulation ----------------

def simulate_trade(
    bars: list[Bar],
    signal_idx: int,
    symbol: str,
    timeframe: str,
    direction: str,
    sl_price: float,
    rr_target: float,
    max_hold_bars: int,
    min_stop_pct: float,
    split: str,
    btc_regime: str,
) -> tuple[Trade | None, int]:
    entry_idx = signal_idx + 1
    if entry_idx >= len(bars):
        return None, signal_idx
    entry_price = bars[entry_idx].open
    if entry_price <= 0:
        return None, entry_idx

    if direction == "LONG":
        raw_dist = entry_price - sl_price
        floor_dist = entry_price * min_stop_pct
        dist = max(raw_dist, floor_dist)
        sl = entry_price - dist
        tp = entry_price + dist * rr_target
    else:
        raw_dist = sl_price - entry_price
        floor_dist = entry_price * min_stop_pct
        dist = max(raw_dist, floor_dist)
        sl = entry_price + dist
        tp = entry_price - dist * rr_target

    stop_pct = dist / entry_price
    if stop_pct <= 0 or stop_pct > 0.25:
        return None, entry_idx

    last_idx = min(len(bars) - 1, entry_idx + max_hold_bars - 1)
    for k in range(entry_idx, last_idx + 1):
        bk = bars[k]
        if direction == "LONG":
            hit_sl = bk.low <= sl
            hit_tp = bk.high >= tp
        else:
            hit_sl = bk.high >= sl
            hit_tp = bk.low <= tp

        if hit_sl and hit_tp:
            return (
                Trade(
                    symbol, timeframe, direction, bars[entry_idx].open_ms, bk.open_ms,
                    entry_price, sl, tp, stop_pct, -1.0, k - entry_idx + 1,
                    "AMBIGUOUS_SL", split, btc_regime,
                ),
                k,
            )
        if hit_sl:
            return (
                Trade(
                    symbol, timeframe, direction, bars[entry_idx].open_ms, bk.open_ms,
                    entry_price, sl, tp, stop_pct, -1.0, k - entry_idx + 1,
                    "SL", split, btc_regime,
                ),
                k,
            )
        if hit_tp:
            return (
                Trade(
                    symbol, timeframe, direction, bars[entry_idx].open_ms, bk.open_ms,
                    entry_price, sl, tp, stop_pct, rr_target, k - entry_idx + 1,
                    "TP", split, btc_regime,
                ),
                k,
            )

    exit_bar = bars[last_idx]
    pnl = (exit_bar.close - entry_price) if direction == "LONG" else (entry_price - exit_bar.close)
    gross_r = pnl / dist
    return (
        Trade(
            symbol, timeframe, direction, bars[entry_idx].open_ms, exit_bar.open_ms,
            entry_price, sl, tp, stop_pct, gross_r, last_idx - entry_idx + 1,
            "TIME", split, btc_regime,
        ),
        last_idx,
    )


# ---------------- Strategy Signal Evaluators (12 Frozen Specs) ----------------

def evaluate_symbol_strategy(
    strategy_id: str,
    symbol: str,
    tf: str,
    bars: list[Bar],
    htf_bars: list[Bar],
    htf_tf: str,
    btc_regimes: dict[int, str],
    sl_mult: float = 1.0,
) -> list[Trade]:
    n = len(bars)
    if n < 100:
        return []

    closes = [b.close for b in bars]
    volumes = [b.volume for b in bars]
    ema20 = ema_series(closes, 20)
    ema50 = ema_series(closes, 50)
    atr = atr_series(bars, 14)
    atr_sma50 = sma_series(atr, 50)
    vol_sma20 = sma_series(volumes, 20)
    adx = adx_series(bars, 14)
    htf = align_htf_state(bars, htf_bars, PERIOD_MS[htf_tf]) if htf_bars else [(0, 0.0, 0.0)] * n

    stoch_k, stoch_d = ([], [])
    vwap, pp, r1, s1 = ([], [], [], [])
    if strategy_id == "NX-INTRA-1H-VWAP-SR-CROSS-V1":
        stoch_k, stoch_d = stoch_rsi_series(closes, 14)
        vwap, pp, r1, s1 = utc_daily_vwap_and_pivots(bars)

    bb_w = bb_width_series(closes, 20) if strategy_id == "NX-INTRA-15M-VOL-BREAKOUT-V1" else []

    train_end = int(n * 0.50)
    val_end = int(n * 0.75)

    def split_for(idx: int) -> str:
        if idx < train_end:
            return "TRAIN"
        if idx < val_end:
            return "VAL"
        return "OOS"

    trades: list[Trade] = []
    cooldown_until = 60

    for i in range(60, n - 2):
        if i <= cooldown_until:
            continue
        b = bars[i]
        prev = bars[i - 1]
        a = atr[i]
        if a <= 0:
            continue
        atr_ratio = a / atr_sma50[i] if atr_sma50[i] > 0 else 1.0
        htf_bias, htf_adx, _ = htf[i]
        direction: str | None = None
        sl_price = 0.0
        rr_target = 2.2
        max_hold = 48
        min_stop_pct = 0.0125

        if strategy_id == "NX-INTRA-1H-MS-REGIME-V1":
            rr_target, max_hold, min_stop_pct = 2.2, 48, 0.0125
            if adx[i] >= 22 and atr_ratio >= 1.0:
                hi12 = max(bars[k].high for k in range(i - 12, i - 2))
                lo12 = min(bars[k].low for k in range(i - 12, i - 2))
                if htf_bias == 1 and closes[i - 2] > hi12 and b.low <= ema20[i] and b.close > b.open and b.close > ema20[i]:
                    direction = "LONG"
                    sl_price = min(b.low, prev.low) - 0.60 * a * sl_mult
                elif htf_bias == -1 and closes[i - 2] < lo12 and b.high >= ema20[i] and b.close < b.open and b.close < ema20[i]:
                    direction = "SHORT"
                    sl_price = max(b.high, prev.high) + 0.60 * a * sl_mult

        elif strategy_id == "NX-INTRA-1H-OB-CHOCH-V1":
            rr_target, max_hold, min_stop_pct = 2.5, 48, 0.0125
            if adx[i] >= 20:
                ob_lo = min(bars[k].low for k in range(i - 10, i - 2))
                ob_hi = max(bars[k].high for k in range(i - 10, i - 2))
                if htf_bias == 1 and prev.low <= ob_lo + 0.5 * a and b.close > prev.high and b.close > ema20[i]:
                    direction = "LONG"
                    sl_price = min(prev.low, ob_lo) - 0.60 * a * sl_mult
                elif htf_bias == -1 and prev.high >= ob_hi - 0.5 * a and b.close < prev.low and b.close < ema20[i]:
                    direction = "SHORT"
                    sl_price = max(prev.high, ob_hi) + 0.60 * a * sl_mult

        elif strategy_id == "NX-INTRA-1H-EMA-PULLBACK-V1":
            rr_target, max_hold, min_stop_pct = 2.2, 48, 0.0125
            if adx[i] >= 22 and atr_ratio >= 1.05:
                if htf_bias == 1 and ema20[i] > ema50[i] and b.low <= ema20[i] * 1.002 and b.close > ema20[i] and b.close > b.open:
                    direction = "LONG"
                    sl_price = b.close - max(1.50 * a * sl_mult, (b.close - b.low) + 0.50 * a * sl_mult)
                elif htf_bias == -1 and ema20[i] < ema50[i] and b.high >= ema20[i] * 0.998 and b.close < ema20[i] and b.close < b.open:
                    direction = "SHORT"
                    sl_price = b.close + max(1.50 * a * sl_mult, (b.high - b.close) + 0.50 * a * sl_mult)

        elif strategy_id == "NX-INTRA-1H-VWAP-SR-CROSS-V1":
            rr_target, max_hold, min_stop_pct = 2.0, 36, 0.0125
            if adx[i] >= 20:
                near_sup = abs(b.low - vwap[i]) <= 0.5 * a or abs(b.low - pp[i]) <= 0.5 * a or abs(b.low - s1[i]) <= 0.5 * a
                near_res = abs(b.high - vwap[i]) <= 0.5 * a or abs(b.high - pp[i]) <= 0.5 * a or abs(b.high - r1[i]) <= 0.5 * a
                cross_up = stoch_k[i - 1] <= stoch_d[i - 1] and stoch_k[i] > stoch_d[i]
                cross_dn = stoch_k[i - 1] >= stoch_d[i - 1] and stoch_k[i] < stoch_d[i]
                if htf_bias == 1 and near_sup and cross_up and b.close > b.open:
                    direction = "LONG"
                    sl_price = b.low - 1.50 * a * sl_mult
                elif htf_bias == -1 and near_res and cross_dn and b.close < b.open:
                    direction = "SHORT"
                    sl_price = b.high + 1.50 * a * sl_mult

        elif strategy_id == "NX-INTRA-15M-SWEEP-BMS-V1":
            rr_target, max_hold, min_stop_pct = 2.5, 96, 0.0080
            if htf_adx >= 22 and atr_ratio >= 1.05:
                sw_lo = min(bars[k].low for k in range(i - 16, i))
                sw_hi = max(bars[k].high for k in range(i - 16, i))
                if htf_bias == 1 and b.low < sw_lo and b.close > sw_lo and b.close > prev.high:
                    direction = "LONG"
                    sl_price = b.low - 0.60 * a * sl_mult
                elif htf_bias == -1 and b.high > sw_hi and b.close < sw_hi and b.close < prev.low:
                    direction = "SHORT"
                    sl_price = b.high + 0.60 * a * sl_mult

        elif strategy_id == "NX-INTRA-15M-VOL-BREAKOUT-V1":
            rr_target, max_hold, min_stop_pct = 2.5, 96, 0.0085
            if htf_adx >= 20 and vol_sma20[i] > 0 and b.volume >= 1.50 * vol_sma20[i]:
                compressed = min(bb_w[i - 10 : i]) < bb_w[i]
                don_hi = max(bars[k].high for k in range(i - 20, i))
                don_lo = min(bars[k].low for k in range(i - 20, i))
                if compressed and htf_bias == 1 and b.close > don_hi:
                    direction = "LONG"
                    sl_price = b.close - 1.75 * a * sl_mult
                elif compressed and htf_bias == -1 and b.close < don_lo:
                    direction = "SHORT"
                    sl_price = b.close + 1.75 * a * sl_mult

        elif strategy_id == "NX-SWING-4H-MS-BOS-V1":
            rr_target, max_hold, min_stop_pct = 2.5, 84, 0.0200
            if adx[i] >= 20:
                hi12 = max(bars[k].high for k in range(i - 12, i - 2))
                lo12 = min(bars[k].low for k in range(i - 12, i - 2))
                if htf_bias == 1 and closes[i - 2] > hi12 and b.low <= ema20[i] and b.close > b.open:
                    direction = "LONG"
                    sl_price = min(b.low, prev.low) - 0.75 * a * sl_mult
                elif htf_bias == -1 and closes[i - 2] < lo12 and b.high >= ema20[i] and b.close < b.open:
                    direction = "SHORT"
                    sl_price = max(b.high, prev.high) + 0.75 * a * sl_mult

        elif strategy_id == "NX-SWING-4H-EMA-TREND-V1":
            rr_target, max_hold, min_stop_pct = 2.5, 84, 0.0200
            if adx[i] >= 20:
                if htf_bias == 1 and b.low <= ema20[i] * 1.005 and b.close > ema20[i] and b.close > prev.high:
                    direction = "LONG"
                    sl_price = b.close - 2.00 * a * sl_mult
                elif htf_bias == -1 and b.high >= ema20[i] * 0.995 and b.close < ema20[i] and b.close < prev.low:
                    direction = "SHORT"
                    sl_price = b.close + 2.00 * a * sl_mult

        elif strategy_id == "NX-SWING-4H-OB-MITIGATION-V1":
            rr_target, max_hold, min_stop_pct = 2.8, 84, 0.0200
            if adx[i] >= 18:
                ob_lo = min(bars[k].low for k in range(i - 12, i - 2))
                ob_hi = max(bars[k].high for k in range(i - 12, i - 2))
                if htf_bias == 1 and prev.low <= ob_lo + 0.6 * a and b.close > prev.high and b.close > ema20[i]:
                    direction = "LONG"
                    sl_price = min(prev.low, ob_lo) - 0.75 * a * sl_mult
                elif htf_bias == -1 and prev.high >= ob_hi - 0.6 * a and b.close < prev.low and b.close < ema20[i]:
                    direction = "SHORT"
                    sl_price = max(prev.high, ob_hi) + 0.75 * a * sl_mult

        elif strategy_id == "NX-SWING-4H-STAGE-REV-V1":
            rr_target, max_hold, min_stop_pct = 2.5, 84, 0.0200
            base_hi = max(bars[k].high for k in range(i - 24, i))
            base_lo = min(bars[k].low for k in range(i - 24, i))
            range_exp = (b.high - b.low) >= 1.30 * a
            vol_ok = vol_sma20[i] > 0 and b.volume >= 1.30 * vol_sma20[i]
            if range_exp and vol_ok:
                if b.close > base_hi and not (htf_bias == -1 and htf_adx >= 30):
                    direction = "LONG"
                    sl_price = b.close - 2.00 * a * sl_mult
                elif b.close < base_lo and not (htf_bias == 1 and htf_adx >= 30):
                    direction = "SHORT"
                    sl_price = b.close + 2.00 * a * sl_mult

        elif strategy_id == "NX-SWING-1D-DONCHIAN-TREND-V1":
            rr_target, max_hold, min_stop_pct = 3.0, 45, 0.0300
            if adx[i] >= 18:
                don_hi = max(bars[k].high for k in range(i - 20, i))
                don_lo = min(bars[k].low for k in range(i - 20, i))
                if ema20[i] > ema50[i] and b.close > don_hi:
                    direction = "LONG"
                    sl_price = b.close - 2.00 * a * sl_mult
                elif ema20[i] < ema50[i] and b.close < don_lo:
                    direction = "SHORT"
                    sl_price = b.close + 2.00 * a * sl_mult

        elif strategy_id == "NX-SWING-1D-PULLBACK-SWING-V1":
            rr_target, max_hold, min_stop_pct = 2.5, 35, 0.0300
            if adx[i] >= 20:
                if ema20[i] > ema50[i] and b.low <= ema20[i] * 1.01 and b.close > ema20[i] and b.close > prev.high:
                    direction = "LONG"
                    sl_price = b.low - 1.80 * a * sl_mult
                elif ema20[i] < ema50[i] and b.high >= ema20[i] * 0.99 and b.close < ema20[i] and b.close < prev.low:
                    direction = "SHORT"
                    sl_price = b.high + 1.80 * a * sl_mult

        if direction is None:
            continue

        btc_reg = btc_regimes.get(b.open_ms, "RANGE")
        trade, exit_idx = simulate_trade(
            bars, i, symbol, tf, direction, sl_price, rr_target,
            max_hold, min_stop_pct, split_for(i), btc_reg,
        )
        if trade is not None:
            trades.append(trade)
            cooldown_until = exit_idx

    return trades


# ---------------- Dependence, Portfolio & Qualification Analytics ----------------

def profit_factor(rs: list[float]) -> float:
    wins = sum(r for r in rs if r > 0)
    losses = abs(sum(r for r in rs if r < 0))
    if losses == 0:
        return 99.0 if wins > 0 else 0.0
    return wins / losses


def max_drawdown_pct(rs: list[float], risk_pct: float = 0.01) -> float:
    equity = 1.0
    peak = 1.0
    max_dd = 0.0
    for r in rs:
        equity *= max(0.01, 1.0 + r * risk_pct)
        if equity > peak:
            peak = equity
        dd = (peak - equity) / peak
        if dd > max_dd:
            max_dd = dd
    return max_dd * 100.0


def apply_portfolio_caps(trades: list[Trade], max_open: int = 5, max_same_dir: int = 2) -> list[Trade]:
    ordered = sorted(trades, key=lambda t: (t.entry_ms, t.symbol))
    accepted: list[Trade] = []
    active: list[Trade] = []
    for t in ordered:
        active = [a for a in active if a.exit_ms > t.entry_ms]
        if len(active) >= max_open:
            continue
        same_dir = sum(1 for a in active if a.direction == t.direction)
        if same_dir >= max_same_dir:
            continue
        accepted.append(t)
        active.append(t)
    return accepted


def cluster_dependence_and_ci(trades: list[Trade], cost_bps: float, seed: int = 42) -> dict[str, Any]:
    if not trades:
        return {"clusters": 0, "n_eff": 0.0, "ci95_lower": -1.0, "ci95_upper": -1.0, "p_value": 1.0}
    clusters: dict[int, list[float]] = {}
    for t in trades:
        cid = t.entry_ms // 14_400_000  # 4h cluster bucket
        clusters.setdefault(cid, []).append(net_r_for_cost(t, cost_bps))

    cluster_means = [sum(v) / len(v) for v in clusters.values()]
    c_count = len(cluster_means)
    n_total = len(trades)
    avg_m = n_total / max(1, c_count)

    # Estimate ICC & DEFF
    all_rs = [r for vs in clusters.values() for r in vs]
    mu = sum(all_rs) / n_total
    var_total = sum((r - mu) ** 2 for r in all_rs) / max(1, n_total - 1)
    if c_count > 1 and var_total > 0:
        between_var = sum(len(vs) * ((sum(vs) / len(vs)) - mu) ** 2 for vs in clusters.values()) / (c_count - 1)
        icc = max(0.0, min(0.95, (between_var - var_total) / max(1e-9, between_var + (avg_m - 1.0) * var_total)))
    else:
        icc = 0.0
    deff = 1.0 + max(0.0, avg_m - 1.0) * icc
    n_eff = n_total / deff

    rng = random.Random(seed)
    boots: list[float] = []
    for _ in range(400):
        sample = [cluster_means[rng.randrange(c_count)] for _ in range(c_count)]
        boots.append(sum(sample) / c_count)
    boots.sort()
    ci_lo = boots[int(0.025 * len(boots))]
    ci_hi = boots[int(0.975 * len(boots))]

    # Two-sided normal z-test on cluster means for Bonferroni check
    if c_count > 1:
        c_mu = sum(cluster_means) / c_count
        c_sd = math.sqrt(sum((x - c_mu) ** 2 for x in cluster_means) / (c_count - 1))
        se = c_sd / math.sqrt(c_count) if c_sd > 0 else 1e-9
        z = c_mu / se if c_mu > 0 else 0.0
        p_val = math.erfc(abs(z) / math.sqrt(2.0)) if z > 0 else 1.0
    else:
        p_val = 1.0

    return {
        "clusters": c_count,
        "n_eff": round(n_eff, 1),
        "ci95_lower": round(ci_lo, 4),
        "ci95_upper": round(ci_hi, 4),
        "p_value": round(p_val, 6),
    }


def summarize_strategy(
    spec: dict[str, Any],
    raw_trades: list[Trade],
    sens_trades: list[Trade],
) -> dict[str, Any]:
    capped = apply_portfolio_caps(raw_trades, max_open=5, max_same_dir=2)
    rs20 = [net_r_for_cost(t, 20.0) for t in capped]
    rs30 = [net_r_for_cost(t, 30.0) for t in capped]
    tv_rs20 = [net_r_for_cost(t, 20.0) for t in capped if t.split in {"TRAIN", "VAL"}]
    oos_rs20 = [net_r_for_cost(t, 20.0) for t in capped if t.split == "OOS"]

    dep = cluster_dependence_and_ci(capped, 20.0)
    ov_exp20 = (sum(rs20) / len(rs20)) if rs20 else -1.0
    ov_exp30 = (sum(rs30) / len(rs30)) if rs30 else -1.0
    tv_exp20 = (sum(tv_rs20) / len(tv_rs20)) if tv_rs20 else -1.0
    oos_exp20 = (sum(oos_rs20) / len(oos_rs20)) if oos_rs20 else -1.0
    ov_pf20 = profit_factor(rs20)
    ov_pf30 = profit_factor(rs30)
    oos_pf20 = profit_factor(oos_rs20)
    dd20 = max_drawdown_pct(rs20)

    # 4-fold chronological walk-forward on capped trades
    wf_folds = 4
    wf_pos = 0
    if len(rs20) >= 20:
        f_sz = len(rs20) // wf_folds
        for f in range(wf_folds):
            chunk = rs20[f * f_sz : (f + 1) * f_sz if f < wf_folds - 1 else len(rs20)]
            if chunk and (sum(chunk) / len(chunk)) > 0:
                wf_pos += 1
    wf_ratio = wf_pos / wf_folds

    # Cross-symbol consistency: >= 50% of active symbols positive net expectancy
    by_sym: dict[str, list[float]] = {}
    for t, r in zip(capped, rs20):
        by_sym.setdefault(t.symbol, []).append(r)
    pos_syms = sum(1 for vs in by_sym.values() if (sum(vs) / len(vs)) > 0)
    cross_sym_ok = len(by_sym) >= 5 and (pos_syms / len(by_sym)) >= 0.50

    # Parameter sensitivity (+10% ATR/SL mult)
    sens_capped = apply_portfolio_caps(sens_trades, max_open=5, max_same_dir=2)
    sens_rs20 = [net_r_for_cost(t, 20.0) for t in sens_capped]
    sens_exp20 = (sum(sens_rs20) / len(sens_rs20)) if sens_rs20 else -1.0
    param_stable = sens_exp20 > 0 and ov_exp20 > 0

    bonf_alpha = 0.05 / 12.0
    bonf_sig = dep["p_value"] < bonf_alpha and ov_exp20 > 0

    # BTC Regime breakdown
    by_reg: dict[str, dict[str, Any]] = {}
    for reg in ("TREND_UP", "RANGE", "TREND_DOWN"):
        sub = [net_r_for_cost(t, 20.0) for t in capped if t.btc_regime == reg]
        by_reg[reg] = {
            "trades": len(sub),
            "expectancy_r": round(sum(sub) / len(sub), 4) if sub else 0.0,
            "pf": round(profit_factor(sub), 3) if sub else 0.0,
        }

    ambiguous_cnt = sum(1 for t in capped if t.exit_reason == "AMBIGUOUS_SL")

    gates = {
        "totalTrades>=100": len(capped) >= 100,
        "oosTrades>=30": len(oos_rs20) >= 30,
        "nEff>=30": dep["n_eff"] >= 30.0,
        "overallPf20>=1.0": ov_pf20 >= 1.0,
        "overallPf30>=1.0": ov_pf30 >= 1.0,
        "oosPf>=1.15": oos_pf20 >= 1.15,
        "trainValExp>0": tv_exp20 > 0.0,
        "oosNetExp>0": oos_exp20 > 0.0,
        "maxDrawdown<=20%": dd20 <= 20.0,
        "walkForward>=0.5": wf_ratio >= 0.50,
        "crossSymbolConsistent": cross_sym_ok,
        "clusterCi95Lower>0": dep["ci95_lower"] > 0.0,
        "bonferroniSignificant": bonf_sig,
        "parameterStable": param_stable,
    }
    failed_gates = [k for k, v in gates.items() if not v]

    return {
        "strategyId": spec["strategyId"],
        "track": spec["track"],
        "timeframe": spec["timeframe"],
        "configHash": spec["configHash"],
        "status": "DISABLED",
        "qualified": len(failed_gates) == 0,
        "rawTrades": len(raw_trades),
        "cappedTrades": len(capped),
        "oosTrades": len(oos_rs20),
        "ambiguousTrades": ambiguous_cnt,
        "clusters": dep["clusters"],
        "nEff": dep["n_eff"],
        "trainValExp20bps": round(tv_exp20, 4),
        "oosExp20bps": round(oos_exp20, 4),
        "overallExp20bps": round(ov_exp20, 4),
        "overallExp30bps": round(ov_exp30, 4),
        "overallPf20bps": round(ov_pf20, 4),
        "overallPf30bps": round(ov_pf30, 4),
        "oosPf20bps": round(oos_pf20, 4),
        "maxDrawdownPct20bps": round(dd20, 2),
        "clusterCi95": [dep["ci95_lower"], dep["ci95_upper"]],
        "pValue": dep["p_value"],
        "walkForwardPositiveRatio": round(wf_ratio, 2),
        "positiveSymbols": f"{pos_syms}/{len(by_sym)}",
        "sensitivityExp20bps": round(sens_exp20, 4),
        "btcRegimes": by_reg,
        "gates": gates,
        "failedGates": failed_gates,
    }


# ---------------- Database Candle Loader ----------------

def load_candles(symbol: str, timeframe: str) -> list[Bar]:
    sql = f"""
    SELECT EXTRACT(EPOCH FROM mc.open_time)::bigint * 1000,
           mc.open::float8, mc.high::float8, mc.low::float8, mc.close::float8, mc.volume::float8
    FROM market_candles mc
    JOIN instruments i ON i.id = mc.instrument_id
    WHERE i.symbol = '{symbol}' AND i.provider = 'binance_usdm' AND i.enabled = true
      AND mc.timeframe = '{timeframe}' AND mc.is_complete = true
    ORDER BY mc.open_time ASC;
    """
    cmd = [
        "docker", "exec", "-i", "signal-engine-staging-postgres",
        "sh", "-c", 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -A -F "|"',
    ]
    res = subprocess.run(cmd, input=sql, text=True, capture_output=True, check=True)
    bars: list[Bar] = []
    for line in res.stdout.splitlines():
        if not line.strip():
            continue
        ms_s, o_s, h_s, l_s, c_s, v_s = line.split("|")
        bars.append(Bar(int(ms_s), float(o_s), float(h_s), float(l_s), float(c_s), float(v_s)))
    return bars


def run_track(track_name: str, out_path: Path) -> dict[str, Any]:
    bundle = json.loads(SPEC_PATH.read_text())
    specs = [s for s in bundle["strategies"] if s["track"] == track_name]
    for s in specs:
        if fs.compute_config_hash(s) != s["configHash"]:
            raise ValueError(f"Hash mismatch on {s['strategyId']}")

    tfs_needed = sorted({s["timeframe"] for s in specs} | {s["htfTimeframe"] for s in specs})
    print(f"[{track_name}] Loading candles for {len(fs.VERIFIED_SYMBOLS)} symbols x {tfs_needed}...", flush=True)
    cache: dict[tuple[str, str], list[Bar]] = {}
    for sym in fs.VERIFIED_SYMBOLS:
        for tf in tfs_needed:
            cache[(sym, tf)] = load_candles(sym, tf)

    btc_regs = {tf: btc_regime_map(cache[("BTCUSDT", tf)]) for tf in tfs_needed}

    results: list[dict[str, Any]] = []
    for spec in specs:
        sid = spec["strategyId"]
        tf = spec["timeframe"]
        htf_tf = spec["htfTimeframe"]
        raw_all: list[Trade] = []
        sens_all: list[Trade] = []
        for sym in fs.VERIFIED_SYMBOLS:
            raw_all.extend(evaluate_symbol_strategy(sid, sym, tf, cache[(sym, tf)], cache[(sym, htf_tf)], htf_tf, btc_regs[tf], 1.0))
            sens_all.extend(evaluate_symbol_strategy(sid, sym, tf, cache[(sym, tf)], cache[(sym, htf_tf)], htf_tf, btc_regs[tf], 1.1))
        summary = summarize_strategy(spec, raw_all, sens_all)
        results.append(summary)
        print(
            f"  {sid}: capped={summary['cappedTrades']} (OOS={summary['oosTrades']}), "
            f"TV_exp={summary['trainValExp20bps']:+.4f}R, OOS_exp={summary['oosExp20bps']:+.4f}R, "
            f"PF20={summary['overallPf20bps']:.2f}, DD={summary['maxDrawdownPct20bps']}%, "
            f"qualified={summary['qualified']}",
            flush=True,
        )

    payload = {
        "track": track_name,
        "evaluatedAt": datetime.now(timezone.utc).isoformat(),
        "tradingExecution": False,
        "strategiesEvaluated": len(results),
        "qualifiedCount": sum(1 for r in results if r["qualified"]),
        "results": results,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2) + "\n")
    return payload


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Next-Gen Crypto Strategy Backtests")
    parser.add_argument("--track", choices=["A", "B", "BOTH"], default="BOTH")
    args = parser.parse_args()

    lock_f = open(LOCK_PATH, "w")
    try:
        fcntl.flock(lock_f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another backtest job is already running.", file=sys.stderr)
        return 1

    if args.track in ("A", "BOTH"):
        run_track("TRACK_A_INTRADAY", TRACK_A_OUT)
    if args.track in ("B", "BOTH"):
        run_track("TRACK_B_SWING", TRACK_B_OUT)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
