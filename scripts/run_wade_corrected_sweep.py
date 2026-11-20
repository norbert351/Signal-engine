#!/usr/bin/env python3
"""Stage 6: Recalculate all seven WADE-SWEEP-BMS experiments using the corrected v2.0.0 portfolio engine."""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import replace
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Callable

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
from signal_engine_research.job_runner import ResumableExperiment, atomic_write_json
from signal_engine_research.models import COST_SCENARIOS, CostModel
from signal_engine_research.strategies import _atr_series, _ema_aligned, generate_setups


def _f(v: object) -> float:
    if v == "Infinity":
        return 999.0
    try:
        return float(v)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return 0.0


def apply_portfolio_dd_throttle(trades: list[Trade]) -> list[Trade]:
    """H2: Scale position risk_fraction & PnL by realized portfolio equity drawdown at entry_time (0 lookahead)."""
    ordered = sorted(trades, key=lambda t: (t.entry_time, t.exit_time))
    realized_eq = Decimal("1")
    peak_eq = Decimal("1")
    pending_close: list[tuple[int, Decimal]] = []
    out: list[Trade] = []

    for t in ordered:
        still_open: list[tuple[int, Decimal]] = []
        for ex_t, dollar_pnl in pending_close:
            if ex_t <= t.entry_time:
                realized_eq = max(Decimal("0"), realized_eq + dollar_pnl)
                if realized_eq > peak_eq:
                    peak_eq = realized_eq
            else:
                still_open.append((ex_t, dollar_pnl))
        pending_close = still_open

        dd = (peak_eq - realized_eq) / peak_eq if peak_eq > 0 else Decimal("0")
        scale = Decimal("1.0")
        if dd >= Decimal("0.15"):
            scale = Decimal("0.25")
        elif dd >= Decimal("0.10"):
            scale = Decimal("0.50")

        scaled_net_pnl = t.net_pnl * scale
        scaled_gross_pnl = t.gross_pnl * scale
        scaled_rf = t.risk_fraction * scale
        pending_close.append((t.exit_time, realized_eq * scaled_net_pnl))
        out.append(
            replace(
                t,
                net_pnl=scaled_net_pnl,
                gross_pnl=scaled_gross_pnl,
                risk_fraction=scaled_rf,
            )
        )
    return out


def apply_anti_overlap(trades: list[Trade], max_per_sym: int = 1, max_same_dir: int = 2) -> list[Trade]:
    """H4: Reject new trades at entry_time if symbol or direction exposure caps are already reached."""
    ordered = sorted(trades, key=lambda t: (t.entry_time, t.exit_time))
    active: list[Trade] = []
    kept: list[Trade] = []
    for t in ordered:
        active = [a for a in active if a.exit_time > t.entry_time]
        sym_count = sum(1 for a in active if a.symbol == t.symbol)
        dir_count = sum(1 for a in active if a.direction == t.direction)
        if sym_count >= max_per_sym or dir_count >= max_same_dir:
            continue
        active.append(t)
        kept.append(t)
    return kept


def _compact_summary(s: dict) -> dict:
    ps = s["position_sized"]
    un = s["unsized"]
    ru = s["risk_units"]
    diag = s["portfolio_diagnostics"]
    return {
        "trades": s["trades"],
        "win_rate": round(_f(s["win_rate"]), 4),
        "unsized": {
            "pf": round(_f(un["profit_factor"]), 4),
            "net_exp": round(_f(un["net_expectancy"]), 6),
            "net_return": round(_f(un["net_return"]), 4),
            "max_dd": round(_f(un["max_drawdown"]), 4),
            "sharpe": round(_f(un["sharpe_ratio"]), 4),
            "sortino": round(_f(un["sortino_ratio"]), 4),
            "recovery_factor": round(_f(un["recovery_factor"]), 4),
        },
        "position_sized": {
            "pf": round(_f(ps["profit_factor"]), 4),
            "net_exp": round(_f(ps["net_expectancy"]), 6),
            "gross_exp": round(_f(ps["gross_expectancy"]), 6),
            "net_pnl_sum": round(_f(ps["net_pnl_sum"]), 6),
            "gross_pnl_sum": round(_f(ps["gross_pnl_sum"]), 6),
            "compounded_return": round(_f(ps["compounded_return"]), 4),
            "max_dd": round(_f(ps["max_drawdown"]), 4),
            "peak_equity": round(_f(ps["peak_equity"]), 4),
            "trough_equity": round(_f(ps["trough_equity"]), 4),
            "dd_duration_hours": round(_f(ps["drawdown_duration_hours"]), 2),
            "recovery_duration_hours": round(_f(ps["recovery_duration_hours"]), 2),
            "sharpe": round(_f(ps["sharpe_ratio"]), 4),
            "sortino": round(_f(ps["sortino_ratio"]), 4),
            "recovery_factor": round(_f(ps["recovery_factor"]), 4),
        },
        "risk_units": {
            "average_r": round(_f(ru["average_r"]), 4),
            "gross_average_r": round(_f(ru["gross_average_r"]), 4),
            "cumulative_r": round(_f(ru["cumulative_r"]), 4),
            "gross_cumulative_r": round(_f(ru["gross_cumulative_r"]), 4),
            "r_pf": round(_f(ru["r_profit_factor"]), 4),
            "r_sharpe": round(_f(ru["r_sharpe_ratio"]), 4),
        },
        "portfolio_diagnostics": {
            "avg_risk_fraction": round(_f(diag["avg_risk_fraction"]), 6),
            "max_risk_fraction": round(_f(diag["max_risk_fraction"]), 6),
            "mean_implied_leverage": round(_f(diag["mean_implied_leverage"]), 4),
            "max_implied_leverage": round(_f(diag["max_implied_leverage"]), 4),
            "max_concurrent_positions": diag["max_concurrent_positions"],
            "avg_concurrent_positions": round(_f(diag["avg_concurrent_positions"]), 3),
            "max_same_direction_exposure": diag["max_same_direction_exposure"],
            "max_aggregate_open_risk": round(_f(diag["max_aggregate_open_risk"]), 4),
            "avg_aggregate_open_risk": round(_f(diag["avg_aggregate_open_risk"]), 4),
            "max_symbol_concurrent": diag["max_symbol_concurrent"],
            "symbol_concentration": diag["symbol_concentration"],
        },
        "consec_losses": s["consecutive_losses"],
    }


def run_experiment(
    exp_id: str,
    hyp_id: str,
    cfg_ver: str,
    datasets: list[dict],
    setup_filter_fn: Callable[[Setup, dict], bool] | None = None,
    setup_transform_fn: Callable[[Setup, dict], Setup] | None = None,
    trade_post_fn: Callable[[list[Trade]], list[Trade]] | None = None,
) -> dict:
    spec = get_hypothesis("WADE-SWEEP-BMS")
    costs = COST_SCENARIOS["base"]

    def build_setups_and_trades(params: dict, split_mode: str = "all", cost_model: CostModel = costs):
        raw_trades: list[Trade] = []
        streams: list[tuple[list[Bar], list[Setup]]] = []
        for ds in datasets:
            sym, tf = ds["symbol"], ds["timeframe"]
            bars: list[Bar] = ds["bars"]
            trend_bars: list[Bar] = ds["trend_bars"]
            regimes = ds["regimes"]
            ctx = ds["ctx"]

            raw_setups = generate_setups(spec.strategy_key, bars, trend_bars, params, timeframe=tf)
            filtered: list[Setup] = []
            for s in raw_setups:
                s_tag = replace(s, symbol=sym, timeframe=tf, regime=regimes.get(s.signal_time, "unknown"))
                if setup_filter_fn is not None and not setup_filter_fn(s_tag, ctx):
                    continue
                if setup_transform_fn is not None:
                    s_tag = setup_transform_fn(s_tag, ctx)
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

    all_trades, all_streams = build_setups_and_trades(spec.default_params, "all", costs)
    train_trades, _ = build_setups_and_trades(spec.default_params, "train", costs)
    val_trades, _ = build_setups_and_trades(spec.default_params, "val", costs)
    oos_trades, _ = build_setups_and_trades(spec.default_params, "oos", costs)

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
        ct, _ = build_setups_and_trades(spec.default_params, "all", cmodel)
        cs = summarize(ct)
        cost_sens[cname] = {
            "trades": cs["trades"],
            "unsized_pf": round(_f(cs["unsized"]["profit_factor"]), 4),
            "unsized_net_exp": round(_f(cs["unsized"]["net_expectancy"]), 6),
            "unsized_max_dd": round(_f(cs["unsized"]["max_drawdown"]), 4),
            "sized_pf": round(_f(cs["position_sized"]["profit_factor"]), 4),
            "sized_net_exp": round(_f(cs["position_sized"]["net_expectancy"]), 6),
            "sized_max_dd": round(_f(cs["position_sized"]["max_drawdown"]), 4),
        }

    grid_res = []
    for p in spec.param_grid:
        pt, _ = build_setups_and_trades(p, "train", costs)
        ps = summarize(pt)
        grid_res.append({
            "params": p,
            "trades": ps["trades"],
            "sized_net_exp": round(_f(ps["position_sized"]["net_expectancy"]), 6),
            "sized_pf": round(_f(ps["position_sized"]["profit_factor"]), 4),
            "unsized_net_exp": round(_f(ps["unsized"]["net_expectancy"]), 6),
        })
    pos_neighbors = sum(1 for r in grid_res if r["sized_net_exp"] > 0)
    isolated_peak = pos_neighbors == 1 and len(grid_res) >= 3

    bd = breakdowns(all_trades)
    sym_pos = sum(1 for m in bd["byInstrument"].values() if _f(m["position_sized"]["net_expectancy"]) > 0)
    sym_tot = len(bd["byInstrument"])

    wf_pass = sum(1 for f in wf_folds if _f(f["test"]["position_sized"]["net_expectancy"]) > 0)
    wf_ratio = wf_pass / len(wf_folds) if wf_folds else 0.0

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

    return {
        "experiment_id": exp_id,
        "hypothesis_id": hyp_id,
        "config_version": cfg_ver,
        "engine_version": BACKTEST_ENGINE_VERSION,
        "overall": _compact_summary(ov_s),
        "train": _compact_summary(tr_s),
        "validation": _compact_summary(va_s),
        "oos": _compact_summary(oo_s),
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
        "param_sensitivity": {"pos_neighbors": pos_neighbors, "total": len(grid_res), "isolated_peak": isolated_peak},
        "cross_symbol": {
            "positive": sym_pos,
            "total": sym_tot,
            "by_symbol": {
                k: {
                    "trades": v["trades"],
                    "sized_pf": round(_f(v["position_sized"]["profit_factor"]), 4),
                    "sized_net_exp": round(_f(v["position_sized"]["net_expectancy"]), 6),
                    "unsized_pf": round(_f(v["unsized"]["profit_factor"]), 4),
                }
                for k, v in bd["byInstrument"].items()
            },
        },
        "gates": gates,
        "all_gates_pass": all(gates.values()),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Recalculate all 7 WADE-SWEEP-BMS experiments with corrected engine.")
    parser.add_argument("candles_json", type=Path, help="Path to frozen staging_candles_42465.json")
    parser.add_argument("--output", type=Path, default=None, help="Output JSON path")
    args = parser.parse_args()

    raw = json.loads(args.candles_json.read_text(encoding="utf-8"))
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

    datasets = []
    for (sym, tf), bars in sorted(by_pair.items()):
        if tf not in ("15m", "1h", "4h"):
            continue
        trend_tf = "4h" if tf in ("15m", "1h") else "1d"
        trend_bars = by_pair.get((sym, trend_tf), bars)
        regimes = classify_bar_regimes(bars)
        atrs = _atr_series(bars, 14)
        bar_idx = {b.timestamp: i for i, b in enumerate(bars)}
        trend_closes = [float(b.close) for b in trend_bars]
        trend_close_ts = [b.close_timestamp for b in trend_bars]
        ema20_t = _ema_aligned(trend_closes, 20)
        ema50_t = _ema_aligned(trend_closes, 50)
        datasets.append({
            "symbol": sym,
            "timeframe": tf,
            "bars": bars,
            "trend_bars": trend_bars,
            "regimes": regimes,
            "ctx": {
                "bars": bars,
                "bar_idx": bar_idx,
                "atrs": atrs,
                "trend_close_ts": trend_close_ts,
                "ema20_t": ema20_t,
                "ema50_t": ema50_t,
            },
        })

    def h1_volsize(s: Setup, ctx: dict) -> Setup:
        i = ctx["bar_idx"][s.signal_time]
        atr = ctx["atrs"][i] or 0.0
        close = float(ctx["bars"][i].close)
        atr_pct = atr / close if close > 0 else 0.0064
        scale = max(0.4, min(1.2, 0.0064 / max(atr_pct, 1e-6)))
        return replace(s, risk_fraction=Decimal(str(round(0.01 * scale, 6))))

    def h3_htf_filter(s: Setup, ctx: dict) -> bool:
        i = ctx["bar_idx"][s.signal_time]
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
        return (e20 > e50) if s.direction == "long" else (e20 < e50)

    def h5_session_filter(s: Setup, ctx: dict) -> bool:
        h = datetime.fromtimestamp(s.signal_time / 1000, tz=timezone.utc).hour
        return not (8 <= h < 17)

    def h6_stop_vol_filter(s: Setup, ctx: dict) -> bool:
        i = ctx["bar_idx"][s.signal_time]
        atr = ctx["atrs"][i] or 0.0
        close = float(ctx["bars"][i].close)
        if close <= 0:
            return False
        atr_pct = atr / close
        stop_dist_pct = abs(close - float(s.stop)) / close
        return atr_pct >= 0.004 and stop_dist_pct >= 0.008

    experiments = [
        ("EXP-WADE-V2-BASE", "WADE-SWEEP-BMS", "2.0.0", None, None, None),
        ("EXP-WADE-V2-H1", "WADE-SWEEP-BMS-H1-VOLSIZE", "2.1.0-volsize", None, h1_volsize, None),
        ("EXP-WADE-V2-H2", "WADE-SWEEP-BMS-H2-DDLIMIT", "2.2.0-ddlimit", None, None, apply_portfolio_dd_throttle),
        ("EXP-WADE-V2-H3", "WADE-SWEEP-BMS-H3-HTFREGIME", "2.3.0-htfregime", h3_htf_filter, None, None),
        ("EXP-WADE-V2-H4", "WADE-SWEEP-BMS-H4-ANTIOVERLAP", "2.4.0-antioverlap", None, None, lambda ts: apply_anti_overlap(ts, 1, 2)),
        ("EXP-WADE-V2-H5", "WADE-SWEEP-BMS-H5-SESSION", "2.5.0-session", h5_session_filter, None, None),
        ("EXP-WADE-V2-H6", "WADE-SWEEP-BMS-H6-STOPVOL", "2.6.0-stopvol", h6_stop_vol_filter, None, None),
    ]

    resumable = ResumableExperiment.from_env()
    results = []
    for exp_id, hyp_id, cfg_ver, f_fn, t_fn, p_fn in experiments:
        if resumable is not None and resumable.is_stage_completed(exp_id):
            print(f"[resume] Skipping completed {exp_id}", flush=True)
            res = resumable.load_stage(exp_id)
        else:
            print(f"[run] Running {exp_id} ({hyp_id})...", flush=True)
            res = run_experiment(exp_id, hyp_id, cfg_ver, datasets, f_fn, t_fn, p_fn)
            if resumable is not None:
                resumable.save_stage(exp_id, res)
        results.append(res)
        ps = res["overall"]["position_sized"]
        un = res["overall"]["unsized"]
        wf = res["walk_forward"]
        print(
            f"  trades={res['overall']['trades']} | sized_PF={ps['pf']} sized_ret={ps['compounded_return']} sized_DD={ps['max_dd']} | "
            f"unsized_PF={un['pf']} unsized_DD={un['max_dd']} | WF={wf['passed']}/{wf['total']} | gates={res['all_gates_pass']}",
            flush=True,
        )

    if resumable is not None:
        resumable.publish_final(results, output_path=args.output)
    elif args.output is not None:
        atomic_write_json(args.output, results)
    else:
        print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
