#!/usr/bin/env python3
"""
Phase 6: Detached Historical Validation & Statistical Robustness Runner
for the 8 frozen source-derived Signal Quality Programme hypotheses.
Reuses indicators & conservative simulation from run_nextgen_backtests.py,
adding year-by-year, leave-one-symbol-out, and OOS calibration diagnostics.
"""
from __future__ import annotations

import fcntl
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import backfill_nextgen_history as bf
import freeze_signal_quality_hypotheses as fsq
import run_nextgen_backtests as rb

HYP_PATH = ROOT / "research" / "signal_quality" / "strategy_hypotheses.json"
OUT_PATH = ROOT / "research" / "signal_quality" / "validation_results.json"
LOCK_PATH = Path("/tmp/se-sq-research.lock")


def eval_sq_symbol(
    sid: str,
    sym: str,
    tf: str,
    bars: list[rb.Bar],
    htf_bars: list[rb.Bar],
    htf_tf: str,
    btc_regs: dict[int, str],
    sl_mult: float = 1.0,
) -> list[rb.Trade]:
    n = len(bars)
    if n < 100:
        return []
    closes = [b.close for b in bars]
    ema20 = rb.ema_series(closes, 20)
    ema50 = rb.ema_series(closes, 50)
    atr = rb.atr_series(bars, 14)
    atr_sma50 = rb.sma_series(atr, 50)
    adx = rb.adx_series(bars, 14)
    htf = rb.align_htf_state(bars, htf_bars, rb.PERIOD_MS[htf_tf]) if htf_bars else [(0, 0.0, 0.0)] * n

    train_end = int(n * 0.50)
    val_end = int(n * 0.75)

    def split_for(idx: int) -> str:
        return "TRAIN" if idx < train_end else ("VAL" if idx < val_end else "OOS")

    trades: list[rb.Trade] = []
    cooldown_until = 60

    for i in range(60, n - 2):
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
        rr = 2.5
        max_hold = 48
        min_stop = 0.015

        if sid == "SQ-INTRA-1H-BOS-RETEST-V1":
            rr, max_hold, min_stop = 2.5, 48, 0.015
            if adx[i] >= 22:
                hi12 = max(bars[k].high for k in range(i - 12, i - 2))
                lo12 = min(bars[k].low for k in range(i - 12, i - 2))
                if htf_bias == 1 and closes[i - 2] > hi12 and b.low <= ema20[i] and b.close > ema20[i] and b.close > b.open:
                    direction, sl_price = "LONG", min(b.low, prev.low) - 0.75 * a * sl_mult
                elif htf_bias == -1 and closes[i - 2] < lo12 and b.high >= ema20[i] and b.close < ema20[i] and b.close < b.open:
                    direction, sl_price = "SHORT", max(b.high, prev.high) + 0.75 * a * sl_mult

        elif sid == "SQ-INTRA-1H-SWEEP-REV-V1":
            rr, max_hold, min_stop = 2.5, 36, 0.015
            if adx[i] >= 20:
                sw_lo = min(bars[k].low for k in range(i - 16, i))
                sw_hi = max(bars[k].high for k in range(i - 16, i))
                if htf_bias == 1 and b.low < sw_lo and b.close > sw_lo and b.close > b.open:
                    direction, sl_price = "LONG", b.low - 0.75 * a * sl_mult
                elif htf_bias == -1 and b.high > sw_hi and b.close < sw_hi and b.close < b.open:
                    direction, sl_price = "SHORT", b.high + 0.75 * a * sl_mult

        elif sid == "SQ-INTRA-1H-VOL-EXP-V1":
            rr, max_hold, min_stop = 2.5, 48, 0.015
            prior_comp = min(atr[k] / max(atr_sma50[k], 1e-9) for k in range(i - 5, i)) <= 0.85
            if prior_comp and rel_atr >= 1.25:
                if htf_bias == 1 and ema20[i] > ema50[i] and b.close > ema20[i]:
                    direction, sl_price = "LONG", b.close - 2.0 * a * sl_mult
                elif htf_bias == -1 and ema20[i] < ema50[i] and b.close < ema20[i]:
                    direction, sl_price = "SHORT", b.close + 2.0 * a * sl_mult

        elif sid == "SQ-SWING-4H-BOS-RETEST-V1":
            rr, max_hold, min_stop = 2.8, 84, 0.020
            if adx[i] >= 20:
                hi12 = max(bars[k].high for k in range(i - 12, i - 2))
                lo12 = min(bars[k].low for k in range(i - 12, i - 2))
                if htf_bias == 1 and closes[i - 2] > hi12 and b.low <= ema20[i] and b.close > ema20[i]:
                    direction, sl_price = "LONG", min(b.low, prev.low) - 0.75 * a * sl_mult
                elif htf_bias == -1 and closes[i - 2] < lo12 and b.high >= ema20[i] and b.close < ema20[i]:
                    direction, sl_price = "SHORT", max(b.high, prev.high) + 0.75 * a * sl_mult

        elif sid == "SQ-SWING-4H-DAILY-PULLBACK-V1":
            rr, max_hold, min_stop = 2.5, 84, 0.020
            if htf_adx >= 20:
                if htf_bias == 1 and b.low <= ema20[i] * 1.005 and b.close > ema20[i] and b.close > prev.high:
                    direction, sl_price = "LONG", b.close - 2.0 * a * sl_mult
                elif htf_bias == -1 and b.high >= ema20[i] * 0.995 and b.close < ema20[i] and b.close < prev.low:
                    direction, sl_price = "SHORT", b.close + 2.0 * a * sl_mult

        elif sid == "SQ-SWING-4H-FVG-MITIGATION-V1":
            rr, max_hold, min_stop = 2.8, 84, 0.020
            if adx[i] >= 18:
                bull_fvg_hi = max((bars[k].low for k in range(i - 8, i - 1) if bars[k].low > bars[k - 2].high + 0.35 * a), default=None)
                bear_fvg_lo = min((bars[k].high for k in range(i - 8, i - 1) if bars[k].high < bars[k - 2].low - 0.35 * a), default=None)
                if htf_bias == 1 and bull_fvg_hi is not None and b.low <= bull_fvg_hi and b.close > prev.high:
                    direction, sl_price = "LONG", b.low - 0.75 * a * sl_mult
                elif htf_bias == -1 and bear_fvg_lo is not None and b.high >= bear_fvg_lo and b.close < prev.low:
                    direction, sl_price = "SHORT", b.high + 0.75 * a * sl_mult

        elif sid == "SQ-SWING-1D-VOL-EXP-TREND-V1":
            rr, max_hold, min_stop = 3.0, 45, 0.030
            if adx[i] >= 20 and rel_atr >= 1.05:
                don_hi = max(bars[k].high for k in range(i - 20, i))
                don_lo = min(bars[k].low for k in range(i - 20, i))
                if ema20[i] > ema50[i] and b.close > don_hi:
                    direction, sl_price = "LONG", b.close - 2.0 * a * sl_mult
                elif ema20[i] < ema50[i] and b.close < don_lo:
                    direction, sl_price = "SHORT", b.close + 2.0 * a * sl_mult

        elif sid == "SQ-SWING-1D-SWEEP-CONT-V1":
            rr, max_hold, min_stop = 2.8, 40, 0.030
            if adx[i] >= 18:
                sw_lo = min(bars[k].low for k in range(i - 10, i))
                sw_hi = max(bars[k].high for k in range(i - 10, i))
                if ema20[i] > ema50[i] and b.low < sw_lo and b.close > ema20[i]:
                    direction, sl_price = "LONG", b.low - 2.0 * a * sl_mult
                elif ema20[i] < ema50[i] and b.high > sw_hi and b.close < ema20[i]:
                    direction, sl_price = "SHORT", b.high + 2.0 * a * sl_mult

        if direction is None:
            continue
        t, exit_idx = rb.simulate_trade(bars, i, sym, tf, direction, sl_price, rr, max_hold, min_stop, split_for(i), btc_regs.get(b.open_ms, "RANGE"))
        if t is not None:
            trades.append(t)
            cooldown_until = exit_idx
    return trades


def summarize_with_robustness(spec: dict[str, Any], raw_trades: list[rb.Trade], sens_trades: list[rb.Trade]) -> dict[str, Any]:
    capped = rb.apply_portfolio_caps(raw_trades, 5, 2)
    rs20 = [rb.net_r_for_cost(t, 20.0) for t in capped]
    rs30 = [rb.net_r_for_cost(t, 30.0) for t in capped]
    tv20 = [rb.net_r_for_cost(t, 20.0) for t in capped if t.split in {"TRAIN", "VAL"}]
    oos20 = [rb.net_r_for_cost(t, 20.0) for t in capped if t.split == "OOS"]
    dep = rb.cluster_dependence_and_ci(capped, 20.0)

    ov_exp20 = (sum(rs20) / len(rs20)) if rs20 else -1.0
    tv_exp20 = (sum(tv20) / len(tv20)) if tv20 else -1.0
    oos_exp20 = (sum(oos20) / len(oos20)) if oos20 else -1.0
    pf20 = rb.profit_factor(rs20)
    pf30 = rb.profit_factor(rs30)
    oos_pf = rb.profit_factor(oos20)
    dd20 = rb.max_drawdown_pct(rs20)

    # Year-by-year expectancy
    by_year: dict[str, list[float]] = {}
    for t, r in zip(capped, rs20):
        yr = datetime.fromtimestamp(t.entry_ms / 1000, tz=timezone.utc).strftime("%Y")
        by_year.setdefault(yr, []).append(r)
    year_summary = {y: {"trades": len(v), "exp20": round(sum(v) / len(v), 4)} for y, v in sorted(by_year.items())}

    # Leave-one-symbol-out (strongest symbol removed)
    by_sym: dict[str, list[float]] = {}
    for t, r in zip(capped, rs20):
        by_sym.setdefault(t.symbol, []).append(r)
    top_sym = max(by_sym.items(), key=lambda kv: sum(kv[1]))[0] if by_sym else None
    loso_rs = [r for t, r in zip(capped, rs20) if t.symbol != top_sym] if top_sym else rs20
    loso_exp = round(sum(loso_rs) / len(loso_rs), 4) if loso_rs else 0.0

    # Walk-forward 4 folds
    wf_pos = 0
    if len(rs20) >= 20:
        fsz = len(rs20) // 4
        for f in range(4):
            ch = rs20[f * fsz : (f + 1) * fsz if f < 3 else len(rs20)]
            if ch and (sum(ch) / len(ch)) > 0:
                wf_pos += 1
    wf_ratio = wf_pos / 4.0

    sens_cap = rb.apply_portfolio_caps(sens_trades, 5, 2)
    sens_rs20 = [rb.net_r_for_cost(t, 20.0) for t in sens_cap]
    sens_exp20 = (sum(sens_rs20) / len(sens_rs20)) if sens_rs20 else -1.0

    pos_syms = sum(1 for vs in by_sym.values() if (sum(vs) / len(vs)) > 0)
    cross_ok = len(by_sym) >= 5 and (pos_syms / len(by_sym)) >= 0.50
    bonf_alpha = 0.05 / 8.0  # 0.00625 across 8 variants
    bonf_sig = dep["p_value"] < bonf_alpha and ov_exp20 > 0

    # OOS Calibration Brier vs baseline using train+val empirical win-rate as frozen prior
    tv_win_rate = (sum(1 for r in tv20 if r > 0) / len(tv20)) if tv20 else 0.5
    if len(oos20) >= 30:
        brier = sum((tv_win_rate - (1.0 if r > 0 else 0.0)) ** 2 for r in oos20) / len(oos20)
        oos_rate = sum(1 for r in oos20 if r > 0) / len(oos20)
        base_brier = oos_rate * (1.0 - oos_rate)
        cal = {"status": "CALIBRATED", "n": len(oos20), "brier": round(brier, 4), "baselineBrier": round(base_brier, 4)}
    else:
        cal = {"status": "INSUFFICIENT CALIBRATION EVIDENCE", "n": len(oos20), "brier": None, "baselineBrier": None}

    gates = {
        "totalTrades>=100": len(capped) >= 100,
        "oosTrades>=30": len(oos20) >= 30,
        "nEff>=30": dep["n_eff"] >= 30.0,
        "overallPf20>=1.0": pf20 >= 1.0,
        "overallPf30>=1.0": pf30 >= 1.0,
        "oosPf>=1.15": oos_pf >= 1.15,
        "trainValExp>0": tv_exp20 > 0.0,
        "oosNetExp>0": oos_exp20 > 0.0,
        "maxDrawdown<=20%": dd20 <= 20.0,
        "walkForward>=0.5": wf_ratio >= 0.50,
        "crossSymbolConsistent": cross_ok,
        "clusterCi95Lower>0": dep["ci95_lower"] > 0.0,
        "bonferroniSignificant": bonf_sig,
        "parameterStable": sens_exp20 > 0 and ov_exp20 > 0,
    }
    failed = [k for k, v in gates.items() if not v]

    return {
        "strategyId": spec["strategyId"],
        "track": spec["track"],
        "timeframe": spec["timeframe"],
        "configHash": spec["configHash"],
        "status": "DISABLED",
        "qualified": len(failed) == 0,
        "rawTrades": len(raw_trades),
        "cappedTrades": len(capped),
        "oosTrades": len(oos20),
        "clusters": dep["clusters"],
        "nEff": dep["n_eff"],
        "trainValExp20bps": round(tv_exp20, 4),
        "oosExp20bps": round(oos_exp20, 4),
        "overallExp20bps": round(ov_exp20, 4),
        "overallPf20bps": round(pf20, 4),
        "overallPf30bps": round(pf30, 4),
        "oosPf20bps": round(oos_pf, 4),
        "maxDrawdownPct20bps": round(dd20, 2),
        "clusterCi95": [dep["ci95_lower"], dep["ci95_upper"]],
        "pValue": dep["p_value"],
        "bonferroniAlpha": bonf_alpha,
        "walkForwardPositiveRatio": round(wf_ratio, 2),
        "positiveSymbols": f"{pos_syms}/{len(by_sym)}",
        "topSymbol": top_sym,
        "leaveTopSymbolOutExp20bps": loso_exp,
        "sensitivityExp20bps": round(sens_exp20, 4),
        "byYear": year_summary,
        "oosCalibration": cal,
        "failedGates": failed,
    }


def main() -> int:
    lock_f = open(LOCK_PATH, "w")
    try:
        fcntl.flock(lock_f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another research job is running.", file=sys.stderr)
        return 1

    ok, pre = bf.check_preflight()
    print(f"[preflight] ok={ok} metrics={pre}", flush=True)
    if not ok:
        print("Resource guard triggered", file=sys.stderr)
        return 2

    bundle = json.loads(HYP_PATH.read_text())
    hyps = bundle["hypotheses"]
    for h in hyps:
        assert fsq.cfg_hash(h) == h["configHash"], f"Hash mismatch on {h['strategyId']}"

    tfs = sorted({h["timeframe"] for h in hyps} | {h["htfTimeframe"] for h in hyps})
    cache: dict[tuple[str, str], list[rb.Bar]] = {}
    for sym in fsq.SYMBOLS:
        for tf in tfs:
            cache[(sym, tf)] = rb.load_candles(sym, tf)
    btc_regs = {tf: rb.btc_regime_map(cache[("BTCUSDT", tf)]) for tf in tfs}

    results = []
    for h in hyps:
        raw, sens = [], []
        for sym in fsq.SYMBOLS:
            raw.extend(eval_sq_symbol(h["strategyId"], sym, h["timeframe"], cache[(sym, h["timeframe"])], cache[(sym, h["htfTimeframe"])], h["htfTimeframe"], btc_regs[h["timeframe"]], 1.0))
            sens.extend(eval_sq_symbol(h["strategyId"], sym, h["timeframe"], cache[(sym, h["timeframe"])], cache[(sym, h["htfTimeframe"])], h["htfTimeframe"], btc_regs[h["timeframe"]], 1.1))
        summary = summarize_with_robustness(h, raw, sens)
        results.append(summary)
        print(
            f"  [{summary['track']}] {summary['strategyId']}: cap={summary['cappedTrades']} (OOS={summary['oosTrades']}), "
            f"TV={summary['trainValExp20bps']:+.4f}R, OOS={summary['oosExp20bps']:+.4f}R, "
            f"PF20={summary['overallPf20bps']:.2f}, DD={summary['maxDrawdownPct20bps']}%, "
            f"LOSO={summary['leaveTopSymbolOutExp20bps']:+.4f}R, p={summary['pValue']}, failed={len(summary['failedGates'])}",
            flush=True,
        )

    out = {
        "evaluatedAt": datetime.now(timezone.utc).isoformat(),
        "tradingExecution": False,
        "intradayResults": [r for r in results if r["track"] == "INTRADAY"],
        "swingResults": [r for r in results if r["track"] == "SWING"],
    }
    OUT_PATH.write_text(json.dumps(out, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
