#!/usr/bin/env python3
"""
Controlled Strategy Improvement, Diagnostic & Portfolio Interaction Runner.
Evaluates isolated improvement variants against immutable frozen baselines
without modifying EXP-08, EXP-09, EXP-10 or original frozen registries.
"""
from __future__ import annotations

import fcntl
import hashlib
import json
import math
import os
import shutil
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import backfill_nextgen_history as bf
import run_nextgen_backtests as rb
import run_signal_quality_research as sqr

OUT_DIR = ROOT / "research" / "strategy_improvement"
OUT_PATH = OUT_DIR / "improvement_results.json"
LOCK_PATH = Path("/tmp/se-improvement-research.lock")

SYMBOLS = [
    "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT", "BNBUSDT", "BTCUSDT",
    "DOGEUSDT", "DOTUSDT", "ETHUSDT", "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT",
    "SOLUSDT", "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT",
]

VARIANTS: list[dict[str, Any]] = [
    # --- Family 1: Daily Pullback (parent SQ-SWING-4H-DAILY-PULLBACK-V1) ---
    {
        "strategyId": "SQ-SWING-4H-DAILY-PULLBACK-V1",
        "parentStrategyId": "SQ-SWING-4H-DAILY-PULLBACK-V1",
        "family": "DAILY_PULLBACK",
        "isBaseline": True,
        "timeframe": "4h",
        "htfTimeframe": "1d",
        "hypothesis": "Baseline 4h pullback to EMA20 aligned with 1d ADX>=20 & bias.",
        "params": {"htfAdxMin": 20, "execAdxMin": 0, "slAtrMult": 2.0, "rr": 2.5, "shortOnly": False, "require4hEmaAlign": False},
    },
    {
        "strategyId": "IMP-SWING-4H-PULLBACK-V1",
        "parentStrategyId": "SQ-SWING-4H-DAILY-PULLBACK-V1",
        "family": "DAILY_PULLBACK",
        "isBaseline": False,
        "timeframe": "4h",
        "htfTimeframe": "1d",
        "hypothesis": "Adding 4h trend-strength (ADX>=20) and EMA20/EMA50 alignment filters counter-trend chop.",
        "params": {"htfAdxMin": 20, "execAdxMin": 20, "slAtrMult": 2.0, "rr": 2.5, "shortOnly": False, "require4hEmaAlign": True},
    },
    {
        "strategyId": "IMP-SWING-4H-PULLBACK-V2",
        "parentStrategyId": "SQ-SWING-4H-DAILY-PULLBACK-V1",
        "family": "DAILY_PULLBACK",
        "isBaseline": False,
        "timeframe": "4h",
        "htfTimeframe": "1d",
        "hypothesis": "Raising daily HTF ADX threshold from 20 to 25 isolates stronger macro trends.",
        "params": {"htfAdxMin": 25, "execAdxMin": 0, "slAtrMult": 2.0, "rr": 2.5, "shortOnly": False, "require4hEmaAlign": False},
    },
    {
        "strategyId": "IMP-SWING-4H-PULLBACK-V3",
        "parentStrategyId": "SQ-SWING-4H-DAILY-PULLBACK-V1",
        "family": "DAILY_PULLBACK",
        "isBaseline": False,
        "timeframe": "4h",
        "htfTimeframe": "1d",
        "hypothesis": "Widening stop from 2.0x to 2.25x ATR reduces premature stop-outs and drawdown streaks.",
        "params": {"htfAdxMin": 20, "execAdxMin": 0, "slAtrMult": 2.25, "rr": 2.5, "shortOnly": False, "require4hEmaAlign": False},
    },
    {
        "strategyId": "IMP-SWING-4H-PULLBACK-V4",
        "parentStrategyId": "SQ-SWING-4H-DAILY-PULLBACK-V1",
        "family": "DAILY_PULLBACK",
        "isBaseline": False,
        "timeframe": "4h",
        "htfTimeframe": "1d",
        "hypothesis": "Short-only asymmetric variant capturing stronger downtrend continuation edge.",
        "params": {"htfAdxMin": 20, "execAdxMin": 0, "slAtrMult": 2.0, "rr": 2.5, "shortOnly": True, "require4hEmaAlign": False},
    },
    # --- Family 2: Donchian (parent NX-SWING-1D-DONCHIAN-TREND-V1 / EXP-10) ---
    {
        "strategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "parentStrategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "family": "DONCHIAN",
        "isBaseline": True,
        "timeframe": "1d",
        "htfTimeframe": "1d",
        "hypothesis": "Baseline EXP-10 1d 20-bar Donchian breakout.",
        "params": {"donchianLen": 20, "adxMin": 0, "relAtrMin": 0.0, "volMultMin": 0.0, "slAtrMult": 2.0, "rr": 3.0},
    },
    {
        "strategyId": "IMP-SWING-1D-DONCHIAN-V1",
        "parentStrategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "family": "DONCHIAN",
        "isBaseline": False,
        "timeframe": "1d",
        "htfTimeframe": "1d",
        "hypothesis": "Causal ADX>=20 + ATR expansion (>=1.0x SMA50) filters low-conviction Donchian breakouts.",
        "params": {"donchianLen": 20, "adxMin": 20, "relAtrMin": 1.0, "volMultMin": 0.0, "slAtrMult": 2.0, "rr": 3.0},
    },
    {
        "strategyId": "IMP-SWING-1D-DONCHIAN-V2",
        "parentStrategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "family": "DONCHIAN",
        "isBaseline": False,
        "timeframe": "1d",
        "htfTimeframe": "1d",
        "hypothesis": "15-bar Donchian breakout increases independent OOS sample size while preserving trend logic.",
        "params": {"donchianLen": 15, "adxMin": 0, "relAtrMin": 0.0, "volMultMin": 0.0, "slAtrMult": 2.0, "rr": 3.0},
    },
    {
        "strategyId": "IMP-SWING-1D-DONCHIAN-V3",
        "parentStrategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
        "family": "DONCHIAN",
        "isBaseline": False,
        "timeframe": "1d",
        "htfTimeframe": "1d",
        "hypothesis": "Volume confirmation (>=1.2x SMA20 volume) filters thin-liquidity false breakouts.",
        "params": {"donchianLen": 20, "adxMin": 0, "relAtrMin": 0.0, "volMultMin": 1.2, "slAtrMult": 2.0, "rr": 3.0},
    },
    # --- Family 3: Volatility Expansion (parent SQ-INTRA-1H-VOL-EXP-V1) ---
    {
        "strategyId": "SQ-INTRA-1H-VOL-EXP-V1",
        "parentStrategyId": "SQ-INTRA-1H-VOL-EXP-V1",
        "family": "VOL_EXPANSION",
        "isBaseline": True,
        "timeframe": "1h",
        "htfTimeframe": "1d",
        "hypothesis": "Baseline 1h ATR compression-to-expansion breakout.",
        "params": {"adxMin": 0, "htfAdxMin": 0, "volMultMin": 0.0, "shortOnly": False},
    },
    {
        "strategyId": "IMP-INTRA-1H-VOL-EXP-V1",
        "parentStrategyId": "SQ-INTRA-1H-VOL-EXP-V1",
        "family": "VOL_EXPANSION",
        "isBaseline": False,
        "timeframe": "1h",
        "htfTimeframe": "1d",
        "hypothesis": "Causal ADX>=22 + HTF ADX>=20 excludes RANGE chop where baseline loses -0.3566R.",
        "params": {"adxMin": 22, "htfAdxMin": 20, "volMultMin": 0.0, "shortOnly": False},
    },
    {
        "strategyId": "IMP-INTRA-1H-VOL-EXP-V2",
        "parentStrategyId": "SQ-INTRA-1H-VOL-EXP-V1",
        "family": "VOL_EXPANSION",
        "isBaseline": False,
        "timeframe": "1h",
        "htfTimeframe": "1d",
        "hypothesis": "Volume expansion (>=1.3x SMA20) + ADX>=20 confirms institutional breakout participation.",
        "params": {"adxMin": 20, "htfAdxMin": 0, "volMultMin": 1.3, "shortOnly": False},
    },
    {
        "strategyId": "IMP-INTRA-1H-VOL-EXP-V3",
        "parentStrategyId": "SQ-INTRA-1H-VOL-EXP-V1",
        "family": "VOL_EXPANSION",
        "isBaseline": False,
        "timeframe": "1h",
        "htfTimeframe": "1d",
        "hypothesis": "Short-only volatility expansion with ADX>=20 isolates bearish expansion asymmetry.",
        "params": {"adxMin": 20, "htfAdxMin": 0, "volMultMin": 0.0, "shortOnly": True},
    },
    # --- Family 4: Ichimoku (parent OSS-SWING-1D-ICHIMOKU-CLOUD-V1) ---
    {
        "strategyId": "OSS-SWING-1D-ICHIMOKU-CLOUD-V1",
        "parentStrategyId": "OSS-SWING-1D-ICHIMOKU-CLOUD-V1",
        "family": "ICHIMOKU",
        "isBaseline": True,
        "timeframe": "1d",
        "htfTimeframe": "1d",
        "hypothesis": "Baseline causal Ichimoku TK cross + 26-bar displaced Kumo cloud breakout.",
        "params": {"adxMin": 0},
    },
    {
        "strategyId": "IMP-SWING-1D-ICHIMOKU-V1",
        "parentStrategyId": "OSS-SWING-1D-ICHIMOKU-CLOUD-V1",
        "family": "ICHIMOKU",
        "isBaseline": False,
        "timeframe": "1d",
        "htfTimeframe": "1d",
        "hypothesis": "Causal Ichimoku with ADX>=18 trend-strength confirmation.",
        "params": {"adxMin": 18},
    },
]


def cfg_hash(v: dict[str, Any]) -> str:
    payload = json.dumps({"strategyId": v["strategyId"], "parent": v["parentStrategyId"], "params": v["params"]}, sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()[:16]


def preflight_check() -> dict[str, Any]:
    disk = shutil.disk_usage(ROOT)
    free_gb = round(disk.free / (1024 ** 3), 2)
    mem_avail_mb = 0
    with open("/proc/meminfo") as f:
        for line in f:
            if line.startswith("MemAvailable:"):
                mem_avail_mb = int(line.split()[1]) // 1024
                break
    return {"ok": free_gb >= 4.0 and mem_avail_mb >= 512, "freeDiskGb": free_gb, "memAvailableMb": mem_avail_mb}


def eval_variant_symbol(
    spec: dict[str, Any],
    sym: str,
    bars: list[rb.Bar],
    htf_bars: list[rb.Bar],
    btc_regs: dict[int, str],
) -> list[rb.Trade]:
    n = len(bars)
    if n < 100:
        return []
    tf = spec["timeframe"]
    htf_tf = spec["htfTimeframe"]
    fam = spec["family"]
    p = spec["params"]

    closes = [b.close for b in bars]
    vols = [b.volume for b in bars]
    ema20 = rb.ema_series(closes, 20)
    ema50 = rb.ema_series(closes, 50)
    atr = rb.atr_series(bars, 14)
    atr_sma50 = rb.sma_series(atr, 50)
    vol_sma20 = rb.sma_series(vols, 20)
    adx = rb.adx_series(bars, 14)
    htf = rb.align_htf_state(bars, htf_bars, rb.PERIOD_MS[htf_tf]) if htf_bars else [(0, 0.0, 0.0)] * n

    train_end = int(n * 0.50)
    val_end = int(n * 0.75)

    def split_for(idx: int) -> str:
        return "TRAIN" if idx < train_end else ("VAL" if idx < val_end else "OOS")

    trades: list[rb.Trade] = []
    cooldown_until = 85 if fam == "ICHIMOKU" else 60

    for i in range(cooldown_until, n - 2):
        if i <= cooldown_until:
            continue
        b, prev = bars[i], bars[i - 1]
        a = atr[i]
        if a <= 0:
            continue
        rel_atr = a / atr_sma50[i] if atr_sma50[i] > 0 else 1.0
        htf_bias, htf_adx, _ = htf[i]
        direction: str | None = None
        sl_price = 0.0
        rr = float(p.get("rr", 2.5))
        max_hold = 84 if tf == "4h" else (48 if tf == "1h" else 45)
        min_stop = 0.020 if tf == "4h" else (0.015 if tf == "1h" else 0.030)

        if fam == "DAILY_PULLBACK":
            if htf_adx >= p["htfAdxMin"] and adx[i] >= p["execAdxMin"]:
                if not p["shortOnly"] and htf_bias == 1 and b.low <= ema20[i] * 1.005 and b.close > ema20[i] and b.close > prev.high:
                    if not p["require4hEmaAlign"] or ema20[i] > ema50[i]:
                        direction, sl_price = "LONG", b.close - p["slAtrMult"] * a
                elif htf_bias == -1 and b.high >= ema20[i] * 0.995 and b.close < ema20[i] and b.close < prev.low:
                    if not p["require4hEmaAlign"] or ema20[i] < ema50[i]:
                        direction, sl_price = "SHORT", b.close + p["slAtrMult"] * a

        elif fam == "DONCHIAN":
            dlen = int(p["donchianLen"])
            if i >= dlen + 2 and adx[i] >= p["adxMin"] and rel_atr >= p["relAtrMin"]:
                if vol_sma20[i] <= 0 or b.volume >= p["volMultMin"] * vol_sma20[i]:
                    don_hi = max(bars[k].high for k in range(i - dlen, i))
                    don_lo = min(bars[k].low for k in range(i - dlen, i))
                    if b.close > don_hi and ema20[i] > ema50[i]:
                        direction, sl_price = "LONG", b.close - p["slAtrMult"] * a
                    elif b.close < don_lo and ema20[i] < ema50[i]:
                        direction, sl_price = "SHORT", b.close + p["slAtrMult"] * a

        elif fam == "VOL_EXPANSION":
            prior_comp = min(atr[k] / max(atr_sma50[k], 1e-9) for k in range(i - 5, i)) <= 0.85
            if prior_comp and rel_atr >= 1.25 and adx[i] >= p["adxMin"] and htf_adx >= p["htfAdxMin"]:
                if vol_sma20[i] <= 0 or b.volume >= p["volMultMin"] * vol_sma20[i]:
                    if not p["shortOnly"] and htf_bias == 1 and ema20[i] > ema50[i] and b.close > ema20[i]:
                        direction, sl_price = "LONG", b.close - 2.0 * a
                    elif htf_bias == -1 and ema20[i] < ema50[i] and b.close < ema20[i]:
                        direction, sl_price = "SHORT", b.close + 2.0 * a

        elif fam == "ICHIMOKU":
            if i >= 78 and adx[i] >= p["adxMin"]:
                tenkan = (max(bars[k].high for k in range(i - 8, i + 1)) + min(bars[k].low for k in range(i - 8, i + 1))) / 2.0
                kijun = (max(bars[k].high for k in range(i - 25, i + 1)) + min(bars[k].low for k in range(i - 25, i + 1))) / 2.0
                d_idx = i - 26
                sa = ((max(bars[k].high for k in range(d_idx - 8, d_idx + 1)) + min(bars[k].low for k in range(d_idx - 8, d_idx + 1))) / 2.0 +
                      (max(bars[k].high for k in range(d_idx - 25, d_idx + 1)) + min(bars[k].low for k in range(d_idx - 25, d_idx + 1))) / 2.0) / 2.0
                sb = (max(bars[k].high for k in range(d_idx - 51, d_idx + 1)) + min(bars[k].low for k in range(d_idx - 51, d_idx + 1))) / 2.0
                cloud_top, cloud_bot = max(sa, sb), min(sa, sb)
                rr = 2.5
                if b.close > cloud_top and tenkan > kijun and prev.close <= cloud_top:
                    direction, sl_price = "LONG", b.close - 2.0 * a
                elif b.close < cloud_bot and tenkan < kijun and prev.close >= cloud_bot:
                    direction, sl_price = "SHORT", b.close + 2.0 * a

        if direction is None:
            continue

        t, exit_idx = rb.simulate_trade(
            bars,
            i,
            sym,
            tf,
            direction,
            sl_price,
            rr,
            max_hold,
            min_stop,
            split_for(i),
            btc_regs.get(b.open_ms, "RANGE"),
        )
        if t is None:
            continue
        stop_dist = max(1e-9, abs(t.entry_price - t.sl_price))
        mae_r = 0.0
        mfe_r = 0.0
        for j in range(i + 1, min(exit_idx + 1, n)):
            jb = bars[j]
            if direction == "LONG":
                mae_r = max(mae_r, (t.entry_price - jb.low) / stop_dist)
                mfe_r = max(mfe_r, (jb.high - t.entry_price) / stop_dist)
            else:
                mae_r = max(mae_r, (jb.high - t.entry_price) / stop_dist)
                mfe_r = max(mfe_r, (t.entry_price - jb.low) / stop_dist)
        t.mae_r = round(mae_r, 4)  # type: ignore[attr-defined]
        t.mfe_r = round(mfe_r, 4)  # type: ignore[attr-defined]
        trades.append(t)
        cooldown_until = exit_idx
    return trades


def rolling_min_sum(vals: list[float], k: int) -> float:
    if len(vals) < k or k <= 0:
        return round(sum(vals), 4) if vals else 0.0
    cur = sum(vals[:k])
    best = cur
    for i in range(k, len(vals)):
        cur += vals[i] - vals[i - k]
        if cur < best:
            best = cur
    return round(best, 4)


def max_losing_streak(vals: list[float]) -> int:
    best = cur = 0
    for v in vals:
        if v <= 0:
            cur += 1
            best = max(best, cur)
        else:
            cur = 0
    return best


def summarize_variant(spec: dict[str, Any], raw: list[rb.Trade], family_m: int, prefix_ok: bool) -> dict[str, Any]:
    capped = rb.apply_portfolio_caps(raw, 5, 2)
    rs20 = [rb.net_r_for_cost(t, 20.0) for t in capped]
    rs30 = [rb.net_r_for_cost(t, 30.0) for t in capped]
    gross = [t.gross_r for t in capped]
    oos20 = [rb.net_r_for_cost(t, 20.0) for t in capped if t.split == "OOS"]
    dep = rb.cluster_dependence_and_ci(capped, 20.0)

    ov_exp20 = round(sum(rs20) / len(rs20), 4) if rs20 else -1.0
    ov_exp30 = round(sum(rs30) / len(rs30), 4) if rs30 else -1.0
    ov_gross = round(sum(gross) / len(gross), 4) if gross else -1.0
    oos_exp20 = round(sum(oos20) / len(oos20), 4) if oos20 else -1.0
    pf20 = round(rb.profit_factor(rs20), 4)
    pf30 = round(rb.profit_factor(rs30), 4)
    oos_pf20 = round(rb.profit_factor(oos20), 4)
    dd20 = round(rb.max_drawdown_pct(rs20), 2)
    dd30 = round(rb.max_drawdown_pct(rs30), 2)
    total_r20 = round(sum(rs20), 4)
    rec_factor = round(total_r20 / dd20, 4) if dd20 > 0 else 0.0

    # Walk-forward 4 folds
    wf_pos = 0
    if len(rs20) >= 20:
        fsz = len(rs20) // 4
        for f in range(4):
            chunk = rs20[f * fsz : (f + 1) * fsz] if f < 3 else rs20[f * fsz :]
            if chunk and sum(chunk) > 0:
                wf_pos += 1
    wf_ratio = round(wf_pos / 4.0, 2)

    # Breakdowns
    by_sym: dict[str, list[float]] = defaultdict(list)
    by_year: dict[str, list[float]] = defaultdict(list)
    by_quarter: dict[str, list[float]] = defaultdict(list)
    by_reg: dict[str, list[float]] = defaultdict(list)
    longs, shorts = [], []
    maes, mfes, holds = [], [], []

    for t, r in zip(capped, rs20):
        by_sym[t.symbol].append(r)
        dt = datetime.fromtimestamp(t.entry_ms / 1000, tz=timezone.utc)
        by_year[str(dt.year)].append(r)
        q = (dt.month - 1) // 3 + 1
        by_quarter[f"{dt.year}Q{q}"].append(r)
        by_reg[t.btc_regime].append(r)
        (longs if t.direction == "LONG" else shorts).append(r)
        maes.append(getattr(t, "mae_r", 0.0))
        mfes.append(getattr(t, "mfe_r", 0.0))
        holds.append(t.hold_bars)

    pos_syms = sum(1 for vs in by_sym.values() if sum(vs) > 0)
    top_sym = max(by_sym.items(), key=lambda kv: sum(kv[1]))[0] if by_sym else None
    top_sym_r = round(sum(by_sym[top_sym]), 4) if top_sym else 0.0
    top_sym_share = round((top_sym_r / total_r20) * 100, 2) if total_r20 > 0 else 0.0
    loso_rs = [r for t, r in zip(capped, rs20) if t.symbol != top_sym] if top_sym else rs20
    loso_exp = round(sum(loso_rs) / len(loso_rs), 4) if loso_rs else 0.0

    best_trade_r = round(max(rs20), 4) if rs20 else 0.0
    best_trade_share = round((best_trade_r / total_r20) * 100, 2) if total_r20 > 0 else 0.0

    loyo = {}
    for yr in sorted(by_year):
        vals = [r for y, vs in by_year.items() if y != yr for r in vs]
        loyo[f"excl_{yr}"] = round(sum(vals) / len(vals), 4) if vals else 0.0

    p_unadj = float(dep.get("p_value", 1.0))
    p_adj = min(1.0, round(p_unadj * family_m, 6))
    bonf_alpha = round(0.05 / family_m, 6)
    ci95 = [float(dep.get("ci95_lower", -1.0)), float(dep.get("ci95_upper", -1.0))]
    n_eff = float(dep.get("n_eff", 0.0))

    failed_gates = []
    if len(capped) < 100:
        failed_gates.append("totalTrades>=100")
    if len(oos20) < 30:
        failed_gates.append("oosTrades>=30")
    if n_eff < 30:
        failed_gates.append("effectiveSampleSize>=30")
    if pf20 < 1.0:
        failed_gates.append("overallPf>=1.0")
    if oos_pf20 < 1.15:
        failed_gates.append("oosPf>=1.15")
    if oos_exp20 <= 0:
        failed_gates.append("oosNetExpectancy>0")
    if dd20 > 20.0:
        failed_gates.append("maxDrawdownPct<=20%")
    if wf_ratio < 0.5:
        failed_gates.append("walkForward>=0.5")
    if pos_syms < max(1, len(by_sym) // 2):
        failed_gates.append("crossSymbolConsistent")
    if ci95[0] <= 0:
        failed_gates.append("clusterCi95Lower>0")
    if p_adj > 0.05:
        failed_gates.append("bonferroniSignificant")

    return {
        "strategyId": spec["strategyId"],
        "parentStrategyId": spec["parentStrategyId"],
        "family": spec["family"],
        "isBaseline": spec["isBaseline"],
        "configHash": cfg_hash(spec),
        "timeframe": spec["timeframe"],
        "hypothesis": spec["hypothesis"],
        "params": spec["params"],
        "prefixInvarianceExactMatch": prefix_ok,
        "rawTrades": len(raw),
        "cappedTrades": len(capped),
        "oosTrades": len(oos20),
        "clusters": int(dep.get("clusters", 0)),
        "effectiveSampleSize": n_eff,
        "grossExpectancyR": ov_gross,
        "netExpectancy20bpsR": ov_exp20,
        "netExpectancy30bpsR": ov_exp30,
        "overallPf20bps": pf20,
        "overallPf30bps": pf30,
        "oosExp20bps": oos_exp20,
        "oosPf20bps": oos_pf20,
        "maxDrawdown20bpsPct": dd20,
        "maxDrawdown30bpsPct": dd30,
        "totalNetR20bps": total_r20,
        "recoveryFactor20bps": rec_factor,
        "clusterCi95": ci95,
        "unadjustedPValue": p_unadj,
        "bonferroniFamilyM": family_m,
        "bonferroniPValue": p_adj,
        "bonferroniAlpha": bonf_alpha,
        "walkForwardPositiveRatio": wf_ratio,
        "positiveSymbols": f"{pos_syms}/{len(by_sym)}",
        "topSymbol": top_sym,
        "topSymbolSharePct": top_sym_share,
        "leaveOneSymbolOutExp20bps": loso_exp,
        "bestTradeSharePct": best_trade_share,
        "leaveOneYearOut20bps": loyo,
        "byYear": {k: {"trades": len(v), "exp20": round(sum(v) / len(v), 4)} for k, v in sorted(by_year.items())},
        "byQuarterCount": len(by_quarter),
        "byRegime": {k: {"trades": len(v), "exp20": round(sum(v) / len(v), 4)} for k, v in sorted(by_reg.items())},
        "longVsShort20bps": {
            "LONG": {"trades": len(longs), "exp20": round(sum(longs) / len(longs), 4) if longs else 0.0},
            "SHORT": {"trades": len(shorts), "exp20": round(sum(shorts) / len(shorts), 4) if shorts else 0.0},
        },
        "worst10TradeSeqR": rolling_min_sum(rs20, 10),
        "worst20TradeSeqR": rolling_min_sum(rs20, 20),
        "maxLosingStreak": max_losing_streak(rs20),
        "avgMaeR": round(sum(maes) / len(maes), 4) if maes else 0.0,
        "avgMfeR": round(sum(mfes) / len(mfes), 4) if mfes else 0.0,
        "avgHoldBars": round(sum(holds) / len(holds), 2) if holds else 0.0,
        "failedGates": failed_gates,
        "qualifiedForOwnerReview": len(failed_gates) == 0,
        "autoApproveAllowed": False,
    }, capped


def compute_portfolio_interaction(capped_by_id: dict[str, list[rb.Trade]]) -> dict[str, Any]:
    # Build daily R series per strategy (UTC date -> sum of net_r_20bps)
    daily_series: dict[str, dict[str, float]] = {}
    all_days: set[str] = set()
    for sid, trades in capped_by_id.items():
        dmap: dict[str, float] = defaultdict(float)
        for t in trades:
            day = datetime.fromtimestamp(t.entry_ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
            dmap[day] += rb.net_r_for_cost(t, 20.0)
            all_days.add(day)
        daily_series[sid] = dmap
    days_sorted = sorted(all_days)
    ids = list(capped_by_id.keys())
    correlations: dict[str, dict[str, float]] = {}
    for a in ids:
        correlations[a] = {}
        va = [daily_series[a].get(d, 0.0) for d in days_sorted]
        ma = sum(va) / len(va) if va else 0.0
        sa = math.sqrt(sum((x - ma) ** 2 for x in va))
        for b in ids:
            vb = [daily_series[b].get(d, 0.0) for d in days_sorted]
            mb = sum(vb) / len(vb) if vb else 0.0
            sb = math.sqrt(sum((y - mb) ** 2 for y in vb))
            if sa == 0 or sb == 0:
                corr = 0.0
            else:
                corr = sum((x - ma) * (y - mb) for x, y in zip(va, vb)) / (sa * sb)
            correlations[a][b] = round(corr, 4)

    # Combined portfolio replay of the 4 parent baselines
    combined_trades = sorted(
        [t for trades in capped_by_id.values() for t in trades],
        key=lambda t: t.entry_ms,
    )
    comb_r = [rb.net_r_for_cost(t, 20.0) for t in combined_trades]
    return {
        "strategiesAnalyzed": ids,
        "dailyRCorrelations": correlations,
        "combinedUnfilteredTrades": len(combined_trades),
        "combinedTotalNetR20bps": round(sum(comb_r), 4),
        "combinedMaxDrawdown20bpsPct": round(rb.max_drawdown_pct(comb_r), 2),
    }


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with open(LOCK_PATH, "w") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX | fcntl.LOCK_NB)
        pre = preflight_check()
        print(f"[preflight] {pre}", flush=True)
        if not pre["ok"]:
            print("Resource preflight failed", file=sys.stderr)
            return 2

        tfs = sorted({v["timeframe"] for v in VARIANTS} | {v["htfTimeframe"] for v in VARIANTS})
        cache: dict[tuple[str, str], list[rb.Bar]] = {}
        for sym in SYMBOLS:
            for tf in tfs:
                cache[(sym, tf)] = rb.load_candles(sym, tf)
        btc_regs = {tf: rb.btc_regime_map(cache[("BTCUSDT", tf)]) for tf in tfs}

        family_counts: dict[str, int] = defaultdict(int)
        for v in VARIANTS:
            family_counts[v["family"]] += 1

        results = []
        baseline_capped: dict[str, list[rb.Trade]] = {}
        for spec in VARIANTS:
            raw: list[rb.Trade] = []
            for sym in SYMBOLS:
                raw.extend(eval_variant_symbol(spec, sym, cache[(sym, spec["timeframe"])], cache[(sym, spec["htfTimeframe"])], btc_regs[spec["timeframe"]]))
            # Prefix invariance on BTCUSDT 70%
            btc_bars = cache[("BTCUSDT", spec["timeframe"])]
            cut = int(len(btc_bars) * 0.70)
            cut_ms = btc_bars[cut - 1].open_ms
            full_btc = eval_variant_symbol(spec, "BTCUSDT", btc_bars, cache[("BTCUSDT", spec["htfTimeframe"])], btc_regs[spec["timeframe"]])
            pref_btc = eval_variant_symbol(spec, "BTCUSDT", btc_bars[:cut], cache[("BTCUSDT", spec["htfTimeframe"])], btc_regs[spec["timeframe"]])
            full_sig = [(t.entry_ms, t.direction, round(t.entry_price, 6)) for t in full_btc if t.entry_ms <= cut_ms]
            pref_sig = [(t.entry_ms, t.direction, round(t.entry_price, 6)) for t in pref_btc if t.entry_ms <= cut_ms]
            prefix_ok = (full_sig == pref_sig)

            summary, capped = summarize_variant(spec, raw, family_counts[spec["family"]], prefix_ok)
            results.append(summary)
            if spec["isBaseline"]:
                baseline_capped[spec["strategyId"]] = capped
            print(
                f"  [{spec['family']}] {spec['strategyId']} ({summary['configHash']}): cap={summary['cappedTrades']} oos={summary['oosTrades']} "
                f"exp20={summary['netExpectancy20bpsR']:+.4f}R oosPF={summary['oosPf20bps']:.3f} dd20={summary['maxDrawdown20bpsPct']}% "
                f"ci={summary['clusterCi95']} bonfP={summary['bonferroniPValue']} failed={summary['failedGates']}",
                flush=True,
            )

        portfolio = compute_portfolio_interaction(baseline_capped)
        payload = {
            "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
            "preflight": pre,
            "tradingExecution": False,
            "autoApproveAllowed": False,
            "totalVariantsEvaluated": len(results),
            "results": results,
            "portfolioInteraction": portfolio,
        }
        tmp = OUT_PATH.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(payload, indent=2) + "\n")
        os.replace(tmp, OUT_PATH)
        print(f"Saved {OUT_PATH}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
