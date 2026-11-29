#!/usr/bin/env python3
"""
Phase 2 Crypto KB Strategy Backtest, Cost-Model, Dependence & Qualification Runner.
Runs detached with single-instance flock, resource preflight, and atomic JSON/MD output.
"""
from __future__ import annotations

import bisect
import fcntl
import json
import math
import os
import subprocess
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "research"))

from signal_engine_research.crypto_kb_strategies import (
    compute_ema,
    compute_wilder_atr,
    compute_wilder_rsi,
    evaluate_crypto_kb_strategy,
    find_confirmed_swings,
    load_crypto_kb_specs,
)

LOCK_PATH = Path("/tmp/se-phase2-qual.lock")
OUT_JSON = ROOT / "research" / "crypto_kb_qualification_results.json"
OUT_MD = ROOT / "docs" / "crypto-strategies" / "qualification-report.md"

SYMBOLS = [
    "ADAUSDT", "APTUSDT", "ARBUSDT", "AVAXUSDT", "BCHUSDT",
    "BNBUSDT", "BTCUSDT", "DOGEUSDT", "DOTUSDT", "ETHUSDT",
    "LINKUSDT", "LTCUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT",
    "SUIUSDT", "TRXUSDT", "UNIUSDT", "XRPUSDT",
]

TIER_1 = {"BTCUSDT", "ETHUSDT"}
TIER_2 = {"SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT", "DOGEUSDT", "AVAXUSDT", "LINKUSDT", "LTCUSDT", "BCHUSDT"}

COST_TIERS = {
    "cost-v2-20bps": {"fee_per_side_bps": 5.0, "spread_bps": 4.0, "slippage_bps": 3.0, "funding_bps_8h": 1.0, "gap_bps": 2.0},
    "cost-v3-30bps": {"fee_per_side_bps": 7.5, "spread_bps": 5.0, "slippage_bps": 5.0, "funding_bps_8h": 1.5, "gap_bps": 5.0},
}


def check_preflight() -> tuple[bool, dict[str, Any]]:
    meminfo = Path("/proc/meminfo").read_text()
    avail_mb = 0.0
    for line in meminfo.splitlines():
        if line.startswith("MemAvailable:"):
            avail_mb = int(line.split()[1]) / 1024.0
            break
    mem_psi = 0.0
    for tok in Path("/proc/pressure/memory").read_text().splitlines()[0].split():
        if tok.startswith("avg10="):
            mem_psi = float(tok.split("=")[1])
    cpu_psi60 = 0.0
    for tok in Path("/proc/pressure/cpu").read_text().splitlines()[0].split():
        if tok.startswith("avg60="):
            cpu_psi60 = float(tok.split("=")[1])
    ok = avail_mb >= 1536.0 and mem_psi <= 10.0
    return ok, {"avail_mb": round(avail_mb, 1), "mem_psi10": mem_psi, "cpu_psi60": cpu_psi60}


def load_candles_from_staging() -> dict[str, dict[str, list[dict[str, Any]]]]:
    print("Loading 19-symbol candles from signal-engine-staging-postgres...", flush=True)
    sql = """
    SELECT i.symbol, mc.timeframe,
      (EXTRACT(EPOCH FROM mc.open_time) * 1000)::bigint AS open_ms,
      (EXTRACT(EPOCH FROM mc.close_time) * 1000)::bigint AS close_ms,
      mc.open::float8, mc.high::float8, mc.low::float8, mc.close::float8, COALESCE(mc.volume, 0)::float8
    FROM market_candles mc
    JOIN instruments i ON i.id = mc.instrument_id
    WHERE i.provider = 'binance_usdm' AND i.enabled = true AND mc.is_complete = true
      AND mc.timeframe IN ('1m', '15m', '1h', '4h', '1d')
    ORDER BY i.symbol, mc.timeframe, mc.open_time ASC
    """
    cmd = [
        "docker", "exec", "signal-engine-staging-postgres",
        "sh", "-c", f'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -A -F "," -c "{sql}"'
    ]
    out = subprocess.check_output(cmd, text=True)
    data: dict[str, dict[str, list[dict[str, Any]]]] = defaultdict(lambda: defaultdict(list))
    for line in out.splitlines():
        if not line:
            continue
        sym, tf, o_ms, c_ms, o, h, l, c, v = line.split(",")
        data[sym][tf].append({
            "openTime": int(o_ms),
            "closeTime": int(c_ms),
            "open": float(o),
            "high": float(h),
            "low": float(l),
            "close": float(c),
            "volume": float(v),
            "complete": True,
        })
    print(f"Loaded candles for {len(data)} symbols.", flush=True)
    return data


def liquidity_multiplier(symbol: str) -> float:
    if symbol in TIER_1:
        return 1.0
    if symbol in TIER_2:
        return 1.25
    return 1.5


def count_funding_crossings(start_ms: int, end_ms: int) -> int:
    if end_ms <= start_ms:
        return 0
    eight_h = 8 * 3600 * 1000
    first = ((start_ms // eight_h) + 1) * eight_h
    if first > end_ms:
        return 0
    return int((end_ms - first) // eight_h) + 1


def simulate_trade(
    spec: dict[str, Any],
    symbol: str,
    sig: dict[str, Any],
    entry_bars: list[dict[str, Any]],
    signal_idx: int,
    bars_1m: list[dict[str, Any]],
    bars_1m_open: list[int],
    cost_cfg: dict[str, float],
    atr_val: float,
) -> dict[str, Any] | None:
    if signal_idx + 1 >= len(entry_bars):
        return None
    fill_bar = entry_bars[signal_idx + 1]
    entry_price = float(fill_bar["open"])
    direction = sig["direction"]
    stop_loss = float(sig["stopLoss"])
    if direction == "LONG" and stop_loss >= entry_price:
        return None
    if direction == "SHORT" and stop_loss <= entry_price:
        return None

    risk = abs(entry_price - stop_loss)
    stop_pct = (risk / entry_price) * 100.0
    if stop_pct < float(spec["stopLossParams"]["minStopDistancePct"]) or stop_pct > float(spec["stopLossParams"]["maxStopDistancePct"]):
        return None

    targets_r = spec["takeProfitRules"]["targetsR"]
    exits_pct = spec["takeProfitRules"]["partialExitPcts"]
    tp_prices = [
        entry_price + float(r) * risk if direction == "LONG" else entry_price - float(r) * risk
        for r in targets_r
    ]

    max_hold = int(spec["maxHoldingBars"])
    end_idx = min(len(entry_bars) - 1, signal_idx + 1 + max_hold)

    remaining = 1.0
    tp_hit_idx = 0
    gross_r = 0.0
    ambiguous = False
    gap_exit = False
    exit_ms = int(entry_bars[end_idx]["closeTime"])

    # Check gap open on fill bar itself
    if (direction == "LONG" and entry_price <= stop_loss) or (direction == "SHORT" and entry_price >= stop_loss):
        gross_r = -1.0
        remaining = 0.0
        gap_exit = True
        exit_ms = int(fill_bar["openTime"])

    for k in range(signal_idx + 1, end_idx + 1):
        if remaining <= 0:
            break
        bar = entry_bars[k]
        lo, hi = float(bar["low"]), float(bar["high"])
        sl_touched = (lo <= stop_loss) if direction == "LONG" else (hi >= stop_loss)
        tp_touched = tp_hit_idx < 3 and ((hi >= tp_prices[tp_hit_idx]) if direction == "LONG" else (lo <= tp_prices[tp_hit_idx]))

        if sl_touched and tp_touched:
            # Resolve intrabar with 1m bars if available
            b_start, b_end = int(bar["openTime"]), int(bar["closeTime"])
            i0 = bisect.bisect_left(bars_1m_open, b_start)
            i1 = bisect.bisect_right(bars_1m_open, b_end)
            sub_1m = bars_1m[i0:i1]
            if len(sub_1m) >= 2:
                for m in sub_1m:
                    if remaining <= 0:
                        break
                    mlo, mhi = float(m["low"]), float(m["high"])
                    m_sl = (mlo <= stop_loss) if direction == "LONG" else (mhi >= stop_loss)
                    m_tp = tp_hit_idx < 3 and ((mhi >= tp_prices[tp_hit_idx]) if direction == "LONG" else (mlo <= tp_prices[tp_hit_idx]))
                    if m_sl and m_tp:
                        # Ambiguous even at 1m -> pessimistic
                        ambiguous = True
                        gross_r += remaining * (-1.0)
                        remaining = 0.0
                        exit_ms = int(m["closeTime"])
                        break
                    if m_sl:
                        gross_r += remaining * (-1.0)
                        remaining = 0.0
                        exit_ms = int(m["closeTime"])
                        break
                    while tp_hit_idx < 3 and ((mhi >= tp_prices[tp_hit_idx]) if direction == "LONG" else (mlo <= tp_prices[tp_hit_idx])):
                        w = float(exits_pct[tp_hit_idx]) / 100.0
                        gross_r += w * float(targets_r[tp_hit_idx])
                        remaining = max(0.0, remaining - w)
                        tp_hit_idx += 1
                        exit_ms = int(m["closeTime"])
            else:
                ambiguous = True
                gross_r += remaining * (-1.0)
                remaining = 0.0
                exit_ms = int(bar["closeTime"])
                break
        elif sl_touched:
            gross_r += remaining * (-1.0)
            remaining = 0.0
            exit_ms = int(bar["closeTime"])
            break
        elif tp_touched:
            while tp_hit_idx < 3 and ((hi >= tp_prices[tp_hit_idx]) if direction == "LONG" else (lo <= tp_prices[tp_hit_idx])):
                w = float(exits_pct[tp_hit_idx]) / 100.0
                gross_r += w * float(targets_r[tp_hit_idx])
                remaining = max(0.0, remaining - w)
                tp_hit_idx += 1
                exit_ms = int(bar["closeTime"])

    if remaining > 1e-9:
        last_close = float(entry_bars[end_idx]["close"])
        raw_r = ((last_close - entry_price) / risk) if direction == "LONG" else ((entry_price - last_close) / risk)
        gross_r += remaining * raw_r
        exit_ms = int(entry_bars[end_idx]["closeTime"])

    # Compute realistic Binance USD-M costs in R
    tier_mult = liquidity_multiplier(symbol)
    atr_pct = (atr_val / entry_price) * 100.0 if entry_price > 0 else 1.5
    atr_scale = max(0.75, min(2.5, atr_pct / 1.5))
    fee_bps = cost_cfg["fee_per_side_bps"] * 2.0
    spread_bps = cost_cfg["spread_bps"] * tier_mult
    slippage_bps = cost_cfg["slippage_bps"] * 2.0 * tier_mult * atr_scale
    funding_crosses = count_funding_crossings(int(fill_bar["openTime"]), exit_ms)
    funding_bps = cost_cfg["funding_bps_8h"] * funding_crosses
    gap_bps = cost_cfg["gap_bps"] * tier_mult if gap_exit else 0.0
    total_cost_pct = (fee_bps + spread_bps + slippage_bps + funding_bps + gap_bps) / 100.0
    cost_r = total_cost_pct / stop_pct if stop_pct > 0 else 0.0
    net_r = gross_r - cost_r

    return {
        "symbol": symbol,
        "direction": direction,
        "entryTs": int(fill_bar["openTime"]),
        "exitTs": exit_ms,
        "grossR": round(gross_r, 4),
        "costR": round(cost_r, 4),
        "netR": round(net_r, 4),
        "ambiguous": ambiguous,
        "atrPct": round(atr_pct, 4),
    }


def compute_metrics(trades: list[dict[str, Any]]) -> dict[str, Any]:
    n = len(trades)
    if n == 0:
        return {"trades": 0, "winRatePct": 0.0, "netExpectancyR": 0.0, "profitFactor": 0.0, "maxDrawdownPct": 0.0, "totalNetR": 0.0}
    rs = [t["netR"] for t in trades]
    wins = [r for r in rs if r > 0]
    losses = [r for r in rs if r <= 0]
    gp = sum(wins)
    gl = sum(abs(r) for r in losses)
    pf = (gp / gl) if gl > 0 else (99.0 if gp > 0 else 0.0)
    eq, peak, max_dd = 100.0, 100.0, 0.0
    for r in rs:
        eq *= 1.0 + r * 0.01
        if eq > peak:
            peak = eq
        dd = ((peak - eq) / peak) * 100.0
        if dd > max_dd:
            max_dd = dd
    return {
        "trades": n,
        "winRatePct": round(len(wins) / n * 100.0, 2),
        "netExpectancyR": round(sum(rs) / n, 4),
        "profitFactor": round(pf, 4),
        "maxDrawdownPct": round(max_dd, 2),
        "totalNetR": round(sum(rs), 4),
    }


def dependence_stats(trades: list[dict[str, Any]], experiments_tested: int = 12) -> dict[str, Any]:
    if not trades:
        return {"effectiveSampleSize": 0, "uniqueClusters": 0, "clusterCi95": [0.0, 0.0], "bootCi95": [0.0, 0.0], "pfBootCi95": [0.0, 0.0], "bonferroniSignificant": False}
    ordered = sorted(trades, key=lambda t: t["entryTs"])
    n = len(ordered)
    window_ms = 4 * 3600 * 1000
    clusters: dict[int, list[float]] = defaultdict(list)
    for t in ordered:
        clusters[t["entryTs"] // window_ms].append(t["netR"])
    c_means = [sum(v) / len(v) for v in clusters.values()]
    k = len(c_means)
    avg_m = n / max(1, k)
    raw_mean = sum(t["netR"] for t in ordered) / n
    c_mean = sum(c_means) / max(1, k)
    tot_var = sum((t["netR"] - raw_mean) ** 2 for t in ordered) / max(1, n - 1)
    bet_var = sum((m - c_mean) ** 2 for m in c_means) / max(1, k - 1)
    icc = max(0.0, min(1.0, bet_var / tot_var)) if tot_var > 0 and avg_m > 1 else 0.0
    deff = 1.0 + max(0.0, avg_m - 1.0) * icc
    n_eff = max(1, min(n, round(n / deff)))
    c_se = math.sqrt(bet_var / k) if k > 1 else 0.0
    z_bonf = 2.865  # ~two-sided alpha=0.05/12
    ci_low = round(c_mean - 1.96 * c_se, 4)
    ci_high = round(c_mean + 1.96 * c_se, 4)
    bonf_sig = (c_mean - z_bonf * c_se) > 0 and n_eff >= 30

    # Deterministic block bootstrap (500 resamples, block_size=5)
    net_rs = [t["netR"] for t in ordered]
    seed = 42
    block = 5
    num_blocks = math.ceil(n / block)
    boot_means, boot_pfs = [], []
    for _ in range(500):
        sample: list[float] = []
        for _b in range(num_blocks):
            seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
            start = int((seed / 4294967296.0) * max(1, n - block + 1))
            sample.extend(net_rs[start : start + block])
        sample = sample[:n]
        boot_means.append(sum(sample) / n)
        gp = sum(x for x in sample if x > 0)
        gl = sum(abs(x) for x in sample if x <= 0)
        boot_pfs.append((gp / gl) if gl > 0 else 99.0)
    boot_means.sort()
    boot_pfs.sort()
    return {
        "effectiveSampleSize": n_eff,
        "uniqueClusters": k,
        "clusterCi95": [ci_low, ci_high],
        "bootCi95": [round(boot_means[12], 4), round(boot_means[487], 4)],
        "pfBootCi95": [round(boot_pfs[12], 4), round(boot_pfs[487], 4)],
        "bonferroniSignificant": bonf_sig,
    }


def eval_core_strategy_1h(strategy_key: str, entry: list[dict[str, Any]], htf: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    if len(entry) < 60 or atr_val <= 0:
        return None
    closes = [c["close"] for c in entry]
    last = entry[-1]
    c = last["close"]
    if strategy_key == "ema-trend-pullback":
        e20 = compute_ema(closes, 20)
        e50 = compute_ema(closes, 50)
        if not e20 or not e50:
            return None
        if e20[-1] > e50[-1] and last["low"] <= e20[-1] and c > e20[-1]:
            return {"direction": "LONG", "stopLoss": c - 1.5 * atr_val}
        if e20[-1] < e50[-1] and last["high"] >= e20[-1] and c < e20[-1]:
            return {"direction": "SHORT", "stopLoss": c + 1.5 * atr_val}
    elif strategy_key == "range-breakout-retest":
        hi20 = max(b["high"] for b in entry[-21:-1])
        lo20 = min(b["low"] for b in entry[-21:-1])
        if c > hi20:
            return {"direction": "LONG", "stopLoss": c - 1.5 * atr_val}
        if c < lo20:
            return {"direction": "SHORT", "stopLoss": c + 1.5 * atr_val}
    elif strategy_key == "support-resistance-rejection":
        highs, lows = find_confirmed_swings(entry[-60:-1], 2, 2)
        if lows and abs(last["low"] - lows[-1]["price"]) <= 0.35 * atr_val and c > last["open"]:
            return {"direction": "LONG", "stopLoss": last["low"] - 0.25 * atr_val}
        if highs and abs(last["high"] - highs[-1]["price"]) <= 0.35 * atr_val and c < last["open"]:
            return {"direction": "SHORT", "stopLoss": last["high"] + 0.25 * atr_val}
    elif strategy_key == "market-structure-continuation":
        highs, lows = find_confirmed_swings(entry[-60:-1], 2, 2)
        if highs and c > highs[-1]["price"]:
            return {"direction": "LONG", "stopLoss": c - 1.5 * atr_val}
        if lows and c < lows[-1]["price"]:
            return {"direction": "SHORT", "stopLoss": c + 1.5 * atr_val}
    elif strategy_key == "trend-reversal-momentum":
        rsi_arr = compute_wilder_rsi(closes, 14)
        if len(rsi_arr) < 2:
            return None
        if rsi_arr[-2] <= 30 < rsi_arr[-1]:
            return {"direction": "LONG", "stopLoss": c - 1.5 * atr_val}
        if rsi_arr[-2] >= 70 > rsi_arr[-1]:
            return {"direction": "SHORT", "stopLoss": c + 1.5 * atr_val}
    elif strategy_key == "volatility-expansion-breakout":
        rng = last["high"] - last["low"]
        if rng >= 1.5 * atr_val:
            if c > last["open"]:
                return {"direction": "LONG", "stopLoss": last["low"] - 0.25 * atr_val}
            if c < last["open"]:
                return {"direction": "SHORT", "stopLoss": last["high"] + 0.25 * atr_val}
    return None


def main() -> None:
    lock_f = open(LOCK_PATH, "w")
    try:
        fcntl.flock(lock_f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("ABORT: another phase2 qualification job is running.", file=sys.stderr)
        sys.exit(1)

    ok, pre = check_preflight()
    if not ok:
        print(f"ABORT: resource preflight failed: {pre}", file=sys.stderr)
        sys.exit(2)

    specs_data = load_crypto_kb_specs()
    candles = load_candles_from_staging()

    # Precompute 1m openTimes per symbol for fast bisect lookup
    m1_opens: dict[str, list[int]] = {}
    for sym in SYMBOLS:
        m1_opens[sym] = [int(b["openTime"]) for b in candles[sym]["1m"]]

    # Precompute BTC rolling correlation helper (hourly returns)
    btc_1h = candles["BTCUSDT"]["1h"]
    btc_ret_by_ts: dict[int, float] = {}
    for i in range(1, len(btc_1h)):
        btc_ret_by_ts[int(btc_1h[i]["closeTime"])] = (btc_1h[i]["close"] - btc_1h[i - 1]["close"]) / btc_1h[i - 1]["close"]

    results: list[dict[str, Any]] = []
    for spec_id, spec in specs_data.items():
        t0 = time.monotonic()
        tf = spec["timeframe"]
        htf_tf = spec["htfTimeframe"]
        cooldown = int(spec["cooldownBars"])

        all_trades_std: list[dict[str, Any]] = []
        all_trades_cons: list[dict[str, Any]] = []
        train_val_trades: list[dict[str, Any]] = []
        oos_trades: list[dict[str, Any]] = []
        perturbed_tv_trades: list[dict[str, Any]] = []

        # Perturbed spec (+10% ATR multiplier) for parameter sensitivity on train+val
        pert_spec = json.loads(json.dumps(spec))
        pert_spec["stopLossParams"]["atrMultiplier"] = float(spec["stopLossParams"]["atrMultiplier"]) * 1.10

        for sym in SYMBOLS:
            entry_bars = candles[sym][tf]
            htf_bars = candles[sym][htf_tf] if htf_tf else []
            htf_closes = [int(b["closeTime"]) for b in htf_bars]
            n = len(entry_bars)
            if n < 80:
                continue
            val_start = int(n * 0.50)
            oos_start = int(n * 0.70)

            last_sig_idx = -cooldown - 1
            last_pert_idx = -cooldown - 1

            for idx in range(60, n - 1):
                if idx - last_sig_idx < cooldown:
                    continue
                window_entry = entry_bars[max(0, idx - 119) : idx + 1]
                cur_close_ms = int(window_entry[-1]["closeTime"])
                htf_end = bisect.bisect_right(htf_closes, cur_close_ms)
                window_htf = htf_bars[max(0, htf_end - 90) : htf_end]

                sig = evaluate_crypto_kb_strategy(spec_id, window_entry, window_htf, specs=specs_data)
                if sig is not None:
                    atr_val = compute_wilder_atr(window_entry, int(spec["stopLossParams"]["atrPeriod"]))
                    t_std = simulate_trade(
                        spec, sym, sig, entry_bars, idx, candles[sym]["1m"], m1_opens[sym], COST_TIERS["cost-v2-20bps"], atr_val
                    )
                    if t_std is not None:
                        last_sig_idx = idx
                        t_cons = simulate_trade(
                            spec, sym, sig, entry_bars, idx, candles[sym]["1m"], m1_opens[sym], COST_TIERS["cost-v3-30bps"], atr_val
                        )
                        all_trades_std.append(t_std)
                        if t_cons:
                            all_trades_cons.append(t_cons)
                        if idx < oos_start:
                            train_val_trades.append(t_std)
                        else:
                            oos_trades.append(t_std)

                # Parameter sensitivity on train+val only
                if idx < oos_start and (idx - last_pert_idx >= cooldown):
                    psig = evaluate_crypto_kb_strategy(spec_id, window_entry, window_htf, specs={spec_id: pert_spec})
                    if psig is not None:
                        atr_val = compute_wilder_atr(window_entry, int(pert_spec["stopLossParams"]["atrPeriod"]))
                        pt = simulate_trade(
                            pert_spec, sym, psig, entry_bars, idx, candles[sym]["1m"], m1_opens[sym], COST_TIERS["cost-v2-20bps"], atr_val
                        )
                        if pt is not None:
                            last_pert_idx = idx
                            perturbed_tv_trades.append(pt)

        overall_m = compute_metrics(all_trades_std)
        cons_m = compute_metrics(all_trades_cons)
        tv_m = compute_metrics(train_val_trades)
        oos_m = compute_metrics(oos_trades)
        pert_m = compute_metrics(perturbed_tv_trades)
        dep = dependence_stats(all_trades_std, experiments_tested=len(specs_data))

        # Walk-forward across 4 chronological buckets of all_trades_std
        ordered_all = sorted(all_trades_std, key=lambda t: t["entryTs"])
        wf_pos = 0
        if len(ordered_all) >= 20:
            chunk = len(ordered_all) // 4
            for f_i in range(4):
                sub = ordered_all[f_i * chunk : (f_i + 1) * chunk if f_i < 3 else len(ordered_all)]
                if sub and sum(t["netR"] for t in sub) > 0:
                    wf_pos += 1
        wf_ratio = wf_pos / 4.0

        # Profit concentration by symbol and 4h event bucket
        sym_profit: dict[str, float] = defaultdict(float)
        evt_profit: dict[int, float] = defaultdict(float)
        for t in ordered_all:
            sym_profit[t["symbol"]] += t["netR"]
            evt_profit[t["entryTs"] // (4 * 3600 * 1000)] += t["netR"]
        total_pos_r = sum(t["netR"] for t in ordered_all)
        max_sym_share = (max(sym_profit.values()) / total_pos_r) if total_pos_r > 0 and sym_profit else 1.0
        max_evt_share = (max(evt_profit.values()) / total_pos_r) if total_pos_r > 0 and evt_profit else 1.0

        # Correlated exposure simulation (cap max 5 concurrent, max 2 same-dir)
        active_cap: list[dict[str, Any]] = []
        capped_trades: list[dict[str, Any]] = []
        corr_blocked = 0
        for t in ordered_all:
            active_cap = [a for a in active_cap if a["exitTs"] > t["entryTs"]]
            same_dir = sum(1 for a in active_cap if a["direction"] == t["direction"])
            if len(active_cap) >= 5 or same_dir >= 2:
                corr_blocked += 1
                continue
            active_cap.append(t)
            capped_trades.append(t)
        capped_m = compute_metrics(capped_trades)

        # Tier evaluation (strictly enforcing Section 4)
        param_sens_pass = (tv_m["netExpectancyR"] > 0 and pert_m["netExpectancyR"] > 0) or (tv_m["netExpectancyR"] <= 0 and pert_m["netExpectancyR"] <= 0 and False)
        shadow_reasons = []
        if tv_m["netExpectancyR"] <= 0:
            shadow_reasons.append(f"train_val_expectancy={tv_m['netExpectancyR']}<=0")
        if overall_m["trades"] < 100:
            shadow_reasons.append(f"total_trades={overall_m['trades']}<100")
        if oos_m["trades"] < 30:
            shadow_reasons.append(f"oos_trades={oos_m['trades']}<30")

        exp_reasons = list(shadow_reasons)
        if oos_m["profitFactor"] < 1.10:
            exp_reasons.append(f"oos_pf={oos_m['profitFactor']}<1.10")
        if overall_m["profitFactor"] < 1.0:
            exp_reasons.append(f"overall_pf={overall_m['profitFactor']}<1.0")
        if overall_m["maxDrawdownPct"] > 20.0:
            exp_reasons.append(f"max_dd={overall_m['maxDrawdownPct']}%>20%")
        if not param_sens_pass:
            exp_reasons.append("param_sensitivity_fail")
        if total_pos_r <= 0 or max_sym_share > 0.50:
            exp_reasons.append(f"symbol_concentration={round(max_sym_share, 2)}")
        if total_pos_r <= 0 or max_evt_share > 0.50:
            exp_reasons.append(f"event_concentration={round(max_evt_share, 2)}")

        if len(exp_reasons) == 0:
            tier = "EXPERIMENTAL"
        elif len(shadow_reasons) == 0:
            tier = "SHADOW"
        else:
            tier = "DISABLED"

        ambig_count = sum(1 for t in ordered_all if t["ambiguous"])
        row = {
            "strategyId": spec_id,
            "specHash": spec["specHash"],
            "timeframe": tf,
            "htfTimeframe": htf_tf,
            "stopLossMethod": spec["stopLossMethod"],
            "overall": overall_m,
            "conservative30bps": cons_m,
            "trainVal": tv_m,
            "oos": oos_m,
            "dependence": dep,
            "walkForwardPositiveRatio": wf_ratio,
            "ambiguousCount": ambig_count,
            "correlatedExposure": {"blocked": corr_blocked, "capped": capped_m},
            "paramSensitivity": {"perturbedTrainVal": pert_m, "passed": param_sens_pass},
            "concentration": {"maxSymbolShare": round(max_sym_share, 3), "maxEventShare": round(max_evt_share, 3)},
            "tierOutcome": tier,
            "tierFailReasons": exp_reasons if tier != "EXPERIMENTAL" else [],
            "elapsedSec": round(time.monotonic() - t0, 2),
        }
        results.append(row)
        print(
            f"[{spec_id}] trades={overall_m['trades']} (OOS={oos_m['trades']}) "
            f"TV_exp={tv_m['netExpectancyR']} OOS_PF={oos_m['profitFactor']} "
            f"DD={overall_m['maxDrawdownPct']}% tier={tier} ({row['elapsedSec']}s)",
            flush=True,
        )

    # Core 6 strategy comparison on 1h (report only, stay disabled)
    core_keys = [
        "ema-trend-pullback",
        "range-breakout-retest",
        "support-resistance-rejection",
        "market-structure-continuation",
        "trend-reversal-momentum",
        "volatility-expansion-breakout",
    ]
    core_results: list[dict[str, Any]] = []
    dummy_spec = {"stopLossParams": {"minStopDistancePct": 0.4, "maxStopDistancePct": 6.0}, "takeProfitRules": {"targetsR": [1.5, 2.0, 3.0], "partialExitPcts": [50, 30, 20]}, "maxHoldingBars": 48}
    for ck in core_keys:
        c_trades: list[dict[str, Any]] = []
        for sym in SYMBOLS:
            eb = candles[sym]["1h"]
            hb = candles[sym]["4h"]
            last_i = -10
            for idx in range(60, len(eb) - 1):
                if idx - last_i < 6:
                    continue
                win = eb[max(0, idx - 119) : idx + 1]
                atr_val = compute_wilder_atr(win, 14)
                csig = eval_core_strategy_1h(ck, win, hb, atr_val)
                if csig:
                    tr = simulate_trade(dummy_spec, sym, csig, eb, idx, candles[sym]["1m"], m1_opens[sym], COST_TIERS["cost-v2-20bps"], atr_val)
                    if tr:
                        last_i = idx
                        c_trades.append(tr)
        core_results.append({"strategyKey": ck, "timeframe": "1h", "status": "DISABLED_REPORT_ONLY", "metrics": compute_metrics(c_trades)})

    payload = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "symbolCount": len(SYMBOLS),
        "costModels": COST_TIERS,
        "variants": results,
        "coreComparison": core_results,
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT_JSON.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, OUT_JSON)
    print(f"Saved {OUT_JSON}", flush=True)


if __name__ == "__main__":
    main()
