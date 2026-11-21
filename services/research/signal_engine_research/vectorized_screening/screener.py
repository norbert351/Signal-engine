from __future__ import annotations

import time
from typing import Any

import numpy as np
import pandas as pd

from .manifests import HypothesisManifest


VectorizedScreenResult = dict[str, Any]


def evaluate_signals_numpy(
    df: pd.DataFrame,
    signal_indices: np.ndarray,
    directions: np.ndarray,
    entries: np.ndarray,
    stops: np.ndarray,
    targets: np.ndarray,
    *,
    max_hold_bars: int = 48,
    cost_bps: float = 20.0,
    symbol: str = "UNKNOWN",
    timeframe: str = "1h",
) -> list[dict[str, Any]]:
    """
    Fast non-authoritative NumPy forward-window evaluator for pre-screening.
    Conservative tie-break: if both SL and TP hit in the same bar, SL wins.
    """
    if len(signal_indices) == 0:
        return []

    highs = df["high"].to_numpy(dtype=np.float64)
    lows = df["low"].to_numpy(dtype=np.float64)
    closes = df["close"].to_numpy(dtype=np.float64)
    close_ms = df["close_ms"].to_numpy(dtype=np.int64)
    n = len(df)
    trades: list[dict[str, Any]] = []
    last_exit_idx = -1

    for pos, idx in enumerate(signal_indices):
        idx_int = int(idx)
        if idx_int <= last_exit_idx or idx_int >= n - 1:
            continue
        direction = str(directions[pos])
        entry = float(entries[pos])
        sl = float(stops[pos])
        tp = float(targets[pos])
        risk = abs(entry - sl)
        if risk <= 0.0 or not np.isfinite(risk):
            continue

        end_idx = min(n - 1, idx_int + max_hold_bars)
        w_high = highs[idx_int + 1 : end_idx + 1]
        w_low = lows[idx_int + 1 : end_idx + 1]
        if len(w_high) == 0:
            continue

        if direction == "LONG":
            sl_hits = np.flatnonzero(w_low <= sl)
            tp_hits = np.flatnonzero(w_high >= tp)
        else:
            sl_hits = np.flatnonzero(w_high >= sl)
            tp_hits = np.flatnonzero(w_low <= tp)

        sl_rel = int(sl_hits[0]) if len(sl_hits) > 0 else None
        tp_rel = int(tp_hits[0]) if len(tp_hits) > 0 else None

        if sl_rel is not None and (tp_rel is None or sl_rel <= tp_rel):
            exit_rel = sl_rel
            gross_r = -1.0
            outcome = "STOP_LOSS"
        elif tp_rel is not None:
            exit_rel = tp_rel
            gross_r = abs(tp - entry) / risk
            outcome = "TAKE_PROFIT"
        else:
            exit_rel = len(w_high) - 1
            exit_px = float(closes[idx_int + 1 + exit_rel])
            gross_r = ((exit_px - entry) / risk) if direction == "LONG" else ((entry - exit_px) / risk)
            outcome = "TIME_STOP"

        exit_idx = idx_int + 1 + exit_rel
        last_exit_idx = exit_idx
        cost_r = ((cost_bps / 10_000.0) * entry) / risk
        net_r = gross_r - cost_r

        trades.append(
            {
                "symbol": symbol,
                "timeframe": timeframe,
                "direction": direction,
                "entryTimestamp": int(close_ms[idx_int]),
                "exitTimestamp": int(close_ms[exit_idx]),
                "entry": round(entry, 8),
                "stopLoss": round(sl, 8),
                "target": round(tp, 8),
                "grossR": round(float(gross_r), 6),
                "costR": round(float(cost_r), 6),
                "netR": round(float(net_r), 6),
                "outcome": outcome,
            }
        )

    return trades


def summarize_screen_trades(
    trades: list[dict[str, Any]],
    *,
    hypothesis_id: str,
    elapsed_seconds: float,
    train_ratio: float = 0.70,
) -> VectorizedScreenResult:
    if not trades:
        return {
            "authoritative": False,
            "hypothesisId": hypothesis_id,
            "totalTrades": 0,
            "uniqueSymbols": 0,
            "winRate": 0.0,
            "profitFactor": 0.0,
            "avgNetR": 0.0,
            "totalNetR": 0.0,
            "maxDrawdownR": 0.0,
            "trainTrades": 0,
            "trainPf": 0.0,
            "oosTrades": 0,
            "oosPf": 0.0,
            "elapsedSeconds": round(elapsed_seconds, 4),
            "trades": [],
        }

    ordered = sorted(trades, key=lambda t: t["entryTimestamp"])
    net_rs = np.array([t["netR"] for t in ordered], dtype=np.float64)

    def _pf(arr: np.ndarray) -> float:
        if len(arr) == 0:
            return 0.0
        gp = float(arr[arr > 0].sum())
        gl = float(np.abs(arr[arr < 0]).sum())
        if gl == 0.0:
            return 999.0 if gp > 0 else 0.0
        return gp / gl

    equity = np.cumsum(net_rs)
    peaks = np.maximum.accumulate(np.insert(equity, 0, 0.0))[1:]
    max_dd_r = float(np.max(peaks - equity)) if len(equity) > 0 else 0.0

    split_idx = max(1, int(len(ordered) * train_ratio))
    train_arr = net_rs[:split_idx]
    oos_arr = net_rs[split_idx:]

    return {
        "authoritative": False,
        "hypothesisId": hypothesis_id,
        "totalTrades": len(ordered),
        "uniqueSymbols": len({t["symbol"] for t in ordered}),
        "winRate": round(float((net_rs > 0).mean()), 4),
        "profitFactor": round(_pf(net_rs), 4),
        "avgNetR": round(float(net_rs.mean()), 4),
        "totalNetR": round(float(net_rs.sum()), 4),
        "maxDrawdownR": round(max_dd_r, 4),
        "trainTrades": int(len(train_arr)),
        "trainPf": round(_pf(train_arr), 4),
        "oosTrades": int(len(oos_arr)),
        "oosPf": round(_pf(oos_arr), 4),
        "elapsedSeconds": round(elapsed_seconds, 4),
        "trades": ordered,
    }


def run_vectorized_screen(
    df: pd.DataFrame,
    signal_fn: Any,
    manifest: HypothesisManifest,
    *,
    extra_data: dict[str, pd.DataFrame] | None = None,
) -> VectorizedScreenResult:
    """
    Execute a non-authoritative vectorized pre-screen across all (symbol, timeframe)
    partitions matching manifest.timeframe.
    """
    t0 = time.perf_counter()
    all_trades: list[dict[str, Any]] = []

    sub = df[df["timeframe"] == manifest.timeframe]
    for symbol, grp in sub.groupby("symbol", sort=True):
        sym_df = grp.sort_values("open_ms").reset_index(drop=True)
        sym_extra = extra_data.get(str(symbol)) if extra_data else None
        sig_payload = signal_fn(sym_df, manifest, sym_extra)
        if sig_payload is None or len(sig_payload["indices"]) == 0:
            continue
        trades = evaluate_signals_numpy(
            sym_df,
            sig_payload["indices"],
            sig_payload["directions"],
            sig_payload["entries"],
            sig_payload["stops"],
            sig_payload["targets"],
            max_hold_bars=manifest.max_hold_bars,
            cost_bps=manifest.cost_bps,
            symbol=str(symbol),
            timeframe=manifest.timeframe,
        )
        all_trades.extend(trades)

    elapsed = time.perf_counter() - t0
    return summarize_screen_trades(
        all_trades,
        hypothesis_id=manifest.hypothesis_id,
        elapsed_seconds=elapsed,
    )


def benchmark_vectorized_vs_loop(
    df: pd.DataFrame,
    signal_fn: Any,
    manifest: HypothesisManifest,
) -> dict[str, Any]:
    """Compare vectorized NumPy pre-screening speed vs pure-Python row loop."""
    t0 = time.perf_counter()
    vec_res = run_vectorized_screen(df, signal_fn, manifest)
    vec_s = time.perf_counter() - t0

    t1 = time.perf_counter()
    sub = df[df["timeframe"] == manifest.timeframe]
    loop_trades = 0
    for _, grp in sub.groupby("symbol", sort=True):
        sym_df = grp.sort_values("open_ms").reset_index(drop=True)
        records = sym_df.to_dict("records")
        # Pure-Python rolling high/low check baseline
        n = len(records)
        for i in range(20, n - 1):
            window_low = min(float(records[j]["low"]) for j in range(i - 20, i))
            window_high = max(float(records[j]["high"]) for j in range(i - 20, i))
            c = float(records[i]["close"])
            if float(records[i]["low"]) < window_low and c > window_low:
                loop_trades += 1
            elif float(records[i]["high"]) > window_high and c < window_high:
                loop_trades += 1
    loop_s = time.perf_counter() - t1

    return {
        "vectorizedSeconds": round(vec_s, 4),
        "pythonLoopSeconds": round(loop_s, 4),
        "speedupFactor": round(loop_s / max(1e-6, vec_s), 2),
        "vectorizedTrades": vec_res["totalTrades"],
        "loopCandidateEvents": loop_trades,
        "barsScanned": int(len(sub)),
    }
