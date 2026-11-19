from __future__ import annotations

from dataclasses import replace
from decimal import Decimal
from typing import Any

from .backtest import (
    Bar,
    Trade,
    breakdowns,
    chronological_split,
    purged_walk_forward,
    simulate,
    summarize,
)
from .data_integrity import classify_bar_regimes, validate_dataset
from .hypotheses import get_hypothesis
from .models import COST_SCENARIOS, CostModel
from .strategies import generate_setups


def _to_float(val: Any) -> float:
    try:
        if val == "Infinity":
            return 999.0
        return float(val)
    except (TypeError, ValueError):
        return 0.0


def evaluate_parameter_sensitivity(
    strategy_key: str,
    datasets: list[dict[str, Any]],
    param_grid: list[dict[str, Any]],
    costs: CostModel,
) -> dict[str, Any]:
    """Evaluate stability across nearby parameter configurations without optimizing on OOS."""
    grid_results: list[dict[str, Any]] = []
    for params in param_grid:
        all_trades: list[Trade] = []
        for ds in datasets:
            bars: list[Bar] = ds["bars"]
            trend_bars: list[Bar] = ds.get("trend_bars") or bars
            tf: str = ds["timeframe"]
            sym: str = ds["symbol"]
            train_bars, _, _ = chronological_split(bars)
            train_ts = {b.timestamp for b in train_bars}
            setups = generate_setups(strategy_key, bars, trend_bars, params, timeframe=tf)
            setups = [
                replace(s, symbol=sym, timeframe=tf)
                for s in setups
                if s.signal_time in train_ts
            ]
            all_trades.extend(simulate(train_bars, setups, costs))
        summary = summarize(all_trades)
        grid_results.append(
            {
                "params": params,
                "trades": summary["trades"],
                "netExpectancy": summary["net_expectancy"],
                "profitFactor": summary["profit_factor"],
                "maxDrawdown": summary["max_drawdown"],
                "netReturn": summary["net_return"],
            }
        )

    expectancies = [_to_float(r["netExpectancy"]) for r in grid_results]
    trade_counts = [int(r["trades"]) for r in grid_results]
    positive_neighbors = sum(1 for e in expectancies if e > 0)
    mean_exp = sum(expectancies) / len(expectancies) if expectancies else 0.0
    std_exp = (
        (sum((e - mean_exp) ** 2 for e in expectancies) / len(expectancies)) ** 0.5
        if expectancies
        else 0.0
    )
    isolated_peak = positive_neighbors == 1 and len(grid_results) >= 3
    return {
        "variantsTested": len(grid_results),
        "positiveNeighborCount": positive_neighbors,
        "positiveNeighborRatio": round(positive_neighbors / max(1, len(grid_results)), 4),
        "meanTrainExpectancy": round(mean_exp, 6),
        "stdTrainExpectancy": round(std_exp, 6),
        "minTrades": min(trade_counts) if trade_counts else 0,
        "maxTrades": max(trade_counts) if trade_counts else 0,
        "isolatedPeakDetected": isolated_peak,
        "gridResults": grid_results,
    }


def validate_hypothesis(
    hypothesis_id: str,
    datasets: list[dict[str, Any]],
    costs: CostModel | None = None,
) -> dict[str, Any]:
    """
    Run full multi-stage validation for a registered HypothesisSpec across datasets:
    each dataset dict has {symbol, timeframe, bars, trend_bars?}.
    """
    spec = get_hypothesis(hypothesis_id)
    active_costs = costs or COST_SCENARIOS["base"]
    zero_costs = CostModel(
        fee_bps_per_side=Decimal("0"),
        spread_bps=Decimal("0"),
        slippage_bps=Decimal("0"),
        funding_bps_per_8h=Decimal("0"),
    )

    dataset_reports: list[dict[str, Any]] = []
    all_net_trades: list[Trade] = []
    all_gross_trades: list[Trade] = []
    all_oos_net_trades: list[Trade] = []
    all_oos_gross_trades: list[Trade] = []
    all_train_net_trades: list[Trade] = []
    all_val_net_trades: list[Trade] = []
    wf_folds_all: list[dict[str, Any]] = []
    all_setups_by_ds: list[tuple[list[Bar], list[Any]]] = []

    for ds in datasets:
        sym = ds["symbol"]
        tf = ds["timeframe"]
        bars: list[Bar] = ds["bars"]
        trend_bars: list[Bar] = ds.get("trend_bars") or bars
        integrity = validate_dataset(bars, tf, sym, "crypto_perpetual")
        dataset_reports.append(integrity.to_dict())
        if len(bars) < 60:
            continue

        regimes = classify_bar_regimes(bars)
        raw_setups = generate_setups(spec.strategy_key, bars, trend_bars, spec.default_params, timeframe=tf)
        tagged_setups = [
            replace(s, symbol=sym, timeframe=tf, regime=regimes.get(s.signal_time, "unknown"))
            for s in raw_setups
        ]
        all_setups_by_ds.append((bars, tagged_setups))

        all_net_trades.extend(simulate(bars, tagged_setups, active_costs))
        all_gross_trades.extend(simulate(bars, tagged_setups, zero_costs))

        train_b, val_b, oos_b = chronological_split(bars)
        for seg, bucket in ((train_b, all_train_net_trades), (val_b, all_val_net_trades), (oos_b, all_oos_net_trades)):
            ts = {b.timestamp for b in seg}
            bucket.extend(simulate(seg, [s for s in tagged_setups if s.signal_time in ts], active_costs))
        oos_ts = {b.timestamp for b in oos_b}
        all_oos_gross_trades.extend(simulate(oos_b, [s for s in tagged_setups if s.signal_time in oos_ts], zero_costs))

        pwf = purged_walk_forward(bars, tagged_setups, active_costs, folds=4, purge_bars=5, embargo_bars=5)
        for f in pwf:
            wf_folds_all.append({"symbol": sym, "timeframe": tf, **f})

    overall_net = summarize(all_net_trades)
    overall_gross = summarize(all_gross_trades)
    oos_net = summarize(all_oos_net_trades)
    oos_gross = summarize(all_oos_gross_trades)
    train_net = summarize(all_train_net_trades)
    val_net = summarize(all_val_net_trades)

    cost_sensitivity = {
        name: summarize(
            [t for bars, setups in all_setups_by_ds for t in simulate(bars, setups, scenario_costs)]
        )
        for name, scenario_costs in COST_SCENARIOS.items()
    }

    param_sensitivity = evaluate_parameter_sensitivity(
        spec.strategy_key, datasets, spec.param_grid, active_costs
    )

    # Baseline comparisons on identical datasets & costs
    baseline_comparisons: dict[str, Any] = {
        "no-trade": {"overall": summarize([]), "outOfSample": summarize([])}
    }
    for bkey in spec.baseline_keys:
        b_all: list[Trade] = []
        b_oos: list[Trade] = []
        for ds in datasets:
            bars = ds["bars"]
            if len(bars) < 60:
                continue
            trend_bars = ds.get("trend_bars") or bars
            tf = ds["timeframe"]
            sym = ds["symbol"]
            b_setups = [replace(s, symbol=sym, timeframe=tf) for s in generate_setups(bkey, bars, trend_bars, {}, timeframe=tf)]
            b_all.extend(simulate(bars, b_setups, active_costs))
            _, _, oos_b = chronological_split(bars)
            oos_ts = {b.timestamp for b in oos_b}
            b_oos.extend(simulate(oos_b, [s for s in b_setups if s.signal_time in oos_ts], active_costs))
        baseline_comparisons[bkey] = {
            "overall": summarize(b_all),
            "outOfSample": summarize(b_oos),
        }

    # Failure analysis
    failure_reasons: list[str] = []
    total_trades = int(overall_net["trades"])
    oos_trades = int(oos_net["trades"])
    oos_exp = _to_float(oos_net["net_expectancy"])
    oos_pf = _to_float(oos_net["profit_factor"])
    overall_pf = _to_float(overall_net["profit_factor"])
    max_dd = _to_float(overall_net["max_drawdown"])

    if any(r["dataQualityStatus"] == "INVALID" for r in dataset_reports):
        failure_reasons.append("INVALID_DATASET: one or more datasets failed integrity checks")
    if total_trades < 100 or oos_trades < 30:
        failure_reasons.append(f"INSUFFICIENT_SAMPLE: totalTrades={total_trades} (min 100), oosTrades={oos_trades} (min 30)")
    if oos_exp <= 0:
        failure_reasons.append(f"NEGATIVE_OOS_EXPECTANCY: oosNetExpectancy={oos_net['net_expectancy']}")
    if oos_pf < 1.15:
        failure_reasons.append(f"LOW_OOS_PROFIT_FACTOR: oosProfitFactor={oos_net['profit_factor']} (< 1.15)")
    if overall_pf < 1.0:
        failure_reasons.append(f"NEGATIVE_OVERALL_PF: overallProfitFactor={overall_net['profit_factor']} (< 1.0)")
    if max_dd > 0.20:
        failure_reasons.append(f"EXCESSIVE_DRAWDOWN: maxDrawdown={overall_net['max_drawdown']} (> 0.20)")
    if param_sensitivity["isolatedPeakDetected"]:
        failure_reasons.append("PARAMETER_INSTABILITY: isolated parameter peak detected")

    # Cross-symbol consistency
    bd = breakdowns(all_net_trades)
    profitable_symbols = sum(1 for m in bd["byInstrument"].values() if _to_float(m["net_expectancy"]) > 0)
    total_symbols = len(bd["byInstrument"])
    if total_symbols > 0 and profitable_symbols < max(1, total_symbols // 2):
        failure_reasons.append(
            f"CROSS_SYMBOL_INCONSISTENCY: only {profitable_symbols}/{total_symbols} symbols have positive net expectancy"
        )

    return {
        "hypothesis": spec.to_dict(),
        "datasetReports": dataset_reports,
        "overall": overall_net,
        "overallGross": overall_gross,
        "train": train_net,
        "validation": val_net,
        "outOfSample": oos_net,
        "outOfSampleGross": oos_gross,
        "breakdowns": bd,
        "costSensitivity": cost_sensitivity,
        "parameterSensitivity": param_sensitivity,
        "purgedWalkForward": wf_folds_all,
        "baselineComparisons": baseline_comparisons,
        "failureReasons": failure_reasons,
    }
