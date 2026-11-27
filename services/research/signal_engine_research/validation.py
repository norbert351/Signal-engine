from __future__ import annotations

import math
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

    # Walk-forward consistency gate
    if wf_folds_all:
        wf_positive = sum(1 for f in wf_folds_all if _to_float(f.get("net_expectancy", 0)) > 0)
        wf_ratio = wf_positive / len(wf_folds_all)
        if wf_ratio < 0.5:
            failure_reasons.append(
                f"LOW_WALK_FORWARD_RATIO: {wf_positive}/{len(wf_folds_all)} ({wf_ratio:.2f} < 0.50)"
            )

    dependence_stats = compute_dependence_stats(
        [_to_float(t.net_r) for t in all_net_trades],
        [t.entry_time for t in all_net_trades],
        [f"{t.symbol}:{t.timeframe}:{t.signal_time}" for t in all_net_trades],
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
        "dependence": dependence_stats,
        "baselineComparisons": baseline_comparisons,
        "failureReasons": failure_reasons,
    }


def compute_dependence_stats(
    net_rs: list[float],
    entry_timestamps: list[int],
    event_keys: list[str],
    cluster_window_ms: int = 14_400_000,
    block_size: int = 5,
    resamples: int = 500,
    experiments_tested: int = 1,
) -> dict[str, Any]:
    """Mirror TS dependence-analysis.ts (`N_eff`, cluster CI, block bootstrap, Bonferroni)."""
    import math
    import random

    n = len(net_rs)
    if n == 0:
        return {
            "rawTradeCount": 0,
            "uniqueEventCount": 0,
            "uniqueClusterCount": 0,
            "effectiveSampleSize": 0,
            "clusterCi95": [0.0, 0.0],
            "blockBootstrapCi95": [0.0, 0.0],
            "bonferroniAlpha": round(0.05 / max(1, experiments_tested), 6),
        }

    order = sorted(range(n), key=lambda i: entry_timestamps[i])
    ordered_r = [net_rs[i] for i in order]
    clusters: dict[int, list[float]] = {}
    for idx in order:
        b = entry_timestamps[idx] // cluster_window_ms
        clusters.setdefault(b, []).append(net_rs[idx])

    c_means = [sum(v) / len(v) for v in clusters.values()]
    k = len(c_means)
    avg_size = n / max(1, k)
    raw_mean = sum(ordered_r) / n
    c_mean = sum(c_means) / max(1, k)
    total_var = sum((x - raw_mean) ** 2 for x in ordered_r) / max(1, n - 1)
    between_var = sum((m - c_mean) ** 2 for m in c_means) / max(1, k - 1)
    icc = max(0.0, min(1.0, between_var / total_var)) if (total_var > 0 and avg_size > 1) else 0.0
    deff = 1.0 + max(0.0, avg_size - 1.0) * icc
    n_eff = max(1, min(n, round(n / deff)))
    c_se = math.sqrt(between_var / k) if k > 1 else 0.0

    rng = random.Random(42)
    num_blocks = math.ceil(n / block_size)
    boot_means: list[float] = []
    for _ in range(resamples):
        s = 0.0
        cnt = 0
        for _ in range(num_blocks):
            start = rng.randint(0, max(0, n - block_size))
            for j in range(block_size):
                if cnt >= n:
                    break
                s += ordered_r[start + j]
                cnt += 1
        boot_means.append(s / cnt)
    boot_means.sort()

    return {
        "rawTradeCount": n,
        "uniqueEventCount": len(set(event_keys)),
        "uniqueClusterCount": k,
        "effectiveSampleSize": n_eff,
        "clusterMeanNetR": round(c_mean, 4),
        "clusterCi95": [round(c_mean - 1.96 * c_se, 4), round(c_mean + 1.96 * c_se, 4)],
        "blockBootstrapCi95": [
            round(boot_means[int(0.025 * resamples)], 4),
            round(boot_means[int(0.975 * resamples)], 4),
        ],
        "bonferroniAlpha": round(0.05 / max(1, experiments_tested), 6),
    }


def _eval_portfolio_metrics(trades: list[dict[str, Any]], risk_per_trade_pct: float = 1.0) -> dict[str, Any]:
    """Mirror simulateChronologicalPortfolio (unconstrained) metrics used by runRollingWalkForward."""
    if not trades:
        return {"profitFactor": 0.0, "avgNetR": 0.0, "maxDrawdownPct": 0.0}

    by_exit = sorted(
        trades,
        key=lambda t: (int(t["exitTimestamp"]), int(t["entryTimestamp"]), str(t.get("id", ""))),
    )
    equity = 10000.0
    peak_equity = 10000.0
    max_dd_pct = 0.0
    gross_win_r = 0.0
    gross_loss_abs_r = 0.0
    sum_net_r = 0.0

    for t in by_exit:
        net_r = float(t["netR"])
        pnl = equity * (risk_per_trade_pct / 100.0) * net_r
        equity = max(0.01, equity + pnl)
        sum_net_r += net_r
        if net_r > 0:
            gross_win_r += net_r
        else:
            gross_loss_abs_r += abs(net_r)

        if equity >= peak_equity:
            peak_equity = equity
        else:
            dd = ((peak_equity - equity) / peak_equity) * 100.0
            if dd > max_dd_pct:
                max_dd_pct = dd

    pf = round(gross_win_r / gross_loss_abs_r, 4) if gross_loss_abs_r > 0 else (999.0 if gross_win_r > 0 else 0.0)
    avg_net_r = round(sum_net_r / len(by_exit), 4)
    return {
        "profitFactor": pf,
        "avgNetR": avg_net_r,
        "maxDrawdownPct": round(max_dd_pct, 4),
    }


def _median(vals: list[float]) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    mid = len(s) // 2
    return s[mid] if len(s) % 2 == 1 else (s[mid - 1] + s[mid]) / 2.0


def run_rolling_walk_forward(
    trades: list[dict[str, Any]],
    config: dict[str, Any],
) -> dict[str, Any]:
    """
    Python parity mirror of packages/core/src/rolling-walk-forward.ts:runRollingWalkForward.
    """
    from datetime import datetime, timezone

    day_ms = 86_400_000
    ordered = sorted(
        [t for t in trades if t.get("resolved", True) and not t.get("ambiguous", False)],
        key=lambda t: int(t["entryTimestamp"]),
    )
    if not ordered:
        return {
            "config": config,
            "totalFolds": 0,
            "evaluatedFolds": 0,
            "positiveFolds": 0,
            "positiveFoldPct": 0.0,
            "medianTestPf": 0.0,
            "worstTestPf": 0.0,
            "meanTestAvgNetR": 0.0,
            "testExpectancyDispersion": 0.0,
            "oosDegradationFromTrain": 0.0,
            "folds": [],
        }

    first_ts = int(ordered[0]["entryTimestamp"])
    last_ts = int(ordered[-1]["entryTimestamp"])
    mode = config.get("mode", "ROLLING")
    train_ms = int(config["trainDays"]) * day_ms
    val_ms = int(config["valDays"]) * day_ms
    test_ms = int(config["testDays"]) * day_ms
    step_ms = int(config["stepDays"]) * day_ms
    embargo_ms = int(config["embargoHours"]) * 3_600_000
    risk_pct = float(config.get("riskPerTradePct", 1.0))

    def _iso(ms: int) -> str:
        return datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")

    folds: list[dict[str, Any]] = []
    cursor = first_ts
    fold_index = 0

    while cursor + train_ms + val_ms + test_ms <= last_ts + day_ms:
        train_start = first_ts if mode == "EXPANDING" else cursor
        train_end = cursor + train_ms
        val_start = train_end + embargo_ms
        val_end = train_end + val_ms
        test_start = val_end + embargo_ms
        test_end = val_end + test_ms

        purged_count = 0
        train_set: list[dict[str, Any]] = []
        seen_events: set[str] = set()
        for t in ordered:
            ent = int(t["entryTimestamp"])
            ext = int(t["exitTimestamp"])
            if train_start <= ent < train_end:
                if ext > val_start:
                    purged_count += 1
                    continue
                train_set.append(t)
                seen_events.add(str(t["eventKey"]))

        val_set: list[dict[str, Any]] = []
        for t in ordered:
            ent = int(t["entryTimestamp"])
            ext = int(t["exitTimestamp"])
            if val_start <= ent < val_end:
                if str(t["eventKey"]) in seen_events or ext > test_start:
                    purged_count += 1
                    continue
                val_set.append(t)
                seen_events.add(str(t["eventKey"]))

        test_set: list[dict[str, Any]] = []
        for t in ordered:
            ent = int(t["entryTimestamp"])
            if test_start <= ent < test_end:
                if str(t["eventKey"]) in seen_events:
                    purged_count += 1
                    continue
                test_set.append(t)

        tr_p = _eval_portfolio_metrics(train_set, risk_pct)
        va_p = _eval_portfolio_metrics(val_set, risk_pct)
        te_p = _eval_portfolio_metrics(test_set, risk_pct)
        test_unique_symbols = len({str(t["symbol"]) for t in test_set})
        positive_fold = len(test_set) > 0 and te_p["avgNetR"] > 0
        fold_pass = len(test_set) >= 10 and te_p["profitFactor"] >= 1.0

        folds.append(
            {
                "foldIndex": fold_index,
                "trainStartIso": _iso(train_start),
                "trainEndIso": _iso(train_end),
                "valEndIso": _iso(val_end),
                "testEndIso": _iso(test_end),
                "trainTrades": len(train_set),
                "valTrades": len(val_set),
                "testTrades": len(test_set),
                "purgedCount": purged_count,
                "trainPf": tr_p["profitFactor"],
                "valPf": va_p["profitFactor"],
                "testPf": te_p["profitFactor"],
                "testAvgNetR": te_p["avgNetR"],
                "testMaxDrawdownPct": te_p["maxDrawdownPct"],
                "testUniqueSymbols": test_unique_symbols,
                "positiveFold": positive_fold,
                "foldPass": fold_pass,
            }
        )
        cursor += step_ms
        fold_index += 1

    active_folds = [f for f in folds if f["testTrades"] > 0]
    test_pfs = [f["testPf"] for f in active_folds]
    test_rs = [f["testAvgNetR"] for f in active_folds]
    train_pfs = [f["trainPf"] for f in active_folds]
    positive_folds = sum(1 for f in active_folds if f["positiveFold"])
    mean_test_avg_net_r = (sum(test_rs) / len(test_rs)) if test_rs else 0.0
    std_test_r = (
        math.sqrt(sum((v - mean_test_avg_net_r) ** 2 for v in test_rs) / len(test_rs))
        if test_rs
        else 0.0
    )
    mean_train_pf = (sum(train_pfs) / len(train_pfs)) if train_pfs else 0.0
    med_test_pf = _median(test_pfs)

    return {
        "config": config,
        "totalFolds": len(folds),
        "evaluatedFolds": len(active_folds),
        "positiveFolds": positive_folds,
        "positiveFoldPct": round((positive_folds / len(active_folds)) * 100.0, 2) if active_folds else 0.0,
        "medianTestPf": round(med_test_pf, 4),
        "worstTestPf": round(min(test_pfs), 4) if test_pfs else 0.0,
        "meanTestAvgNetR": round(mean_test_avg_net_r, 4),
        "testExpectancyDispersion": round(std_test_r, 4),
        "oosDegradationFromTrain": round(mean_train_pf - med_test_pf, 4),
        "folds": folds,
    }
