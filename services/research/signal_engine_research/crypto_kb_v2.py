from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .crypto_kb_strategies import (
    compute_ema,
    compute_wilder_atr,
    find_confirmed_swings,
    only_closed_candles,
    round8,
)

ROOT_DIR = Path(__file__).resolve().parents[3]
SPECS_V2_PATH = ROOT_DIR / "research" / "crypto_strategy_v2_specs.json"


def load_crypto_kb_v2_specs() -> dict[str, dict[str, Any]]:
    data = json.loads(SPECS_V2_PATH.read_text(encoding="utf-8"))
    return {s["strategyId"]: s for s in data["specs"]}


def _get_htf_separated_bias(htf: list[dict[str, Any]], fast_p: int, slow_p: int, sep_atr: float) -> str | None:
    if len(htf) < slow_p + 5:
        return None
    htf_atr = compute_wilder_atr(htf, 14)
    if htf_atr <= 0:
        return None
    closes = [float(c["close"]) for c in htf]
    f = compute_ema(closes, fast_p)
    s = compute_ema(closes, slow_p)
    if not f or not s:
        return None
    diff = f[-1] - s[-1]
    if diff >= sep_atr * htf_atr:
        return "LONG"
    if -diff >= sep_atr * htf_atr:
        return "SHORT"
    return None


def _build_v2(
    spec: dict[str, Any],
    direction: str,
    entry: float,
    raw_stop: float,
    atr_val: float,
    rationale: list[str],
    evidence: dict[str, Any],
) -> dict[str, Any] | None:
    if entry <= 0 or raw_stop <= 0:
        return None
    sl_params = spec["stopLossParams"]
    if spec["stopLossMethod"] == "ATR_MULTIPLE":
        mult = float(sl_params["atrMultiplier"])
        stop_loss = entry - mult * atr_val if direction == "LONG" else entry + mult * atr_val
    else:
        stop_loss = raw_stop
    if direction == "LONG" and stop_loss >= entry:
        return None
    if direction == "SHORT" and stop_loss <= entry:
        return None
    risk = abs(entry - stop_loss)
    stop_pct = (risk / entry) * 100.0
    if stop_pct < float(sl_params["minStopDistancePct"]) or stop_pct > float(sl_params["maxStopDistancePct"]):
        return None
    targets = [
        round8(entry + float(r) * risk if direction == "LONG" else entry - float(r) * risk)
        for r in spec["takeProfitRules"]["targetsR"]
    ]
    return {
        "direction": direction,
        "entry": round8(entry),
        "stopLoss": round8(stop_loss),
        "targets": targets,
        "timeframe": spec["timeframe"],
        "rationale": rationale,
        "invalidation": [spec["invalidation"]],
        "evidence": {**evidence, "strategyId": spec["strategyId"], "specHash": spec["specHash"]},
    }


def evaluate_crypto_kb_v2_strategy(
    strategy_id: str,
    entry_raw: list[dict[str, Any]],
    htf_raw: list[dict[str, Any]] | None = None,
    specs: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    if specs is None:
        specs = load_crypto_kb_v2_specs()
    spec = specs[strategy_id]
    entry = only_closed_candles(entry_raw)
    if len(entry) < 60:
        return None
    last_close = int(entry[-1]["closeTime"])
    htf = [c for c in only_closed_candles(htf_raw or []) if int(c["closeTime"]) <= last_close]
    atr_val = compute_wilder_atr(entry, int(spec["stopLossParams"]["atrPeriod"]))
    if atr_val <= 0:
        return None

    params = spec["params"]
    sep_atr = float(params.get("htfSeparationAtr", 0.75))
    fast_p = int(params.get("htfEmaFast", params.get("emaFast", 20)))
    slow_p = int(params.get("htfEmaSlow", params.get("emaSlow", 50)))
    htf_bias = _get_htf_separated_bias(htf, fast_p, slow_p, sep_atr)
    if not htf_bias:
        return None

    last = entry[-1]
    prev = entry[-2]
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val

    if strategy_id in ("KB-MS-BOS-RETEST-1H-V2", "KB-MS-BOS-RETEST-1H-ATR-V2"):
        hist = entry[-60:]
        highs, lows = find_confirmed_swings(hist[:-1], 2, 2)
        if len(highs) < 2 or len(lows) < 2:
            return None
        tol = 0.5 * atr_val
        if htf_bias == "LONG":
            bh = highs[-2]
            rl = lows[-1]
            has_bos = any(float(hist[i]["close"]) > bh["price"] for i in range(max(bh["index"] + 1, len(hist) - 17), len(hist) - 1))
            if has_bos and bh["price"] - tol <= float(last["low"]) <= bh["price"] + tol and float(last["close"]) > bh["price"] and float(last["close"]) > float(last["open"]) and float(prev["close"]) >= bh["price"] - tol:
                return _build_v2(spec, "LONG", float(last["close"]), min(rl["price"], float(last["low"])) - buf, atr_val, ["4h separated uptrend", "BOS + retest reclaim"], {"bosLevel": bh["price"]})
        else:
            bl = lows[-2]
            rh = highs[-1]
            has_bos = any(float(hist[i]["close"]) < bl["price"] for i in range(max(bl["index"] + 1, len(hist) - 17), len(hist) - 1))
            if has_bos and bl["price"] - tol <= float(last["high"]) <= bl["price"] + tol and float(last["close"]) < bl["price"] and float(last["close"]) < float(last["open"]) and float(prev["close"]) <= bl["price"] + tol:
                return _build_v2(spec, "SHORT", float(last["close"]), max(rh["price"], float(last["high"])) + buf, atr_val, ["4h separated downtrend", "BOS + retest reclaim"], {"bosLevel": bl["price"]})
        return None

    if strategy_id == "KB-EMP-EMA-PULLBACK-1H-V2":
        closes = [float(c["close"]) for c in entry]
        ef = compute_ema(closes, 21)
        es = compute_ema(closes, 55)
        if len(ef) < 2 or len(es) < 2:
            return None
        fn, sn = ef[-1], es[-1]
        touch = 0.35 * atr_val
        if htf_bias == "LONG" and fn > sn and float(last["low"]) <= fn + touch and float(last["close"]) > fn and float(last["close"]) > float(last["open"]):
            return _build_v2(spec, "LONG", float(last["close"]), float(last["close"]) - 1.5 * atr_val, atr_val, ["4h separated uptrend", "EMA21 pullback & reclaim", "1.5*ATR stop"], {"ema21": fn})
        if htf_bias == "SHORT" and fn < sn and float(last["high"]) >= fn - touch and float(last["close"]) < fn and float(last["close"]) < float(last["open"]):
            return _build_v2(spec, "SHORT", float(last["close"]), float(last["close"]) + 1.5 * atr_val, atr_val, ["4h separated downtrend", "EMA21 pullback & reclaim", "1.5*ATR stop"], {"ema21": fn})
        return None

    if strategy_id == "KB-OB-FVG-CHOCH-1H-V2":
        hist = entry[-34:]
        min_imp = float(params.get("minImpulseAtr", 1.2)) * atr_val
        choch_win = int(params.get("chochWindowBars", 6))
        if htf_bias == "LONG":
            for i in range(len(hist) - choch_win - 3, 1, -1):
                ob, c1, c2 = hist[i], hist[i + 1], hist[i + 2]
                if float(ob["close"]) < float(ob["open"]) and float(c2["low"]) > float(ob["high"]) and (float(c1["close"]) - float(c1["open"])) >= min_imp:
                    tap_idx = -1
                    for k in range(max(i + 3, len(hist) - choch_win), len(hist) - 1):
                        if float(hist[k]["low"]) <= float(ob["high"]) and float(hist[k]["close"]) >= float(ob["low"]):
                            tap_idx = k
                            break
                    if tap_idx != -1 and float(last["close"]) > float(prev["high"]) and float(last["close"]) > float(last["open"]):
                        zl = min(float(ob["low"]), *(float(hist[k]["low"]) for k in range(tap_idx, len(hist))))
                        return _build_v2(spec, "LONG", float(last["close"]), zl - buf, atr_val, ["4h separated uptrend", "1.2*ATR FVG/OB mitigated + ChoCH"], {"obLow": float(ob["low"])})
                    break
        else:
            for i in range(len(hist) - choch_win - 3, 1, -1):
                ob, c1, c2 = hist[i], hist[i + 1], hist[i + 2]
                if float(ob["close"]) > float(ob["open"]) and float(c2["high"]) < float(ob["low"]) and (float(c1["open"]) - float(c1["close"])) >= min_imp:
                    tap_idx = -1
                    for k in range(max(i + 3, len(hist) - choch_win), len(hist) - 1):
                        if float(hist[k]["high"]) >= float(ob["low"]) and float(hist[k]["close"]) <= float(ob["high"]):
                            tap_idx = k
                            break
                    if tap_idx != -1 and float(last["close"]) < float(prev["low"]) and float(last["close"]) < float(last["open"]):
                        zh = max(float(ob["high"]), *(float(hist[k]["high"]) for k in range(tap_idx, len(hist))))
                        return _build_v2(spec, "SHORT", float(last["close"]), zh + buf, atr_val, ["4h separated downtrend", "1.2*ATR FVG/OB mitigated + ChoCH"], {"obHigh": float(ob["high"])})
                    break
        return None

    return None
