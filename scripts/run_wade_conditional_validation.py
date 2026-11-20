#!/usr/bin/env python3
"""Conditional Strategy Research & Market-Regime Validation for WADE-SWEEP-BMS (H5 & Hypotheses A-E)."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
import sys
from collections import defaultdict
from dataclasses import replace
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any, Callable

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "research"))

from signal_engine_research.backtest import (
    BACKTEST_ENGINE_VERSION,
    Bar,
    Setup,
    Trade,
    breakdowns,
    chronological_split,
    purged_walk_forward_portfolio,
    simulate,
    summarize,
)
from signal_engine_research.data_integrity import classify_bar_regimes
from signal_engine_research.hypotheses import get_hypothesis
from signal_engine_research.job_runner import ResumableExperiment, atomic_write_json, compute_config_hash
from signal_engine_research.models import COST_MODEL_VERSION, COST_SCENARIOS, CostModel
from signal_engine_research.strategies import _atr_series, _ema_aligned, generate_setups

EXPECTED_DATASET_SHA256 = "f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c"
EXPECTED_CANDLE_COUNT = 42465


def _f(v: object) -> float:
    if v == "Infinity":
        return 999.0
    try:
        return float(v)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return 0.0


def _session_bucket(ts_ms: int) -> str:
    h = datetime.fromtimestamp(ts_ms / 1000, tz=timezone.utc).hour
    if 0 <= h < 8:
        return "00-08_UTC_Asia"
    if 8 <= h < 17:
        return "08-17_UTC_London_NY_Open"
    return "17-24_UTC_NY_Late"


def _wilson_ci(wins: int, n: int, z: float = 1.96) -> tuple[float, float]:
    if n <= 0:
        return (0.0, 0.0)
    p = wins / n
    denom = 1.0 + z * z / n
    center = (p + z * z / (2.0 * n)) / denom
    margin = (z * math.sqrt((p * (1.0 - p) + z * z / (4.0 * n)) / n)) / denom
    return (round(max(0.0, center - margin), 4), round(min(1.0, center + margin), 4))


def _bootstrap_mean_ci(values: list[float], n_boot: int = 2000, seed: int = 42) -> tuple[float, float]:
    if not values:
        return (0.0, 0.0)
    if len(values) == 1:
        return (round(values[0], 6), round(values[0], 6))
    rng = random.Random(seed)
    n = len(values)
    means = sorted(sum(values[rng.randrange(n)] for _ in range(n)) / n for _ in range(n_boot))
    lo = means[int(0.025 * n_boot)]
    hi = means[min(n_boot - 1, int(0.975 * n_boot))]
    return (round(lo, 6), round(hi, 6))


def _compact_summary(s: dict[str, Any]) -> dict[str, Any]:
    ps = s["position_sized"]
    un = s["unsized"]
    ru = s["risk_units"]
    diag = s["portfolio_diagnostics"]
    return {
        "trades": s["trades"],
        "winning_trades": s["winning_trades"],
        "losing_trades": s["losing_trades"],
        "break_even_trades": s["break_even_trades"],
        "win_rate": round(_f(s["win_rate"]), 4),
        "unsized": {
            "pf": round(_f(un["profit_factor"]), 4),
            "net_exp": round(_f(un["net_expectancy"]), 6),
            "net_return": round(_f(un["net_return"]), 4),
            "max_dd": round(_f(un["max_drawdown"]), 4),
            "sharpe": round(_f(un["sharpe_ratio"]), 4),
            "sortino": round(_f(un["sortino_ratio"]), 4),
        },
        "position_sized": {
            "pf": round(_f(ps["profit_factor"]), 4),
            "net_exp": round(_f(ps["net_expectancy"]), 6),
            "gross_exp": round(_f(ps["gross_expectancy"]), 6),
            "net_pnl_sum": round(_f(ps["net_pnl_sum"]), 6),
            "compounded_return": round(_f(ps["compounded_return"]), 4),
            "max_dd": round(_f(ps["max_drawdown"]), 4),
            "dd_duration_hours": round(_f(ps["drawdown_duration_hours"]), 2),
            "recovery_duration_hours": round(_f(ps["recovery_duration_hours"]), 2),
            "sharpe": round(_f(ps["sharpe_ratio"]), 4),
            "sortino": round(_f(ps["sortino_ratio"]), 4),
        },
        "risk_units": {
            "average_r": round(_f(ru["average_r"]), 4),
            "cumulative_r": round(_f(ru["cumulative_r"]), 4),
            "r_pf": round(_f(ru["r_profit_factor"]), 4),
        },
        "portfolio_diagnostics": {
            "avg_risk_fraction": round(_f(diag["avg_risk_fraction"]), 6),
            "max_concurrent_positions": diag["max_concurrent_positions"],
            "avg_concurrent_positions": round(_f(diag["avg_concurrent_positions"]), 3),
            "max_same_direction_exposure": diag["max_same_direction_exposure"],
            "max_aggregate_open_risk": round(_f(diag["max_aggregate_open_risk"]), 4),
            "max_symbol_concurrent": diag["max_symbol_concurrent"],
            "symbol_concentration": diag["symbol_concentration"],
        },
        "consec_losses": s["consecutive_losses"],
    }


def _subgroup_metrics(trades: list[Trade], oos_trades: list[Trade] | None = None) -> dict[str, Any]:
    s = summarize(trades)
    res: dict[str, Any] = {
        "trades": s["trades"],
        "win_rate": round(_f(s["win_rate"]), 4),
        "sized_net_exp": round(_f(s["position_sized"]["net_expectancy"]), 6),
        "sized_pf": round(_f(s["position_sized"]["profit_factor"]), 4),
        "sized_comp_ret": round(_f(s["position_sized"]["compounded_return"]), 4),
        "sized_max_dd": round(_f(s["position_sized"]["max_drawdown"]), 4),
        "unsized_pf": round(_f(s["unsized"]["profit_factor"]), 4),
        "cum_r": round(_f(s["risk_units"]["cumulative_r"]), 4),
        "consec_losses": s["consecutive_losses"],
    }
    if oos_trades is not None:
        os_ = summarize(oos_trades)
        res["oos"] = {
            "trades": os_["trades"],
            "win_rate": round(_f(os_["win_rate"]), 4),
            "sized_net_exp": round(_f(os_["position_sized"]["net_expectancy"]), 6),
            "sized_pf": round(_f(os_["position_sized"]["profit_factor"]), 4),
            "sized_comp_ret": round(_f(os_["position_sized"]["compounded_return"]), 4),
            "sized_max_dd": round(_f(os_["position_sized"]["max_drawdown"]), 4),
        }
    return res


def _build_datasets(candles_path: Path) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    raw_bytes = candles_path.read_bytes()
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    if sha256 != EXPECTED_DATASET_SHA256:
        raise ValueError(f"Dataset SHA-256 mismatch: {sha256} != {EXPECTED_DATASET_SHA256}")
    raw = json.loads(raw_bytes.decode("utf-8"))
    if len(raw) != EXPECTED_CANDLE_COUNT:
        raise ValueError(f"Candle count mismatch: {len(raw)} != {EXPECTED_CANDLE_COUNT}")

    by_pair: dict[tuple[str, str], list[Bar]] = {}
    for row in raw:
        by_pair.setdefault((row["symbol"], row["timeframe"]), []).append(
            Bar(
                timestamp=int(row["open_ms"]),
                close_timestamp=int(row["close_ms"]),
                open=Decimal(str(row["open"])),
                high=Decimal(str(row["high"])),
                low=Decimal(str(row["low"])),
                close=Decimal(str(row["close"])),
                volume=Decimal(str(row["volume"] or "0")),
                complete=True,
            )
        )

    all_ts = [int(r["open_ms"]) for r in raw]
    meta = {
        "path": str(candles_path),
        "sha256": sha256,
        "total_candles": len(raw),
        "symbols": sorted({r["symbol"] for r in raw}),
        "timeframes": sorted({r["timeframe"] for r in raw}),
        "start_utc": datetime.fromtimestamp(min(all_ts) / 1000, tz=timezone.utc).isoformat(),
        "end_utc": datetime.fromtimestamp(max(all_ts) / 1000, tz=timezone.utc).isoformat(),
    }

    datasets: list[dict[str, Any]] = []
    for (sym, tf), bars in sorted(by_pair.items()):
        if tf not in ("15m", "1h", "4h"):
            continue
        trend_tf = "4h" if tf in ("15m", "1h") else "1d"
        trend_bars = by_pair.get((sym, trend_tf), bars)
        regimes = classify_bar_regimes(bars)
        atrs = _atr_series(bars, 14)
        bar_idx = {b.timestamp: i for i, b in enumerate(bars)}
        vols = [float(b.volume) for b in bars]
        vol_sma20: list[float | None] = []
        for i in range(len(vols)):
            if i < 19:
                vol_sma20.append(None)
            else:
                vol_sma20.append(sum(vols[i - 19 : i + 1]) / 20.0)
        trend_closes = [float(b.close) for b in trend_bars]
        trend_close_ts = [b.close_timestamp for b in trend_bars]
        ema20_t = _ema_aligned(trend_closes, 20)
        ema50_t = _ema_aligned(trend_closes, 50)
        datasets.append(
            {
                "symbol": sym,
                "timeframe": tf,
                "bars": bars,
                "trend_bars": trend_bars,
                "regimes": regimes,
                "ctx": {
                    "bars": bars,
                    "bar_idx": bar_idx,
                    "atrs": atrs,
                    "vol_sma20": vol_sma20,
                    "trend_close_ts": trend_close_ts,
                    "ema20_t": ema20_t,
                    "ema50_t": ema50_t,
                },
            }
        )
    return meta, datasets


class SetupCache:
    """Cache raw generated setups per (params_key, symbol, timeframe) to avoid redundant recomputation."""

    def __init__(self, strategy_key: str, datasets: list[dict[str, Any]]) -> None:
        self.strategy_key = strategy_key
        self.datasets = datasets
        self._cache: dict[str, list[list[Setup]]] = {}

    def get(self, params: dict[str, Any]) -> list[list[Setup]]:
        key = json.dumps(params, sort_keys=True)
        if key not in self._cache:
            self._cache[key] = [
                generate_setups(
                    self.strategy_key,
                    ds["bars"],
                    ds["trend_bars"],
                    params,
                    timeframe=ds["timeframe"],
                )
                for ds in self.datasets
            ]
        return self._cache[key]


def _htf_aligned(signal_time: int, direction: str, ctx: dict[str, Any]) -> bool:
    i = ctx["bar_idx"][signal_time]
    sig_close_ms = ctx["bars"][i].close_timestamp
    t_idx = -1
    for k, ct in enumerate(ctx["trend_close_ts"]):
        if ct <= sig_close_ms:
            t_idx = k
        else:
            break
    if t_idx < 50:
        return False
    e20 = ctx["ema20_t"][t_idx]
    e50 = ctx["ema50_t"][t_idx]
    if e20 is None or e50 is None:
        return False
    return (e20 > e50) if direction == "long" else (e20 < e50)


def run_conditional_experiment(
    exp_id: str,
    hyp_id: str,
    cfg_ver: str,
    filter_desc: str,
    datasets: list[dict[str, Any]],
    cache: SetupCache,
    setup_filter_fn: Callable[[Setup, dict[str, Any]], bool] | None = None,
    trade_post_fn: Callable[[list[Trade]], list[Trade]] | None = None,
) -> tuple[dict[str, Any], list[Trade], list[Trade]]:
    spec = get_hypothesis("WADE-SWEEP-BMS")
    costs = COST_SCENARIOS["base"]
    cfg_payload = {
        "experiment_id": exp_id,
        "hypothesis_id": hyp_id,
        "config_version": cfg_ver,
        "filter_desc": filter_desc,
        "default_params": spec.default_params,
        "engine_version": BACKTEST_ENGINE_VERSION,
        "cost_model_version": COST_MODEL_VERSION,
    }
    cfg_hash = compute_config_hash(cfg_payload)

    def build(params: dict[str, Any], split_mode: str = "all", cost_model: CostModel = costs):
        raw_trades: list[Trade] = []
        streams: list[tuple[list[Bar], list[Setup]]] = []
        cached_setups = cache.get(params)
        for ds, raw_setups in zip(datasets, cached_setups):
            sym, tf = ds["symbol"], ds["timeframe"]
            bars = ds["bars"]
            regimes = ds["regimes"]
            ctx = ds["ctx"]
            filtered: list[Setup] = []
            for s in raw_setups:
                s_tag = replace(s, symbol=sym, timeframe=tf, regime=regimes.get(s.signal_time, "unknown"))
                if setup_filter_fn is not None and not setup_filter_fn(s_tag, ctx):
                    continue
                filtered.append(s_tag)
            if split_mode == "all":
                raw_trades.extend(simulate(bars, filtered, cost_model))
                streams.append((bars, filtered))
            else:
                train_b, val_b, oos_b = chronological_split(bars)
                seg = {"train": train_b, "val": val_b, "oos": oos_b}[split_mode]
                ts = {b.timestamp for b in seg}
                raw_trades.extend(simulate(seg, [s for s in filtered if s.signal_time in ts], cost_model))
        if trade_post_fn is not None:
            raw_trades = trade_post_fn(raw_trades)
        return raw_trades, streams

    all_trades, all_streams = build(spec.default_params, "all", costs)
    train_trades, _ = build(spec.default_params, "train", costs)
    val_trades, _ = build(spec.default_params, "val", costs)
    oos_trades, _ = build(spec.default_params, "oos", costs)

    wf_folds = purged_walk_forward_portfolio(
        all_streams,
        costs,
        folds=4,
        purge_bars=5,
        embargo_bars=5,
        trade_post_fn=trade_post_fn,
    )

    ov_s = summarize(all_trades)
    tr_s = summarize(train_trades)
    va_s = summarize(val_trades)
    oo_s = summarize(oos_trades)

    cost_sens = {}
    for cname, cmodel in COST_SCENARIOS.items():
        ct, _ = build(spec.default_params, "all", cmodel)
        cs = summarize(ct)
        cost_sens[cname] = {
            "trades": cs["trades"],
            "sized_pf": round(_f(cs["position_sized"]["profit_factor"]), 4),
            "sized_net_exp": round(_f(cs["position_sized"]["net_expectancy"]), 6),
            "sized_max_dd": round(_f(cs["position_sized"]["max_drawdown"]), 4),
            "unsized_pf": round(_f(cs["unsized"]["profit_factor"]), 4),
        }

    grid_res = []
    for p in spec.param_grid:
        pt, _ = build(p, "train", costs)
        ps = summarize(pt)
        grid_res.append(
            {
                "params": p,
                "trades": ps["trades"],
                "sized_net_exp": round(_f(ps["position_sized"]["net_expectancy"]), 6),
                "sized_pf": round(_f(ps["position_sized"]["profit_factor"]), 4),
                "unsized_net_exp": round(_f(ps["unsized"]["net_expectancy"]), 6),
            }
        )
    pos_neighbors = sum(1 for r in grid_res if r["sized_net_exp"] > 0)
    isolated_peak = pos_neighbors == 1 and len(grid_res) >= 3

    bd = breakdowns(all_trades)
    oos_bd = breakdowns(oos_trades)
    sym_pos = sum(1 for m in bd["byInstrument"].values() if _f(m["position_sized"]["net_expectancy"]) > 0)
    sym_tot = len(bd["byInstrument"])

    wf_pass = sum(1 for f in wf_folds if _f(f["test"]["position_sized"]["net_expectancy"]) > 0)
    wf_ratio = wf_pass / len(wf_folds) if wf_folds else 0.0

    # Effective sample size & uncertainty intervals
    avg_conc = max(1.0, _f(ov_s["portfolio_diagnostics"]["avg_concurrent_positions"]))
    n_eff_conc = round(len(all_trades) / avg_conc, 2) if all_trades else 0.0
    unique_days = len({datetime.fromtimestamp(t.entry_time / 1000, tz=timezone.utc).date() for t in all_trades})
    ov_wr_ci = _wilson_ci(ov_s["winning_trades"], ov_s["trades"])
    oos_wr_ci = _wilson_ci(oo_s["winning_trades"], oo_s["trades"])
    ov_exp_ci = _bootstrap_mean_ci([float(t.net_pnl) for t in all_trades])
    oos_exp_ci = _bootstrap_mean_ci([float(t.net_pnl) for t in oos_trades])
    ov_r_ci = _bootstrap_mean_ci([float(t.net_r) for t in all_trades])

    # Concentration metrics
    sym_counts = {k: v["trades"] for k, v in bd["byInstrument"].items()}
    max_sym_share = round(max(sym_counts.values()) / len(all_trades), 4) if all_trades and sym_counts else 0.0

    t_cnt = int(ov_s["trades"])
    o_cnt = int(oo_s["trades"])
    o_exp = _f(oo_s["position_sized"]["net_expectancy"])
    o_pf = _f(oo_s["position_sized"]["profit_factor"])
    ov_pf = _f(ov_s["position_sized"]["profit_factor"])
    sized_dd = _f(ov_s["position_sized"]["max_drawdown"])
    oos_sized_dd = _f(oo_s["position_sized"]["max_drawdown"])

    gates = {
        "total_sample_size": t_cnt >= 100,
        "oos_sample_size": o_cnt >= 30,
        "oos_sized_net_expectancy": o_exp > 0,
        "oos_sized_profit_factor": o_pf >= 1.15,
        "overall_sized_profit_factor": ov_pf >= 1.00,
        "overall_sized_max_drawdown": sized_dd <= 0.20,
        "oos_sized_max_drawdown": oos_sized_dd <= 0.20,
        "parameter_stability": not isolated_peak,
        "walk_forward_consistency": wf_ratio >= 0.50,
        "cross_symbol_majority": sym_pos >= max(1, sym_tot // 2),
    }

    result = {
        "experiment_id": exp_id,
        "hypothesis_id": hyp_id,
        "config_version": cfg_ver,
        "config_hash": cfg_hash,
        "filter_desc": filter_desc,
        "engine_version": BACKTEST_ENGINE_VERSION,
        "cost_model_version": COST_MODEL_VERSION,
        "overall": _compact_summary(ov_s),
        "train": _compact_summary(tr_s),
        "validation": _compact_summary(va_s),
        "oos": _compact_summary(oo_s),
        "robustness": {
            "n_raw": len(all_trades),
            "n_eff_concurrent_adjusted": n_eff_conc,
            "unique_entry_days": unique_days,
            "max_symbol_trade_share": max_sym_share,
            "overall_wr_wilson_95ci": ov_wr_ci,
            "oos_wr_wilson_95ci": oos_wr_ci,
            "overall_net_pnl_boot_95ci": ov_exp_ci,
            "oos_net_pnl_boot_95ci": oos_exp_ci,
            "overall_net_r_boot_95ci": ov_r_ci,
        },
        "walk_forward": {
            "passed": wf_pass,
            "total": len(wf_folds),
            "ratio": round(wf_ratio, 4),
            "folds": [
                {
                    "fold": f["fold"],
                    "test_trades": f["test"]["trades"],
                    "test_sized_pf": round(_f(f["test"]["position_sized"]["profit_factor"]), 4),
                    "test_sized_exp": round(_f(f["test"]["position_sized"]["net_expectancy"]), 6),
                    "test_sized_dd": round(_f(f["test"]["position_sized"]["max_drawdown"]), 4),
                }
                for f in wf_folds
            ],
        },
        "cost_sensitivity": cost_sens,
        "param_sensitivity": {
            "pos_neighbors": pos_neighbors,
            "total": len(grid_res),
            "isolated_peak": isolated_peak,
            "grid": grid_res,
        },
        "cross_symbol": {
            "positive": sym_pos,
            "total": sym_tot,
            "by_symbol": {
                k: {
                    "trades": v["trades"],
                    "sized_pf": round(_f(v["position_sized"]["profit_factor"]), 4),
                    "sized_net_exp": round(_f(v["position_sized"]["net_expectancy"]), 6),
                    "sized_max_dd": round(_f(v["position_sized"]["max_drawdown"]), 4),
                }
                for k, v in bd["byInstrument"].items()
            },
            "oos_by_symbol": {
                k: {
                    "trades": v["trades"],
                    "sized_pf": round(_f(v["position_sized"]["profit_factor"]), 4),
                    "sized_net_exp": round(_f(v["position_sized"]["net_expectancy"]), 6),
                    "sized_max_dd": round(_f(v["position_sized"]["max_drawdown"]), 4),
                }
                for k, v in oos_bd["byInstrument"].items()
            },
        },
        "gates": gates,
        "all_gates_pass": all(gates.values()),
    }
    return result, all_trades, oos_trades


def analyze_h5_deep(
    h5_trades: list[Trade],
    h5_oos_trades: list[Trade],
    datasets: list[dict[str, Any]],
) -> dict[str, Any]:
    """Stage 2: Deep 10-dimension subgroup analysis of H5."""
    # Build lookup from (symbol, timeframe, entry_time) -> signal context
    # Note: signal_time is the bar prior to entry_time (next-bar open entry)
    ctx_map: dict[tuple[str, str, int], dict[str, Any]] = {}
    for ds in datasets:
        sym, tf = ds["symbol"], ds["timeframe"]
        bars = ds["bars"]
        regimes = ds["regimes"]
        atrs = ds["ctx"]["atrs"]
        vol_sma20 = ds["ctx"]["vol_sma20"]
        for i in range(1, len(bars)):
            sig_bar = bars[i - 1]
            ent_bar = bars[i]
            atr = atrs[i - 1] or 0.0
            close = float(sig_bar.close)
            atr_pct = (atr / close) if close > 0 else 0.0
            rng = float(sig_bar.high - sig_bar.low)
            body_ratio = abs(float(sig_bar.close - sig_bar.open)) / rng if rng > 0 else 0.0
            vsma = vol_sma20[i - 1]
            rel_vol = (float(sig_bar.volume) / vsma) if (vsma and vsma > 0) else 1.0
            ctx_map[(sym, tf, ent_bar.timestamp)] = {
                "signal_time": sig_bar.timestamp,
                "regime": regimes.get(sig_bar.timestamp, "unknown"),
                "atr_pct": atr_pct,
                "body_ratio": body_ratio,
                "rel_vol": rel_vol,
                "ctx": ds["ctx"],
            }

    oos_keys = {(t.symbol, t.timeframe, t.entry_time, t.direction) for t in h5_oos_trades}

    def group_by(key_fn: Callable[[Trade, dict[str, Any]], str]) -> dict[str, Any]:
        buckets: dict[str, list[Trade]] = defaultdict(list)
        oos_buckets: dict[str, list[Trade]] = defaultdict(list)
        for t in h5_trades:
            info = ctx_map.get((t.symbol or "", t.timeframe or "", t.entry_time), {})
            k = key_fn(t, info)
            buckets[k].append(t)
            if (t.symbol, t.timeframe, t.entry_time, t.direction) in oos_keys:
                oos_buckets[k].append(t)
        return {k: _subgroup_metrics(buckets[k], oos_buckets.get(k, [])) for k in sorted(buckets.keys())}

    def vol_bucket(t: Trade, info: dict[str, Any]) -> str:
        ap = info.get("atr_pct", 0.0)
        if ap < 0.004:
            return "low_atr_lt_0.4pct"
        if ap < 0.008:
            return "mid_atr_0.4_to_0.8pct"
        return "high_atr_ge_0.8pct"

    def hold_bucket(t: Trade, _info: dict[str, Any]) -> str:
        hrs = (t.exit_time - t.entry_time) / 3_600_000.0
        if hrs < 4.0:
            return "lt_4h"
        if hrs < 24.0:
            return "4h_to_24h"
        if hrs < 72.0:
            return "24h_to_72h"
        return "ge_72h"

    def stop_bucket(t: Trade, _info: dict[str, Any]) -> str:
        sd = float(t.stop_distance_pct)
        if sd < 0.008:
            return "tight_lt_0.8pct"
        if sd < 0.015:
            return "medium_0.8_to_1.5pct"
        if sd < 0.030:
            return "wide_1.5_to_3.0pct"
        return "very_wide_ge_3.0pct"

    def htf_align_bucket(t: Trade, info: dict[str, Any]) -> str:
        if "signal_time" not in info:
            return "unknown"
        aligned = _htf_aligned(info["signal_time"], t.direction, info["ctx"])
        return "htf_ema_aligned" if aligned else "htf_ema_counter"

    def body_bucket(t: Trade, info: dict[str, Any]) -> str:
        br = info.get("body_ratio", 0.0)
        return "strong_body_ge_0.5" if br >= 0.5 else "weak_body_lt_0.5"

    def relvol_bucket(t: Trade, info: dict[str, Any]) -> str:
        rv = info.get("rel_vol", 1.0)
        return "high_relvol_ge_1.2" if rv >= 1.2 else "normal_relvol_lt_1.2"

    # Consecutive loss streaks
    ordered = sorted(h5_trades, key=lambda t: (t.exit_time, t.entry_time))
    streaks: list[dict[str, Any]] = []
    cur: list[Trade] = []
    for t in ordered:
        if t.net_pnl < 0:
            cur.append(t)
        else:
            if len(cur) >= 3:
                streaks.append(
                    {
                        "length": len(cur),
                        "start_utc": datetime.fromtimestamp(cur[0].entry_time / 1000, tz=timezone.utc).isoformat(),
                        "end_utc": datetime.fromtimestamp(cur[-1].exit_time / 1000, tz=timezone.utc).isoformat(),
                        "sum_net_pnl": round(sum(float(x.net_pnl) for x in cur), 6),
                    }
                )
            cur = []
    if len(cur) >= 3:
        streaks.append(
            {
                "length": len(cur),
                "start_utc": datetime.fromtimestamp(cur[0].entry_time / 1000, tz=timezone.utc).isoformat(),
                "end_utc": datetime.fromtimestamp(cur[-1].exit_time / 1000, tz=timezone.utc).isoformat(),
                "sum_net_pnl": round(sum(float(x.net_pnl) for x in cur), 6),
            }
        )

    return {
        "by_symbol": group_by(lambda t, _: t.symbol or "unknown"),
        "by_timeframe": group_by(lambda t, _: t.timeframe or "unknown"),
        "by_direction": group_by(lambda t, _: t.direction),
        "by_regime": group_by(lambda t, _: t.regime or "unknown"),
        "by_session": group_by(lambda t, _: _session_bucket(t.entry_time)),
        "by_volatility_bucket": group_by(vol_bucket),
        "by_entry_confirmation": {
            "htf_ema_alignment": group_by(htf_align_bucket),
            "signal_candle_body": group_by(body_bucket),
            "relative_volume": group_by(relvol_bucket),
        },
        "by_holding_duration": group_by(hold_bucket),
        "by_stop_distance": group_by(stop_bucket),
        "consecutive_loss_streaks_ge3": streaks,
    }


def analyze_drawdown_mechanisms(trades: list[Trade], label: str) -> dict[str, Any]:
    """Stage 5: Investigate drawdown drivers without lookahead."""
    ordered = sorted(trades, key=lambda t: (t.exit_time, t.entry_time))
    losses = sorted([t for t in ordered if t.net_pnl < 0], key=lambda t: float(t.net_pnl))
    total_loss_pnl = sum(float(t.net_pnl) for t in losses)

    # Stop-loss clustering: SL exits within 24h of a prior SL exit
    sl_trades = sorted([t for t in ordered if "stop" in t.exit_reason.lower()], key=lambda t: t.exit_time)
    sl_clustered_24h = 0
    for idx in range(1, len(sl_trades)):
        if (sl_trades[idx].exit_time - sl_trades[idx - 1].exit_time) <= 24 * 3_600_000:
            sl_clustered_24h += 1

    # Concurrent losses: active trades at entry_time that also lost
    ordered_ent = sorted(trades, key=lambda t: (t.entry_time, t.exit_time))
    active: list[Trade] = []
    max_conc = 0
    max_conc_losses = 0
    for t in ordered_ent:
        active = [a for a in active if a.exit_time > t.entry_time]
        active.append(t)
        max_conc = max(max_conc, len(active))
        conc_losers = sum(1 for a in active if a.net_pnl < 0)
        max_conc_losses = max(max_conc_losses, conc_losers)

    s = summarize(trades)
    return {
        "label": label,
        "trades": len(trades),
        "losing_trades": len(losses),
        "sized_max_dd": round(_f(s["position_sized"]["max_drawdown"]), 4),
        "dd_duration_hours": round(_f(s["position_sized"]["drawdown_duration_hours"]), 2),
        "recovery_duration_hours": round(_f(s["position_sized"]["recovery_duration_hours"]), 2),
        "max_consecutive_losses": s["consecutive_losses"],
        "max_concurrent_positions": max_conc,
        "max_concurrent_losing_positions": max_conc_losses,
        "stop_loss_exits": len(sl_trades),
        "stop_loss_exits_within_24h_of_prior_sl": sl_clustered_24h,
        "top5_worst_loss_share_of_total_losses": round(
            sum(float(t.net_pnl) for t in losses[:5]) / total_loss_pnl, 4
        )
        if total_loss_pnl < 0
        else 0.0,
        "top10_worst_loss_share_of_total_losses": round(
            sum(float(t.net_pnl) for t in losses[:10]) / total_loss_pnl, 4
        )
        if total_loss_pnl < 0
        else 0.0,
    }


def make_rm_cap(
    max_concurrent: int | None = None,
    max_same_dir: int | None = None,
    max_per_sym: int | None = None,
    max_open_risk: Decimal | None = None,
) -> Callable[[list[Trade]], list[Trade]]:
    """Zero-lookahead portfolio risk-management filter applied at entry_time."""

    def _apply(trades: list[Trade]) -> list[Trade]:
        ordered = sorted(trades, key=lambda t: (t.entry_time, t.exit_time))
        active: list[Trade] = []
        kept: list[Trade] = []
        for t in ordered:
            active = [a for a in active if a.exit_time > t.entry_time]
            if max_concurrent is not None and len(active) >= max_concurrent:
                continue
            if max_same_dir is not None and sum(1 for a in active if a.direction == t.direction) >= max_same_dir:
                continue
            if max_per_sym is not None and sum(1 for a in active if a.symbol == t.symbol) >= max_per_sym:
                continue
            if max_open_risk is not None and (sum(a.risk_fraction for a in active) + t.risk_fraction) > max_open_risk:
                continue
            active.append(t)
            kept.append(t)
        return kept

    return _apply


def classify_experiment(cand: dict[str, Any], h5_ctrl: dict[str, Any]) -> str:
    if cand["overall"]["trades"] < 100 or cand["oos"]["trades"] < 30:
        return "INSUFFICIENT_SAMPLE"
    c_pf = cand["overall"]["position_sized"]["pf"]
    c_oos_pf = cand["oos"]["position_sized"]["pf"]
    c_dd = cand["overall"]["position_sized"]["max_dd"]
    h_pf = h5_ctrl["overall"]["position_sized"]["pf"]
    h_oos_pf = h5_ctrl["oos"]["position_sized"]["pf"]
    h_dd = h5_ctrl["overall"]["position_sized"]["max_dd"]
    if c_pf > h_pf * 1.05 and c_oos_pf >= h_oos_pf and c_dd < h_dd:
        return "IMPROVED"
    if c_pf < h_pf * 0.95 or c_oos_pf < 1.0:
        return "DEGRADED"
    return "NO_SIGNIFICANT_IMPROVEMENT"


def main() -> None:
    parser = argparse.ArgumentParser(description="WADE conditional edge validation (H5 + Hypotheses A-E + RM).")
    parser.add_argument("candles_json", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    dataset_meta, datasets = _build_datasets(args.candles_json)
    spec = get_hypothesis("WADE-SWEEP-BMS")
    cache = SetupCache(spec.strategy_key, datasets)

    def h5_session_filter(s: Setup, _ctx: dict[str, Any]) -> bool:
        h = datetime.fromtimestamp(s.signal_time / 1000, tz=timezone.utc).hour
        return not (8 <= h < 17)

    def hyp_a_4h(s: Setup, _ctx: dict[str, Any]) -> bool:
        return s.timeframe == "4h"

    def hyp_b_short(s: Setup, _ctx: dict[str, Any]) -> bool:
        return s.direction == "short"

    def hyp_c_asia(s: Setup, _ctx: dict[str, Any]) -> bool:
        h = datetime.fromtimestamp(s.signal_time / 1000, tz=timezone.utc).hour
        return 0 <= h < 8

    def hyp_d_4h_short(s: Setup, _ctx: dict[str, Any]) -> bool:
        return s.timeframe == "4h" and s.direction == "short"

    def hyp_e_4h_short_asia(s: Setup, _ctx: dict[str, Any]) -> bool:
        h = datetime.fromtimestamp(s.signal_time / 1000, tz=timezone.utc).hour
        return s.timeframe == "4h" and s.direction == "short" and (0 <= h < 8)

    experiment_specs = [
        ("EXP-WADE-V2-BASE", "WADE-SWEEP-BMS", "2.0.0", "Unfiltered baseline", None, None),
        ("EXP-WADE-V2-H5", "WADE-SWEEP-BMS-H5-SESSION", "2.5.0-session", "Exclude 08-17 UTC", h5_session_filter, None),
        ("EXP-WADE-COND-A", "WADE-COND-A-4H", "3.1.0-4h", "4h-only filtering", hyp_a_4h, None),
        ("EXP-WADE-COND-B", "WADE-COND-B-SHORT", "3.2.0-short", "Short-only filtering", hyp_b_short, None),
        ("EXP-WADE-COND-C", "WADE-COND-C-ASIA", "3.3.0-asia", "Asia-session (00-08 UTC) filtering", hyp_c_asia, None),
        ("EXP-WADE-COND-D", "WADE-COND-D-4H-SHORT", "3.4.0-4h-short", "4h + Short filtering", hyp_d_4h_short, None),
        ("EXP-WADE-COND-E", "WADE-COND-E-4H-SHORT-ASIA", "3.5.0-4h-short-asia", "4h + Short + Asia filtering", hyp_e_4h_short_asia, None),
        # Stage 5 independent risk-management modifications on BASE and H5
        ("EXP-WADE-RM1-BASE", "WADE-RM1-MAXCONC3-BASE", "3.6.1-rm-conc3", "BASE + max_concurrent=3", None, make_rm_cap(max_concurrent=3)),
        ("EXP-WADE-RM1-H5", "WADE-RM1-MAXCONC3-H5", "3.6.2-rm-conc3-h5", "H5 + max_concurrent=3", h5_session_filter, make_rm_cap(max_concurrent=3)),
        ("EXP-WADE-RM2-BASE", "WADE-RM2-SAMEDIR2-BASE", "3.6.3-rm-dir2", "BASE + max_same_dir=2", None, make_rm_cap(max_same_dir=2)),
        ("EXP-WADE-RM2-H5", "WADE-RM2-SAMEDIR2-H5", "3.6.4-rm-dir2-h5", "H5 + max_same_dir=2", h5_session_filter, make_rm_cap(max_same_dir=2)),
        ("EXP-WADE-RM3-H5", "WADE-RM3-PERSYM1-H5", "3.6.5-rm-sym1-h5", "H5 + max_per_sym=1", h5_session_filter, make_rm_cap(max_per_sym=1)),
        ("EXP-WADE-RM4-H5", "WADE-RM4-OPENRISK3-H5", "3.6.6-rm-risk3-h5", "H5 + max_open_risk=3%", h5_session_filter, make_rm_cap(max_open_risk=Decimal("0.03"))),
    ]

    resumable = ResumableExperiment.from_env()
    experiments_out: list[dict[str, Any]] = []
    h5_all_trades: list[Trade] = []
    h5_oos_trades: list[Trade] = []
    dd_analyses: dict[str, Any] = {}

    for exp_id, hyp_id, cfg_ver, desc, f_fn, p_fn in experiment_specs:
        print(f"[run] {exp_id} ({hyp_id})...", flush=True)
        res, all_t, oos_t = run_conditional_experiment(exp_id, hyp_id, cfg_ver, desc, datasets, cache, f_fn, p_fn)
        experiments_out.append(res)
        dd_analyses[exp_id] = analyze_drawdown_mechanisms(all_t, exp_id)
        if exp_id == "EXP-WADE-V2-H5":
            h5_all_trades = all_t
            h5_oos_trades = oos_t
        ps = res["overall"]["position_sized"]
        print(
            f"  trades={res['overall']['trades']} OOS={res['oos']['trades']} | "
            f"sized_PF={ps['pf']} ret={ps['compounded_return']} DD={ps['max_dd']} | "
            f"WF={res['walk_forward']['passed']}/{res['walk_forward']['total']} | gates={res['all_gates_pass']}",
            flush=True,
        )

    h5_ctrl = next(e for e in experiments_out if e["experiment_id"] == "EXP-WADE-V2-H5")
    for e in experiments_out:
        if e["experiment_id"] in ("EXP-WADE-V2-BASE", "EXP-WADE-V2-H5"):
            e["classification_vs_h5"] = "CONTROL" if e["experiment_id"] == "EXP-WADE-V2-H5" else "BASELINE"
        else:
            e["classification_vs_h5"] = classify_experiment(e, h5_ctrl)

    deep_h5 = analyze_h5_deep(h5_all_trades, h5_oos_trades, datasets)

    payload = {
        "dataset_meta": dataset_meta,
        "engine_version": BACKTEST_ENGINE_VERSION,
        "cost_model_version": COST_MODEL_VERSION,
        "experiments": experiments_out,
        "deep_h5_analysis": deep_h5,
        "drawdown_analyses": dd_analyses,
    }

    if resumable is not None:
        resumable.publish_final(payload, output_path=args.output)
    else:
        atomic_write_json(args.output, payload)
    print(f"Published {args.output}", flush=True)


if __name__ == "__main__":
    main()
