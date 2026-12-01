#!/usr/bin/env python3
"""
Trade-Level Evidence Materialization, Chronological Equity Replay,
Deterministic Clustering & Cluster-Adjusted Statistical Validation Runner.
- Reuses run_nextgen_backtests.py & run_signal_quality_research.py (zero simulation duplication).
- Single-instance flock + nice(10) + resource preflight + atomic JSON writes.
- Pure read-only research: never modifies EXP-08/09/10, TONUSDT, or production DB.
"""

from __future__ import annotations

import argparse
import bisect
import fcntl
import hashlib
import json
import math
import os
import random
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import backfill_nextgen_history as bf
import evidence_reliability as er
import freeze_nextgen_specs as fn
import freeze_signal_quality_hypotheses as fsq
import run_nextgen_backtests as rb
import run_signal_quality_research as rsq

OUT_DIR = ROOT / "research" / "trade_evidence_programme"
COMPLETION_DIR = ROOT / "research" / "trade_evidence_completion"
RELIABILITY_DIR = ROOT / "research" / "evidence_reliability"
LOCK_PATH = Path("/tmp/se-trade-evidence-programme.lock")
REPLAY_VERSION = "replay-v2"
CLUSTER_VERSION = "cluster-v2"
EXCURSION_VERSION = "excursion-v2"
BOOTSTRAP_SEED = 42
BOOTSTRAP_ITERS = 1000


def atomic_write_json(target: Path, payload: Any) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".tmp_te_", suffix=".json", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(payload, indent=2) + "\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_name, target)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def iso_utc(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).isoformat()


def compute_exit_price(t: rb.Trade) -> float | None:
    if t.exit_reason == "TP":
        return round(t.tp_price, 8)
    if t.exit_reason in ("SL", "AMBIGUOUS_SL"):
        return round(t.sl_price, 8)
    sign = 1.0 if t.direction == "LONG" else -1.0
    stop_dist = t.entry_price * max(t.stop_pct, 1e-6)
    return round(t.entry_price + sign * t.gross_r * stop_dist, 8)


def reconstruct_excursion_and_exit_regime(
    t: rb.Trade,
    sym_bars: list[rb.Bar],
    sym_times: list[int],
    btc_reg_map: dict[int, str],
) -> dict[str, Any]:
    """Reconstructs MFE, MAE, and causal exit regime strictly within [entry_ms, exit_ms]."""
    dist = abs(t.entry_price - t.sl_price)
    if dist <= 1e-12 or t.exit_ms < t.entry_ms or t.entry_price <= 0:
        return {
            "mfePrice": None,
            "maePrice": None,
            "mfeR": None,
            "maeR": None,
            "reconstructionStatus": "INVALID_TRADE_LIFECYCLE",
            "sourceCandleCount": 0,
            "missingCandleCount": 0,
            "ambiguityReason": None,
            "exitRegime": None,
            "exitRegimeTimestamp": None,
            "exitRegimeEngineVersion": "btc-regime-causal-v1",
            "exitRegimeStatus": "UNAVAILABLE",
            "exitRegimeReason": "INVALID_TRADE_LIFECYCLE",
        }

    lo = bisect.bisect_left(sym_times, t.entry_ms)
    hi = bisect.bisect_right(sym_times, t.exit_ms)
    window = sym_bars[lo:hi]
    if not window:
        return {
            "mfePrice": None,
            "maePrice": None,
            "mfeR": None,
            "maeR": None,
            "reconstructionStatus": "INSUFFICIENT_CANDLE_DATA",
            "sourceCandleCount": 0,
            "missingCandleCount": 0,
            "ambiguityReason": None,
            "exitRegime": None,
            "exitRegimeTimestamp": None,
            "exitRegimeEngineVersion": "btc-regime-causal-v1",
            "exitRegimeStatus": "INSUFFICIENT_CANDLE_DATA",
            "exitRegimeReason": "NO_CANDLES_IN_HOLDING_WINDOW",
        }

    period_ms = rb.PERIOD_MS[t.timeframe]
    expected_cnt = ((t.exit_ms - t.entry_ms) // period_ms) + 1
    missing_cnt = max(0, expected_cnt - len(window))

    def _win_stats(bars: list[rb.Bar]) -> tuple[float, float, float, float]:
        if not bars:
            return 0.0, 0.0, 0.0, 0.0
        mx = max(b.high for b in bars)
        mn = min(b.low for b in bars)
        if t.direction == "LONG":
            fp = max(0.0, mx - t.entry_price)
            ap = max(0.0, t.entry_price - mn)
        else:
            fp = max(0.0, t.entry_price - mn)
            ap = max(0.0, mx - t.entry_price)
        return fp, ap, round(fp / dist, 4), round(ap / dist, 4)

    all_fp, all_ap, all_fr, all_ar = _win_stats(window)
    _, _, pre_fr, pre_ar = _win_stats(window[:-1])

    if t.direction == "LONG":
        sl_hit = window[-1].low <= t.sl_price
        tp_hit = window[-1].high >= t.tp_price
    else:
        sl_hit = window[-1].high >= t.sl_price
        tp_hit = window[-1].low <= t.tp_price

    ambiguous = t.exit_reason == "AMBIGUOUS_SL" or (sl_hit and tp_hit)
    mfe_lo, mfe_hi = pre_fr, all_fr
    mae_lo, mae_hi = pre_ar, all_ar

    if ambiguous:
        recon_status = "INTRABAR_ORDER_AMBIGUOUS"
        amb_reason = "BOTH_SL_AND_TP_BREACHED_IN_EXIT_CANDLE"
        mfe_status, mae_status = "AMBIGUOUS", "AMBIGUOUS"
        mfe_r, mae_r, mfe_p, mae_p = None, None, None, None
        exc_reason = "AMBIGUOUS_INTRABAR_SL_TP"
    elif t.exit_reason == "SL":
        recon_status = "PARTIALLY_RECONSTRUCTED"
        amb_reason = None
        mae_lo = round(max(pre_ar, 1.0), 4)
        mae_hi = round(max(mae_lo, all_ar), 4)
        mfe_status, mae_status = "BOUNDED", "BOUNDED"
        mfe_r, mae_r, mfe_p, mae_p = None, None, None, None
        exc_reason = "SL_EXIT_CANDLE_POST_EXIT_WICK_EXCLUDED_AS_EXACT"
    elif t.exit_reason == "TP":
        recon_status = "PARTIALLY_RECONSTRUCTED"
        amb_reason = None
        target_r = round(abs(t.tp_price - t.entry_price) / dist, 4)
        mfe_lo = round(max(pre_fr, target_r), 4)
        mfe_hi = round(max(mfe_lo, all_fr), 4)
        mfe_status, mae_status = "BOUNDED", "BOUNDED"
        mfe_r, mae_r, mfe_p, mae_p = None, None, None, None
        exc_reason = "TP_EXIT_CANDLE_POST_EXIT_WICK_EXCLUDED_AS_EXACT"
    elif missing_cnt > 0:
        recon_status = "PARTIALLY_RECONSTRUCTED"
        amb_reason = None
        mfe_status, mae_status = "BOUNDED", "BOUNDED"
        mfe_r, mae_r, mfe_p, mae_p = None, None, None, None
        exc_reason = "MISSING_CANDLES_IN_HOLDING_WINDOW"
    else:
        recon_status = "RECONSTRUCTED"
        amb_reason = None
        mfe_status, mae_status = "EXACT", "EXACT"
        mfe_p, mae_p, mfe_r, mae_r = round(all_fp, 8), round(all_ap, 8), all_fr, all_ar
        exc_reason = "EXACT_CLOSED_CANDLE_HOLDING_WINDOW"

    exit_reg = btc_reg_map.get(t.exit_ms)
    return {
        "mfePrice": mfe_p,
        "maePrice": mae_p,
        "mfeR": mfe_r,
        "maeR": mae_r,
        "mfeStatus": mfe_status,
        "maeStatus": mae_status,
        "mfeLowerBoundR": mfe_lo,
        "mfeUpperBoundR": mfe_hi,
        "maeLowerBoundR": mae_lo,
        "maeUpperBoundR": mae_hi,
        "excursionReason": exc_reason,
        "reconstructionStatus": recon_status,
        "sourceCandleCount": len(window),
        "firstIncludedCandleTime": iso_utc(window[0].open_ms),
        "lastIncludedCandleTime": iso_utc(window[-1].open_ms),
        "missingCandleCount": missing_cnt,
        "ambiguityReason": amb_reason,
        "exitRegime": exit_reg,
        "exitRegimeTimestamp": iso_utc(t.exit_ms) if exit_reg else None,
        "exitRegimeEngineVersion": "btc-regime-causal-v1",
        "exitRegimeStatus": "RECONSTRUCTED" if exit_reg else "INSUFFICIENT_CANDLE_DATA",
        "exitRegimeReason": "CAUSAL_BTC_REGIME_AT_EXIT" if exit_reg else "EXIT_TIMESTAMP_NOT_IN_BTC_REGIME_MAP",
    }


def trade_to_canonical(
    idx: int,
    strategy_id: str,
    strategy_version: str,
    config_hash: str,
    t: rb.Trade,
    evidence_source: str,
    recon: dict[str, Any] | None = None,
) -> dict[str, Any]:
    net20 = rb.net_r_for_cost(t, 20.0)
    net30 = rb.net_r_for_cost(t, 30.0)
    period_h = rb.PERIOD_MS[t.timeframe] / 3_600_000.0
    hold_h = max(period_h, t.hold_bars * period_h)
    funding_bps = 1.0 * (hold_h / 8.0)
    funding_r = (funding_bps / 10_000.0) / max(t.stop_pct, 1e-6)
    cost20_r = (20.0 / 10_000.0) / max(t.stop_pct, 1e-6)

    raw_id = f"{strategy_id}:{config_hash}:{t.symbol}:{t.timeframe}:{t.direction}:{t.entry_ms}:{idx}"
    trade_id = hashlib.sha256(raw_id.encode()).hexdigest()[:16]
    exit_price = compute_exit_price(t)
    payload_core = {
        "tradeId": trade_id,
        "strategyId": strategy_id,
        "configHash": config_hash,
        "symbol": t.symbol,
        "timeframe": t.timeframe,
        "direction": t.direction,
        "entryTimestamp": iso_utc(t.entry_ms),
        "exitTimestamp": iso_utc(t.exit_ms),
        "entryPrice": round(t.entry_price, 8),
        "exitPrice": exit_price,
        "initialStopPrice": round(t.sl_price, 8),
        "grossReturnR": round(t.gross_r, 6),
        "netReturnR": round(net20, 6),
        "lifecycleStatus": "CLOSED",
    }
    imm_hash = hashlib.sha256(json.dumps(payload_core, sort_keys=True).encode()).hexdigest()[:16]

    recon_data = recon or {
        "mfePrice": None,
        "maePrice": None,
        "mfeR": None,
        "maeR": None,
        "reconstructionStatus": "UNAVAILABLE",
        "sourceCandleCount": 0,
        "missingCandleCount": 0,
        "ambiguityReason": None,
        "exitRegime": None,
        "exitRegimeTimestamp": None,
        "exitRegimeEngineVersion": "btc-regime-causal-v1",
        "exitRegimeStatus": "UNAVAILABLE",
        "exitRegimeReason": "NO_RECON_DATA",
    }
    missing_reasons: list[str] = []
    if recon_data["mfeR"] is None:
        missing_reasons.append("MFE_UNAVAILABLE")
    if recon_data["maeR"] is None:
        missing_reasons.append("MAE_UNAVAILABLE")
    if recon_data["exitRegime"] is None:
        missing_reasons.append("EXIT_REGIME_UNAVAILABLE")
    if recon_data["missingCandleCount"] > 0:
        missing_reasons.append(f"MISSING_CANDLES:{recon_data['missingCandleCount']}")

    return {
        **payload_core,
        "strategyVersion": strategy_version,
        "experimentId": None,
        "targetPrice": round(t.tp_price, 8),
        "netReturnR30bps": round(net30, 6),
        "feesR": round(cost20_r, 6),
        "slippageR": 0.0,
        "fundingR": round(funding_r, 6),
        "mfePrice": recon_data["mfePrice"],
        "maePrice": recon_data["maePrice"],
        "mfeR": recon_data["mfeR"],
        "maeR": recon_data["maeR"],
        "mfeStatus": recon_data.get("mfeStatus", "UNAVAILABLE"),
        "maeStatus": recon_data.get("maeStatus", "UNAVAILABLE"),
        "mfeLowerBoundR": recon_data.get("mfeLowerBoundR"),
        "mfeUpperBoundR": recon_data.get("mfeUpperBoundR"),
        "maeLowerBoundR": recon_data.get("maeLowerBoundR"),
        "maeUpperBoundR": recon_data.get("maeUpperBoundR"),
        "excursionReason": recon_data.get("excursionReason"),
        "reconstructionStatus": recon_data["reconstructionStatus"],
        "sourceCandleCount": recon_data["sourceCandleCount"],
        "ambiguityReason": recon_data["ambiguityReason"],
        "entryRegime": t.btc_regime,
        "exitRegime": recon_data["exitRegime"],
        "exitRegimeTimestamp": recon_data["exitRegimeTimestamp"],
        "exitRegimeEngineVersion": recon_data["exitRegimeEngineVersion"],
        "exitRegimeStatus": recon_data["exitRegimeStatus"],
        "exitRegimeReason": recon_data["exitRegimeReason"],
        "entrySignalId": None,
        "evidenceSnapshotId": None,
        "clusterId": None,
        "split": t.split,
        "outcome": "WIN" if net20 > 0 else "LOSS",
        "exitReason": t.exit_reason,
        "entryMs": t.entry_ms,
        "exitMs": t.exit_ms,
        "evidenceSource": evidence_source,
        "missingDataReasons": missing_reasons,
        "immutableHash": imm_hash,
    }


def replay_chronological(
    records: list[dict[str, Any]],
    max_open: int = 5,
    max_same_dir: int = 2,
    initial_capital: float = 100_000.0,
    risk_pct: float = 0.01,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    by_entry = sorted(
        records,
        key=lambda r: (r["entryMs"], r["symbol"], r["exitMs"], r["tradeId"]),
    )
    admitted: list[dict[str, Any]] = []
    active: list[dict[str, Any]] = []
    excluded: dict[str, int] = {}

    for r in by_entry:
        active = [a for a in active if a["exitMs"] > r["entryMs"]]
        if len(active) >= max_open:
            excluded["PORTFOLIO_MAX_CONCURRENT_CAP"] = excluded.get("PORTFOLIO_MAX_CONCURRENT_CAP", 0) + 1
            continue
        if sum(1 for a in active if a["direction"] == r["direction"]) >= max_same_dir:
            excluded["PORTFOLIO_SAME_DIRECTION_CAP"] = excluded.get("PORTFOLIO_SAME_DIRECTION_CAP", 0) + 1
            continue
        active.append(r)
        admitted.append({**r, "concurrentOpenAtEntry": len(active)})

    by_exit = sorted(
        admitted,
        key=lambda r: (r["exitMs"], r["entryMs"], r["symbol"], r["tradeId"]),
    )

    eq = initial_capital
    peak = initial_capital
    peak_ms = by_exit[0]["exitMs"] if by_exit else 0
    dd_start_ms: int | None = None
    max_dd = 0.0
    max_dd_dur = 0
    max_rec_dur = 0
    cum_net = 0.0
    cum_gross = 0.0
    consec_loss = 0
    max_consec_loss = 0
    max_conc_obs = 0
    per_symbol: dict[str, dict[str, Any]] = {}
    per_regime: dict[str, list[float]] = {}
    by_split: dict[str, list[dict[str, Any]]] = {}

    for r in by_exit:
        net_r = r["netReturnR"]
        gross_r = r["grossReturnR"]
        cum_net += net_r
        cum_gross += gross_r
        eq = max(1e-6, eq * (1.0 + net_r * risk_pct))
        max_conc_obs = max(max_conc_obs, r["concurrentOpenAtEntry"])

        if eq >= peak:
            if dd_start_ms is not None:
                max_rec_dur = max(max_rec_dur, r["exitMs"] - dd_start_ms)
                dd_start_ms = None
            peak = eq
            peak_ms = r["exitMs"]
        else:
            if dd_start_ms is None:
                dd_start_ms = peak_ms
            dd_pct = ((peak - eq) / peak) * 100.0
            max_dd = max(max_dd, dd_pct)
            max_dd_dur = max(max_dd_dur, r["exitMs"] - dd_start_ms)

        if net_r < 0:
            consec_loss += 1
            max_consec_loss = max(max_consec_loss, consec_loss)
        else:
            consec_loss = 0

        ps = per_symbol.setdefault(r["symbol"], {"trades": 0, "netR": 0.0})
        ps["trades"] += 1
        ps["netR"] = round(ps["netR"] + net_r, 4)
        per_regime.setdefault(r["entryRegime"] or "UNKNOWN", []).append(net_r)
        by_split.setdefault(r.get("split") or "UNSPECIFIED", []).append(r)

    n = len(by_exit)
    nets = [r["netReturnR"] for r in by_exit]
    gross_list = [r["grossReturnR"] for r in by_exit]
    gw = sum(x for x in nets if x > 0)
    gl = abs(sum(x for x in nets if x < 0))
    pf = (gw / gl) if gl > 0 else (99.0 if gw > 0 else 0.0)

    def summarize_rs(rs: list[float]) -> dict[str, Any]:
        if not rs:
            return {"trades": 0, "expectancyR": None, "profitFactor": None}
        w = sum(x for x in rs if x > 0)
        l = abs(sum(x for x in rs if x < 0))
        return {
            "trades": len(rs),
            "expectancyR": round(sum(rs) / len(rs), 4),
            "profitFactor": round((w / l) if l > 0 else (99.0 if w > 0 else 0.0), 4),
        }

    summary = {
        "replayVersion": REPLAY_VERSION,
        "hypotheticalOnly": True,
        "actualAccountExposureKnown": False,
        "assumptions": {
            "initialCapitalUsd": initial_capital,
            "riskPerTradePct": risk_pct,
            "maxConcurrentOpen": max_open,
            "maxSameDirection": max_same_dir,
        },
        "inputTradeCount": len(records),
        "acceptedTradeCount": n,
        "excludedTradeCount": len(records) - n,
        "exclusionReasons": excluded,
        "finalEquityUsd": round(eq, 2),
        "cumulativeNetR": round(cum_net, 4),
        "cumulativeGrossR": round(cum_gross, 4),
        "grossExpectancyR": round(sum(gross_list) / n, 4) if n else None,
        "netExpectancyR": round(sum(nets) / n, 4) if n else None,
        "profitFactor": round(pf, 4) if n else None,
        "winRate": round(sum(1 for x in nets if x > 0) / n, 4) if n else None,
        "maxDrawdownPct": round(max_dd, 4),
        "maxDrawdownDurationHours": round(max_dd_dur / 3_600_000.0, 1),
        "maxRecoveryDurationHours": round(max_rec_dur / 3_600_000.0, 1),
        "maxConsecutiveLosses": max_consec_loss,
        "maxConcurrentOpenObserved": max_conc_obs,
        "perSymbolCount": len(per_symbol),
        "perRegime": {k: summarize_rs(v) for k, v in sorted(per_regime.items())},
        "bySplit": {k: summarize_rs([x["netReturnR"] for x in v]) for k, v in sorted(by_split.items())},
    }
    return summary, by_exit


def cluster_and_bootstrap(
    strategy_id: str,
    records: list[dict[str, Any]],
    method: str = "TIME_WINDOW",
    window_ms: int = 4 * 3_600_000,
    regime: str | None = None,
) -> dict[str, Any]:
    if not records:
        return {
            "strategyId": strategy_id,
            "regime": regime,
            "rawTradeCount": 0,
            "clusterCount": 0,
            "effectiveSampleSize": None,
            "meanNetR": None,
            "standardError": None,
            "confidenceLevel": 0.95,
            "lowerBound": None,
            "upperBound": None,
            "method": "INSUFFICIENT_CLUSTERS",
            "clusterMethod": method,
            "evidenceStatus": "UNAVAILABLE",
        }

    groups: dict[str, list[float]] = {}
    active_sym: dict[str, tuple[int, str]] = {}
    ordered = sorted(records, key=lambda r: (r["entryMs"], r["tradeId"]))
    for r in ordered:
        ems = r["entryMs"]
        xms = r["exitMs"]
        if method == "TIME_WINDOW":
            cid = f"tw-{ems // window_ms}"
        elif method == "MARKET_EVENT":
            reg = r.get("entryRegime") or "UNKNOWN"
            cid = f"me-{reg}-{r['direction']}-{ems // window_ms}" if reg != "UNKNOWN" else "UNKNOWN"
        else:
            prev = active_sym.get(r["symbol"])
            if prev and ems < prev[0]:
                cid = prev[1]
                if xms > prev[0]:
                    active_sym[r["symbol"]] = (xms, cid)
            else:
                cid = f"so-{r['symbol']}-{ems}"
                active_sym[r["symbol"]] = (xms, cid)
        groups.setdefault(cid, []).append(r["netReturnR"])

    clusters = list(groups.values())
    c_count = len(clusters)
    all_r = [r["netReturnR"] for r in ordered]
    raw_n = len(all_r)
    raw_mean = sum(all_r) / raw_n
    largest = max(len(g) for g in clusters)
    avg_size = raw_n / c_count

    # Design-effect effective sample size via ANOVA-like ICC proxy + bounded unequal-cluster Kish adjustment
    if c_count >= 2 and raw_n > c_count:
        var_total = sum((x - raw_mean) ** 2 for x in all_r) / (raw_n - 1)
        if var_total > 1e-12:
            between = sum(len(g) * ((sum(g) / len(g)) - raw_mean) ** 2 for g in clusters) / (c_count - 1)
            icc = max(0.0, min(0.95, (between - var_total) / (between + (avg_size - 1) * var_total + 1e-12)))
        else:
            icc = 0.0
        equal_n_eff = min(float(raw_n), raw_n / (1.0 + max(0.0, avg_size - 1.0) * icc))
        sizes = [len(g) for g in clusters]
        size_var = sum((m - avg_size) ** 2 for m in sizes) / (c_count - 1)
        cv2 = size_var / (avg_size * avg_size) if avg_size > 0 else 0.0
        deff_kish = 1.0 + max(0.0, (cv2 + 1.0) * avg_size - 1.0) * icc
        n_eff = max(float(min(raw_n, c_count)), min(float(raw_n), raw_n / max(1.0, deff_kish)))
    else:
        equal_n_eff = float(c_count)
        n_eff = float(c_count)

    if c_count < 5:
        return {
            "strategyId": strategy_id,
            "regime": regime,
            "rawTradeCount": raw_n,
            "clusterCount": c_count,
            "avgClusterSize": round(avg_size, 2),
            "largestClusterSize": largest,
            "effectiveSampleSize": None,
            "meanNetR": round(raw_mean, 4),
            "standardError": None,
            "confidenceLevel": 0.95,
            "lowerBound": None,
            "upperBound": None,
            "method": "INSUFFICIENT_CLUSTERS",
            "clusterMethod": method,
            "evidenceStatus": "INSUFFICIENT",
        }

    boot = er.run_canonical_cluster_bootstrap(
        clusters,
        seed=BOOTSTRAP_SEED,
        seq=1,
        iterations=BOOTSTRAP_ITERS,
        confidence_level=0.95,
    )
    se = boot["standardError"] or 0.0
    lo = boot["lowerBound"] if boot["lowerBound"] is not None else raw_mean
    hi = boot["upperBound"] if boot["upperBound"] is not None else raw_mean

    status = "ADEQUATE"
    if raw_n < 15 or c_count < 5 or n_eff < 15:
        status = "INSUFFICIENT"
    elif raw_n < 30 or c_count < 10 or n_eff < 20:
        status = "LIMITED"

    return {
        "strategyId": strategy_id,
        "regime": regime,
        "rawTradeCount": raw_n,
        "clusterCount": c_count,
        "avgClusterSize": round(avg_size, 2),
        "largestClusterSize": largest,
        "effectiveSampleSize": round(n_eff, 1),
        "equalSizeNEff": round(equal_n_eff, 1),
        "effectiveSampleSizeMethod": "UNEQUAL_CLUSTER_KISH_DEFF",
        "meanNetR": round(raw_mean, 4),
        "standardError": round(se, 4),
        "confidenceLevel": 0.95,
        "lowerBound": round(lo, 4),
        "upperBound": round(hi, 4),
        "method": "CLUSTER_BOOTSTRAP_PCG32",
        "prngAlgorithm": "PCG32-XSH-RR",
        "prngVersion": "pcg32-v1",
        "bootstrapSpecVersion": "boot-v1",
        "clusterMethod": method,
        "bootstrapIterations": BOOTSTRAP_ITERS,
        "seed": BOOTSTRAP_SEED,
        "evidenceStatus": status,
    }


def main() -> int:
    try:
        os.nice(10)
    except OSError:
        pass

    lock_f = LOCK_PATH.open("w")
    try:
        fcntl.flock(lock_f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another trade evidence run is active.", file=sys.stderr)
        return 0

    try:
        ok, pre = bf.check_preflight()
        if not ok:
            print(f"Preflight blocked: {pre}", file=sys.stderr)
            return 2

        sq_bundle = json.loads((ROOT / "research" / "signal_quality" / "strategy_hypotheses.json").read_text())
        tb_bundle = json.loads((ROOT / "research" / "crypto_next_generation" / "strategy_specs.json").read_text())
        sq_hyps = sq_bundle["hypotheses"]
        ta_intraday = [s for s in tb_bundle["strategies"] if s["track"] == "TRACK_A_INTRADAY"]
        tb_swing = [s for s in tb_bundle["strategies"] if s["track"] == "TRACK_B_SWING"]

        sq_val = json.loads((ROOT / "research" / "signal_quality" / "validation_results.json").read_text())
        ta_val = json.loads((ROOT / "research" / "crypto_next_generation" / "track_a_intraday_results.json").read_text())
        tb_val = json.loads((ROOT / "research" / "crypto_next_generation" / "track_b_swing_results.json").read_text())
        agg_lookup: dict[str, dict[str, Any]] = {}
        for r in (
            sq_val.get("intradayResults", [])
            + sq_val.get("swingResults", [])
            + ta_val.get("results", [])
            + tb_val.get("results", [])
        ):
            agg_lookup[r["strategyId"]] = r

        all_specs = sq_hyps + ta_intraday + tb_swing
        tfs = sorted(
            {s["timeframe"] for s in all_specs}
            | {s.get("htfTimeframe", s["timeframe"]) for s in all_specs}
        )
        syms = sorted(set(fsq.SYMBOLS) | set(tb_bundle.get("symbols", fsq.SYMBOLS)))
        cache: dict[tuple[str, str], list[rb.Bar]] = {}
        sym_times: dict[tuple[str, str], list[int]] = {}
        for sym in syms:
            for tf in tfs:
                bars_list = rb.load_candles(sym, tf)
                cache[(sym, tf)] = bars_list
                sym_times[(sym, tf)] = [b.open_ms for b in bars_list]
        btc_regs = {tf: rb.btc_regime_map(cache[("BTCUSDT", tf)]) for tf in tfs}

        RELIABILITY_DIR.mkdir(parents=True, exist_ok=True)
        import time as _time
        t_start = _time.perf_counter()
        btc_1h = cache.get(("BTCUSDT", "1h"), [])
        fixed_boundaries = None
        if btc_1h:
            n_b = len(btc_1h)
            fixed_boundaries = {
                "boundaryVersion": "fixed-utc-v1",
                "trainStartMs": btc_1h[0].open_ms,
                "trainEndMs": btc_1h[int(n_b * 0.50) - 1].open_ms,
                "valStartMs": btc_1h[int(n_b * 0.50)].open_ms,
                "valEndMs": btc_1h[int(n_b * 0.75) - 1].open_ms,
                "oosStartMs": btc_1h[int(n_b * 0.75)].open_ms,
                "oosEndMs": btc_1h[-1].open_ms,
            }
        t_snap0 = _time.perf_counter()
        snapshot_manifest = er.create_snapshot_manifest(
            "signal_engine_staging.market_candles",
            cache,
            rb.PERIOD_MS,
            datetime.now(timezone.utc).isoformat(),
            boundaries=fixed_boundaries,
        )
        t_snap_s = round(_time.perf_counter() - t_snap0, 3)

        OUT_DIR.mkdir(parents=True, exist_ok=True)
        COMPLETION_DIR.mkdir(parents=True, exist_ok=True)
        jsonl_path = OUT_DIR / "trade_evidence.jsonl"
        tmp_jsonl = OUT_DIR / ".tmp_trade_evidence.jsonl"

        import_rows = []
        replay_rows = []
        cluster_rows = []
        stats_rows = []
        regime_rows = []
        track_a_rows = []
        recon_exceptions: list[dict[str, Any]] = []
        manual_fixtures: list[dict[str, Any]] = []
        recon_counts: dict[str, int] = {}
        mfe_status_counts: dict[str, int] = {}
        mae_status_counts: dict[str, int] = {}
        exit_regime_counts: dict[str, int] = {}
        total_trades_exported = 0
        mfe_reconstructed = 0
        mae_reconstructed = 0
        exit_regime_reconstructed = 0

        with tmp_jsonl.open("w", encoding="utf-8") as jf:
            for spec in all_specs:
                sid = spec["strategyId"]
                ver = spec.get("version", "1.0.0")
                chash = spec["configHash"]
                tf = spec["timeframe"]
                htf_tf = spec.get("htfTimeframe", tf)
                is_sq = sid.startswith("SQ-")
                is_ta = spec.get("track") == "TRACK_A_INTRADAY"
                raw_trades: list[rb.Trade] = []
                for sym in syms:
                    if is_sq:
                        raw_trades.extend(
                            rsq.eval_sq_symbol(sid, sym, tf, cache[(sym, tf)], cache[(sym, htf_tf)], htf_tf, btc_regs[tf], 1.0)
                        )
                    else:
                        raw_trades.extend(
                            rb.evaluate_symbol_strategy(sid, sym, tf, cache[(sym, tf)], cache[(sym, htf_tf)], htf_tf, btc_regs[tf], 1.0)
                        )

                canonical = []
                for i, t in enumerate(raw_trades):
                    recon = reconstruct_excursion_and_exit_regime(
                        t, cache[(t.symbol, tf)], sym_times[(t.symbol, tf)], btc_regs[tf]
                    )
                    rec = trade_to_canonical(
                        i, sid, ver, chash, t,
                        "run_signal_quality_research.py" if is_sq else "run_nextgen_backtests.py",
                        recon=recon,
                    )
                    canonical.append(rec)
                    jf.write(json.dumps(rec) + "\n")

                    rs = rec["reconstructionStatus"]
                    recon_counts[rs] = recon_counts.get(rs, 0) + 1
                    ms = rec.get("mfeStatus", "UNAVAILABLE")
                    mas = rec.get("maeStatus", "UNAVAILABLE")
                    mfe_status_counts[ms] = mfe_status_counts.get(ms, 0) + 1
                    mae_status_counts[mas] = mae_status_counts.get(mas, 0) + 1
                    if rec["mfeR"] is not None:
                        mfe_reconstructed += 1
                    if rec["maeR"] is not None:
                        mae_reconstructed += 1
                    if rec["exitRegime"] is not None:
                        exit_regime_reconstructed += 1
                        exit_regime_counts[rec["exitRegime"]] = exit_regime_counts.get(rec["exitRegime"], 0) + 1
                    if rs != "RECONSTRUCTED" and len(recon_exceptions) < 200:
                        recon_exceptions.append({
                            "tradeId": rec["tradeId"],
                            "strategyId": sid,
                            "symbol": rec["symbol"],
                            "timeframe": tf,
                            "status": rs,
                            "ambiguityReason": rec["ambiguityReason"],
                            "missingDataReasons": rec["missingDataReasons"],
                        })
                    if len(manual_fixtures) < 25 and (
                        (len(manual_fixtures) % 4 == 0 and t.direction == "LONG")
                        or (len(manual_fixtures) % 4 == 1 and t.direction == "SHORT")
                        or (len(manual_fixtures) % 4 == 2 and t.exit_reason in ("AMBIGUOUS_SL", "SL"))
                        or (len(manual_fixtures) % 4 == 3 and t.exit_reason == "TP")
                    ):
                        manual_fixtures.append({
                            "tradeId": rec["tradeId"],
                            "strategyId": sid,
                            "symbol": rec["symbol"],
                            "timeframe": tf,
                            "direction": rec["direction"],
                            "entryPrice": rec["entryPrice"],
                            "initialStopPrice": rec["initialStopPrice"],
                            "targetPrice": rec["targetPrice"],
                            "exitReason": rec["exitReason"],
                            "mfePrice": rec["mfePrice"],
                            "maePrice": rec["maePrice"],
                            "mfeR": rec["mfeR"],
                            "maeR": rec["maeR"],
                            "reconstructionStatus": rec["reconstructionStatus"],
                            "exitRegime": rec["exitRegime"],
                            "sourceCandleCount": rec["sourceCandleCount"],
                        })

                total_trades_exported += len(canonical)

                replay_sum, admitted = replay_chronological(canonical)
                agg = agg_lookup.get(sid, {})
                exp_diff = (
                    round((replay_sum["netExpectancyR"] or 0.0) - float(agg.get("overallExp20bps", 0.0)), 4)
                    if agg
                    else None
                )
                oos_admitted = [r for r in admitted if r.get("split") == "OOS"]

                imp_row = {
                    "strategyId": sid,
                    "track": spec.get("track", "SIGNAL_QUALITY"),
                    "configHash": chash,
                    "rawTradesExported": len(canonical),
                    "admittedAfterCaps": len(admitted),
                    "oosTradesAdmitted": len(oos_admitted),
                    "historicalAggregateCappedTrades": agg.get("cappedTrades"),
                    "historicalAggregateOosTrades": agg.get("oosTrades"),
                    "countMatchesAggregate": len(admitted) == agg.get("cappedTrades"),
                    "oosMatchesAggregate": len(oos_admitted) == agg.get("oosTrades"),
                    "expectancyDiff20bps": exp_diff,
                }
                import_rows.append(imp_row)
                if is_ta:
                    track_a_rows.append({**imp_row, "replay": replay_sum})

                replay_rows.append({
                    "strategyId": sid,
                    "configHash": chash,
                    **replay_sum,
                    "reconciliation": {
                        "expectedCappedTrades": agg.get("cappedTrades"),
                        "expectedOverallExp20bps": agg.get("overallExp20bps"),
                        "countMatch": len(admitted) == agg.get("cappedTrades"),
                        "expectancyDiffR": exp_diff,
                    },
                })

                tw = cluster_and_bootstrap(sid, admitted, method="TIME_WINDOW")
                me = cluster_and_bootstrap(sid, admitted, method="MARKET_EVENT")
                so = cluster_and_bootstrap(sid, admitted, method="SYMBOL_OVERLAP")
                cluster_rows.append({
                    "strategyId": sid,
                    "rawTradeCount": tw["rawTradeCount"],
                    "timeWindowClusters": tw["clusterCount"],
                    "marketEventClusters": me["clusterCount"],
                    "symbolOverlapClusters": so["clusterCount"],
                    "sensitivity": {
                        "TIME_WINDOW": {"ci": [tw["lowerBound"], tw["upperBound"]], "nEff": tw["effectiveSampleSize"]},
                        "MARKET_EVENT": {"ci": [me["lowerBound"], me["upperBound"]], "nEff": me["effectiveSampleSize"]},
                        "SYMBOL_OVERLAP": {"ci": [so["lowerBound"], so["upperBound"]], "nEff": so["effectiveSampleSize"]},
                    },
                })
                stats_rows.append(tw)

                oos_admitted = [r for r in admitted if r.get("split") == "OOS"]
                stats_rows.append(cluster_and_bootstrap(f"{sid}::OOS", oos_admitted, method="TIME_WINDOW"))

                by_reg: dict[str, list[dict[str, Any]]] = {}
                for r in admitted:
                    by_reg.setdefault(r.get("entryRegime") or "UNKNOWN", []).append(r)
                reg_out = {}
                for reg_name, rlist in sorted(by_reg.items()):
                    reg_out[reg_name] = cluster_and_bootstrap(sid, rlist, method="TIME_WINDOW", regime=reg_name)
                regime_rows.append({"strategyId": sid, "regimes": reg_out})

        os.replace(tmp_jsonl, jsonl_path)
        jsonl_hash = hashlib.sha256(jsonl_path.read_bytes()).hexdigest()[:16]
        now_iso = datetime.now(timezone.utc).isoformat()

        atomic_write_json(OUT_DIR / "trade_evidence_manifest.json", {
            "generatedAt": now_iso,
            "tradingExecution": False,
            "hypotheticalOnly": True,
            "actualAccountExposureKnown": False,
            "strategiesMaterialized": len(import_rows),
            "totalRawTrades": total_trades_exported,
            "tradeEvidenceFile": "research/trade_evidence_programme/trade_evidence.jsonl",
            "tradeEvidenceSha256Prefix": jsonl_hash,
            "replayVersion": REPLAY_VERSION,
            "clusterVersion": CLUSTER_VERSION,
            "bootstrapSeed": BOOTSTRAP_SEED,
            "bootstrapIterations": BOOTSTRAP_ITERS,
            "preflight": pre,
        })
        atomic_write_json(OUT_DIR / "evidence_import_report.json", {"generatedAt": now_iso, "strategies": import_rows})
        atomic_write_json(OUT_DIR / "equity_replay_report.json", {"generatedAt": now_iso, "hypotheticalOnly": True, "actualAccountExposureKnown": False, "strategies": replay_rows})
        atomic_write_json(OUT_DIR / "cluster_assignment_report.json", {"generatedAt": now_iso, "strategies": cluster_rows})
        atomic_write_json(OUT_DIR / "cluster_adjusted_statistics.json", {"generatedAt": now_iso, "strategies": stats_rows})
        atomic_write_json(OUT_DIR / "regime_statistics.json", {"generatedAt": now_iso, "strategies": regime_rows})
        atomic_write_json(OUT_DIR / "reproducibility_report.json", {
            "generatedAt": now_iso,
            "tradeEvidenceSha256Prefix": jsonl_hash,
            "bootstrapSeed": BOOTSTRAP_SEED,
            "bootstrapIterations": BOOTSTRAP_ITERS,
            "deterministic": True,
        })

        pct_total = lambda c: round((c / total_trades_exported) * 100.0, 2) if total_trades_exported else 0.0
        atomic_write_json(COMPLETION_DIR / "track_a_intraday_export.json", {
            "generatedAt": now_iso,
            "tradingExecution": False,
            "strategiesCount": len(track_a_rows),
            "strategies": track_a_rows,
        })
        atomic_write_json(COMPLETION_DIR / "reconstruction_coverage.json", {
            "generatedAt": now_iso,
            "excursionVersion": EXCURSION_VERSION,
            "totalTrades": total_trades_exported,
            "mfeReconstructedCount": mfe_reconstructed,
            "maeReconstructedCount": mae_reconstructed,
            "exitRegimeReconstructedCount": exit_regime_reconstructed,
            "mfeCoveragePct": pct_total(mfe_reconstructed),
            "maeCoveragePct": pct_total(mae_reconstructed),
            "exitRegimeCoveragePct": pct_total(exit_regime_reconstructed),
            "reconstructionStatusCounts": recon_counts,
            "exitRegimeCounts": exit_regime_counts,
        })
        atomic_write_json(COMPLETION_DIR / "reconstruction_exceptions.json", {
            "generatedAt": now_iso,
            "totalNonReconstructedOrAmbiguous": sum(v for k, v in recon_counts.items() if k != "RECONSTRUCTED"),
            "sampleExceptions": recon_exceptions,
        })
        atomic_write_json(COMPLETION_DIR / "manual_verification_fixtures.json", {
            "generatedAt": now_iso,
            "fixtureCount": len(manual_fixtures),
            "fixtures": manual_fixtures,
        })
        atomic_write_json(COMPLETION_DIR / "checksums.json", {
            "generatedAt": now_iso,
            "tradeEvidenceSha256Prefix": jsonl_hash,
            "strategiesCount": len(import_rows),
            "totalRawTrades": total_trades_exported,
        })

        total_elapsed_s = round(_time.perf_counter() - t_start, 3)
        atomic_write_json(RELIABILITY_DIR / "snapshot_manifest.json", snapshot_manifest)
        atomic_write_json(RELIABILITY_DIR / "evaluation_boundary_manifest.json", {
            "generatedAt": now_iso,
            "snapshotId": snapshot_manifest["snapshotId"],
            "snapshotChecksum": snapshot_manifest["snapshotChecksum"],
            "boundaries": fixed_boundaries,
        })
        atomic_write_json(RELIABILITY_DIR / "excursion_coverage.json", {
            "generatedAt": now_iso,
            "excursionVersion": EXCURSION_VERSION,
            "totalTrades": total_trades_exported,
            "mfeStatusCounts": mfe_status_counts,
            "maeStatusCounts": mae_status_counts,
            "mfeExactPct": pct_total(mfe_status_counts.get("EXACT", 0)),
            "mfeBoundedPct": pct_total(mfe_status_counts.get("BOUNDED", 0)),
            "mfeAmbiguousPct": pct_total(mfe_status_counts.get("AMBIGUOUS", 0)),
            "maeExactPct": pct_total(mae_status_counts.get("EXACT", 0)),
            "maeBoundedPct": pct_total(mae_status_counts.get("BOUNDED", 0)),
            "maeAmbiguousPct": pct_total(mae_status_counts.get("AMBIGUOUS", 0)),
            "exitRegimeCoveragePct": pct_total(exit_regime_reconstructed),
        })
        atomic_write_json(RELIABILITY_DIR / "performance_benchmark.json", {
            "generatedAt": now_iso,
            "totalTrades": total_trades_exported,
            "strategies": len(import_rows),
            "snapshotHashingSeconds": t_snap_s,
            "totalPipelineSeconds": total_elapsed_s,
            "preflightAfterStart": bf.check_preflight()[1],
        })
        print(f"Trade evidence programme complete: {len(import_rows)} strategies, {total_trades_exported} raw trades, sha256={jsonl_hash}, snap={snapshot_manifest['snapshotId']}")
        return 0
    finally:
        fcntl.flock(lock_f.fileno(), fcntl.LOCK_UN)
        lock_f.close()


if __name__ == "__main__":
    raise SystemExit(main())
