#!/usr/bin/env python3
"""
Trade-Level Evidence Materialization, Chronological Equity Replay,
Deterministic Clustering & Cluster-Adjusted Statistical Validation Runner.
- Reuses run_nextgen_backtests.py & run_signal_quality_research.py (zero simulation duplication).
- Single-instance flock + nice(10) + resource preflight + atomic JSON writes.
- Pure read-only research: never modifies EXP-08/09/10, TONUSDT, or production DB.
"""

from __future__ import annotations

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
import freeze_nextgen_specs as fn
import freeze_signal_quality_hypotheses as fsq
import run_nextgen_backtests as rb
import run_signal_quality_research as rsq

OUT_DIR = ROOT / "research" / "trade_evidence_programme"
LOCK_PATH = Path("/tmp/se-trade-evidence-programme.lock")
REPLAY_VERSION = "replay-v1"
CLUSTER_VERSION = "cluster-v1"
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


def trade_to_canonical(
    idx: int,
    strategy_id: str,
    strategy_version: str,
    config_hash: str,
    t: rb.Trade,
    evidence_source: str,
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

    return {
        **payload_core,
        "strategyVersion": strategy_version,
        "experimentId": None,
        "targetPrice": round(t.tp_price, 8),
        "netReturnR30bps": round(net30, 6),
        "feesR": round(cost20_r, 6),
        "slippageR": 0.0,
        "fundingR": round(funding_r, 6),
        "mfeR": None,
        "maeR": None,
        "entryRegime": t.btc_regime,
        "exitRegime": None,
        "entrySignalId": None,
        "evidenceSnapshotId": None,
        "clusterId": None,
        "split": t.split,
        "outcome": "WIN" if net20 > 0 else "LOSS",
        "exitReason": t.exit_reason,
        "entryMs": t.entry_ms,
        "exitMs": t.exit_ms,
        "evidenceSource": evidence_source,
        "missingDataReasons": ["MFE_UNAVAILABLE", "MAE_UNAVAILABLE", "EXIT_REGIME_UNAVAILABLE"],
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

    # Design-effect effective sample size via ANOVA-like ICC proxy
    if c_count >= 2 and raw_n > c_count:
        var_total = sum((x - raw_mean) ** 2 for x in all_r) / (raw_n - 1)
        if var_total > 1e-12:
            between = sum(len(g) * ((sum(g) / len(g)) - raw_mean) ** 2 for g in clusters) / (c_count - 1)
            icc = max(0.0, min(0.95, (between - var_total) / (between + (avg_size - 1) * var_total + 1e-12)))
        else:
            icc = 0.0
        n_eff = raw_n / (1.0 + max(0.0, avg_size - 1.0) * icc)
    else:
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

    rng = random.Random(BOOTSTRAP_SEED)
    boot_means: list[float] = []
    for _ in range(BOOTSTRAP_ITERS):
        s, cnt = 0.0, 0
        for _ in range(c_count):
            grp = clusters[rng.randrange(c_count)]
            s += sum(grp)
            cnt += len(grp)
        boot_means.append(s / cnt if cnt else 0.0)
    boot_means.sort()
    b_mean = sum(boot_means) / len(boot_means)
    se = math.sqrt(sum((m - b_mean) ** 2 for m in boot_means) / max(1, len(boot_means) - 1))
    lo = boot_means[int(0.025 * BOOTSTRAP_ITERS)]
    hi = boot_means[min(BOOTSTRAP_ITERS - 1, int(0.975 * BOOTSTRAP_ITERS))]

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
        "meanNetR": round(raw_mean, 4),
        "standardError": round(se, 4),
        "confidenceLevel": 0.95,
        "lowerBound": round(lo, 4),
        "upperBound": round(hi, 4),
        "method": "CLUSTER_BOOTSTRAP_PY_MT19937",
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
        tb_swing = [s for s in tb_bundle["strategies"] if s["track"] == "TRACK_B_SWING"]

        sq_val = json.loads((ROOT / "research" / "signal_quality" / "validation_results.json").read_text())
        tb_val = json.loads((ROOT / "research" / "crypto_next_generation" / "track_b_swing_results.json").read_text())
        agg_lookup: dict[str, dict[str, Any]] = {}
        for r in sq_val.get("intradayResults", []) + sq_val.get("swingResults", []) + tb_val.get("results", []):
            agg_lookup[r["strategyId"]] = r

        tfs = sorted(
            {h["timeframe"] for h in sq_hyps}
            | {h["htfTimeframe"] for h in sq_hyps}
            | {s["timeframe"] for s in tb_swing}
            | {s.get("htfTimeframe", s["timeframe"]) for s in tb_swing}
        )
        syms = sorted(set(fsq.SYMBOLS) | set(tb_bundle.get("symbols", fsq.SYMBOLS)))
        cache: dict[tuple[str, str], list[rb.Bar]] = {}
        for sym in syms:
            for tf in tfs:
                cache[(sym, tf)] = rb.load_candles(sym, tf)
        btc_regs = {tf: rb.btc_regime_map(cache[("BTCUSDT", tf)]) for tf in tfs}

        OUT_DIR.mkdir(parents=True, exist_ok=True)
        jsonl_path = OUT_DIR / "trade_evidence.jsonl"
        tmp_jsonl = OUT_DIR / ".tmp_trade_evidence.jsonl"

        import_rows = []
        replay_rows = []
        cluster_rows = []
        stats_rows = []
        regime_rows = []
        total_trades_exported = 0

        with tmp_jsonl.open("w", encoding="utf-8") as jf:
            for spec in sq_hyps + tb_swing:
                sid = spec["strategyId"]
                ver = spec.get("version", "1.0.0")
                chash = spec["configHash"]
                tf = spec["timeframe"]
                htf_tf = spec.get("htfTimeframe", tf)
                is_sq = sid.startswith("SQ-")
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

                canonical = [
                    trade_to_canonical(i, sid, ver, chash, t, "run_signal_quality_research.py" if is_sq else "run_nextgen_backtests.py")
                    for i, t in enumerate(raw_trades)
                ]
                for rec in canonical:
                    jf.write(json.dumps(rec) + "\n")
                total_trades_exported += len(canonical)

                replay_sum, admitted = replay_chronological(canonical)
                agg = agg_lookup.get(sid, {})
                exp_diff = (
                    round((replay_sum["netExpectancyR"] or 0.0) - float(agg.get("overallExp20bps", 0.0)), 4)
                    if agg
                    else None
                )

                import_rows.append({
                    "strategyId": sid,
                    "configHash": chash,
                    "rawTradesExported": len(canonical),
                    "admittedAfterCaps": len(admitted),
                    "historicalAggregateCappedTrades": agg.get("cappedTrades"),
                    "countMatchesAggregate": len(admitted) == agg.get("cappedTrades"),
                    "expectancyDiff20bps": exp_diff,
                })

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
        print(f"Trade evidence programme complete: {len(import_rows)} strategies, {total_trades_exported} raw trades, sha256={jsonl_hash}")
        return 0
    finally:
        fcntl.flock(lock_f.fileno(), fcntl.LOCK_UN)
        lock_f.close()


if __name__ == "__main__":
    raise SystemExit(main())
