from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ROOT_DIR = Path(__file__).resolve().parents[3]
SPECS_PATH = ROOT_DIR / "research" / "crypto_strategy_specs.json"


def load_crypto_kb_specs() -> dict[str, dict[str, Any]]:
    data = json.loads(SPECS_PATH.read_text(encoding="utf-8"))
    return {s["strategyId"]: s for s in data["specs"]}


def round8(x: float) -> float:
    return round(x * 1e8) / 1e8


def only_closed_candles(candles: list[dict[str, Any]]) -> list[dict[str, Any]]:
    closed = [c for c in candles if c.get("complete", True)]
    closed.sort(key=lambda c: int(c["closeTime"]))
    for i in range(1, len(closed)):
        if int(closed[i]["closeTime"]) <= int(closed[i - 1]["closeTime"]):
            raise ValueError("Duplicate candle close time")
    return closed


def compute_ema(values: list[float], period: int) -> list[float]:
    if period < 1 or len(values) < period:
        return []
    alpha = 2.0 / (period + 1.0)
    cur = sum(values[:period]) / period
    out = [cur]
    for v in values[period:]:
        cur = v * alpha + cur * (1.0 - alpha)
        out.append(cur)
    return out


def compute_wilder_atr(candles: list[dict[str, Any]], period: int = 14) -> float:
    if len(candles) < period + 1:
        return 0.0
    trs: list[float] = []
    for i in range(1, len(candles)):
        h = float(candles[i]["high"])
        l = float(candles[i]["low"])
        pc = float(candles[i - 1]["close"])
        trs.append(max(h - l, abs(h - pc), abs(l - pc)))
    cur = sum(trs[:period]) / period
    for tr in trs[period:]:
        cur = (cur * (period - 1) + tr) / period
    return cur


def compute_wilder_rsi(closes: list[float], period: int = 14) -> list[float]:
    if len(closes) < period + 1:
        return []
    gains: list[float] = []
    losses: list[float] = []
    for i in range(1, len(closes)):
        d = closes[i] - closes[i - 1]
        gains.append(d if d > 0 else 0.0)
        losses.append(-d if d < 0 else 0.0)
    avg_gain = sum(gains[:period]) / period
    avg_loss = sum(losses[:period]) / period

    def to_rsi(g: float, l: float) -> float:
        if l == 0:
            return 100.0
        if g == 0:
            return 0.0
        return 100.0 - 100.0 / (1.0 + g / l)

    out = [to_rsi(avg_gain, avg_loss)]
    for i in range(period, len(gains)):
        avg_gain = (avg_gain * (period - 1) + gains[i]) / period
        avg_loss = (avg_loss * (period - 1) + losses[i]) / period
        out.append(to_rsi(avg_gain, avg_loss))
    return out


def find_confirmed_swings(
    candles: list[dict[str, Any]], left: int = 2, right: int = 2
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    highs: list[dict[str, Any]] = []
    lows: list[dict[str, Any]] = []
    end = len(candles) - right
    for i in range(left, end):
        hi = float(candles[i]["high"])
        lo = float(candles[i]["low"])
        is_high = True
        is_low = True
        for j in range(i - left, i + right + 1):
            if j == i:
                continue
            if float(candles[j]["high"]) >= hi:
                is_high = False
            if float(candles[j]["low"]) <= lo:
                is_low = False
        if is_high:
            highs.append({"index": i, "price": hi, "closeTime": int(candles[i]["closeTime"])})
        if is_low:
            lows.append({"index": i, "price": lo, "closeTime": int(candles[i]["closeTime"])})
    return highs, lows


def _get_htf_bias(htf_candles: list[dict[str, Any]], fast_period: int = 20, slow_period: int = 50) -> str | None:
    if len(htf_candles) < slow_period + 2:
        return None
    closes = [float(c["close"]) for c in htf_candles]
    f = compute_ema(closes, fast_period)
    s = compute_ema(closes, slow_period)
    if not f or not s:
        return None
    if f[-1] > s[-1]:
        return "LONG"
    if f[-1] < s[-1]:
        return "SHORT"
    return None


def _utc_date_key(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d")


def _build_candidate(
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
    stop_loss = raw_stop
    if spec["stopLossMethod"] == "ATR_MULTIPLE":
        mult = float(sl_params["atrMultiplier"])
        stop_loss = entry - mult * atr_val if direction == "LONG" else entry + mult * atr_val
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
        "evidence": {
            **evidence,
            "strategyId": spec["strategyId"],
            "specHash": spec["specHash"],
            "stopPct": round(stop_pct * 10000.0) / 10000.0,
        },
    }


def _eval_ms_bos_retest(spec: dict[str, Any], entry: list[dict[str, Any]], htf: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    if len(entry) < 40:
        return None
    params = spec["params"]
    htf_bias = _get_htf_bias(htf, int(params.get("htfEmaFast", 20)), int(params.get("htfEmaSlow", 50)))
    if not htf_bias:
        return None
    lr = int(params.get("swingLeft", 2))
    lookback = int(params.get("bosLookbackBars", 16))
    tol = float(params.get("retestToleranceAtr", 0.5)) * atr_val
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val

    hist = entry[-60:]
    last = hist[-1]
    prev = hist[-2]
    highs, lows = find_confirmed_swings(hist[:-1], lr, lr)
    if len(highs) < 2 or len(lows) < 2:
        return None

    if htf_bias == "LONG":
        broken_high = highs[-2]
        recent_low = lows[-1]
        bos_idx = -1
        scan_start = max(broken_high["index"] + 1, len(hist) - 1 - lookback)
        for i in range(scan_start, len(hist) - 1):
            if float(hist[i]["close"]) > broken_high["price"]:
                bos_idx = i
                break
        if bos_idx == -1:
            return None
        touched = broken_high["price"] - tol <= float(last["low"]) <= broken_high["price"] + tol
        reclaimed = float(last["close"]) > broken_high["price"] and float(last["close"]) > float(last["open"]) and float(prev["close"]) >= broken_high["price"] - tol
        if touched and reclaimed:
            return _build_candidate(
                spec, "LONG", float(last["close"]), min(recent_low["price"], float(last["low"])) - buf, atr_val,
                ["HTF EMA20 > EMA50 aligned", "Confirmed BOS above prior swing high", "Pullback retest & bullish reclaim"],
                {"bosLevel": broken_high["price"]},
            )
    else:
        broken_low = lows[-2]
        recent_high = highs[-1]
        bos_idx = -1
        scan_start = max(broken_low["index"] + 1, len(hist) - 1 - lookback)
        for i in range(scan_start, len(hist) - 1):
            if float(hist[i]["close"]) < broken_low["price"]:
                bos_idx = i
                break
        if bos_idx == -1:
            return None
        touched = broken_low["price"] - tol <= float(last["high"]) <= broken_low["price"] + tol
        reclaimed = float(last["close"]) < broken_low["price"] and float(last["close"]) < float(last["open"]) and float(prev["close"]) <= broken_low["price"] + tol
        if touched and reclaimed:
            return _build_candidate(
                spec, "SHORT", float(last["close"]), max(recent_high["price"], float(last["high"])) + buf, atr_val,
                ["HTF EMA20 < EMA50 aligned", "Confirmed BOS below prior swing low", "Pullback retest & bearish reclaim"],
                {"bosLevel": broken_low["price"]},
            )
    return None


def _eval_sweep_bms(spec: dict[str, Any], entry: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    if len(entry) < 40:
        return None
    params = spec["params"]
    lr = int(params.get("swingLeft", 2))
    bms_window = int(params.get("bmsWindow", 8))
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val

    hist = entry[-60:]
    last = hist[-1]
    highs, lows = find_confirmed_swings(hist[:-1], lr, lr)
    if len(highs) < 2 or len(lows) < 2:
        return None

    n = len(hist)
    start_scan = max(lr + 2, n - 1 - bms_window)

    ref_low = lows[-2]
    ref_high = highs[-1]
    for idx in range(start_scan, n - 1):
        b = hist[idx]
        if idx > ref_low["index"] and float(b["low"]) < ref_low["price"] and float(b["close"]) > ref_low["price"]:
            if float(last["close"]) > ref_high["price"] and ref_high["index"] >= ref_low["index"]:
                sweep_low = min(float(hist[k]["low"]) for k in range(idx, n))
                return _build_candidate(
                    spec, "LONG", float(last["close"]), sweep_low - buf, atr_val,
                    ["Confirmed swing low liquidity sweep", "Bullish BMS close above internal swing high"],
                    {"sweptLevel": ref_low["price"], "bmsLevel": ref_high["price"]},
                )

    ref_high2 = highs[-2]
    ref_low2 = lows[-1]
    for idx in range(start_scan, n - 1):
        b = hist[idx]
        if idx > ref_high2["index"] and float(b["high"]) > ref_high2["price"] and float(b["close"]) < ref_high2["price"]:
            if float(last["close"]) < ref_low2["price"] and ref_low2["index"] >= ref_high2["index"]:
                sweep_high = max(float(hist[k]["high"]) for k in range(idx, n))
                return _build_candidate(
                    spec, "SHORT", float(last["close"]), sweep_high + buf, atr_val,
                    ["Confirmed swing high liquidity sweep", "Bearish BMS close below internal swing low"],
                    {"sweptLevel": ref_high2["price"], "bmsLevel": ref_low2["price"]},
                )
    return None


def _eval_ob_rto_direct(spec: dict[str, Any], entry: list[dict[str, Any]], htf: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    if len(entry) < 40:
        return None
    params = spec["params"]
    htf_bias = _get_htf_bias(htf, int(params.get("htfEmaFast", 20)), int(params.get("htfEmaSlow", 50)))
    if not htf_bias:
        return None
    lookback = int(params.get("obLookbackBars", 24))
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val
    hist = entry[-(lookback + 10):]
    last = hist[-1]

    if htf_bias == "LONG":
        for i in range(len(hist) - 4, 1, -1):
            ob, c1, c2 = hist[i], hist[i + 1], hist[i + 2]
            if float(ob["close"]) < float(ob["open"]) and float(c2["low"]) > float(ob["high"]) and float(c1["close"]) > float(c1["open"]) and (float(c1["close"]) - float(c1["open"])) >= 0.8 * atr_val:
                if float(ob["low"]) - 0.1 * atr_val <= float(last["low"]) <= float(ob["high"]) and float(last["close"]) > float(ob["low"]) and float(last["close"]) > float(last["open"]):
                    return _build_candidate(
                        spec, "LONG", float(last["close"]), float(ob["low"]) - buf, atr_val,
                        ["HTF bullish trend", "Unmitigated bullish Order Block + FVG", "Direct Wade RTO tap & bullish close"],
                        {"obHigh": float(ob["high"]), "obLow": float(ob["low"])},
                    )
                break
    else:
        for i in range(len(hist) - 4, 1, -1):
            ob, c1, c2 = hist[i], hist[i + 1], hist[i + 2]
            if float(ob["close"]) > float(ob["open"]) and float(c2["high"]) < float(ob["low"]) and float(c1["close"]) < float(c1["open"]) and (float(c1["open"]) - float(c1["close"])) >= 0.8 * atr_val:
                if float(ob["low"]) <= float(last["high"]) <= float(ob["high"]) + 0.1 * atr_val and float(last["close"]) < float(ob["high"]) and float(last["close"]) < float(last["open"]):
                    return _build_candidate(
                        spec, "SHORT", float(last["close"]), float(ob["high"]) + buf, atr_val,
                        ["HTF bearish trend", "Unmitigated bearish Order Block + FVG", "Direct Wade RTO tap & bearish close"],
                        {"obHigh": float(ob["high"]), "obLow": float(ob["low"])},
                    )
                break
    return None


def _eval_ob_fvg_choch(spec: dict[str, Any], entry: list[dict[str, Any]], htf: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    if len(entry) < 40:
        return None
    params = spec["params"]
    htf_bias = _get_htf_bias(htf, int(params.get("htfEmaFast", 20)), int(params.get("htfEmaSlow", 50)))
    if not htf_bias:
        return None
    lookback = int(params.get("obLookbackBars", 24))
    choch_win = int(params.get("chochWindowBars", 6))
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val
    hist = entry[-(lookback + 10):]
    last = hist[-1]
    prev = hist[-2]

    if htf_bias == "LONG":
        for i in range(len(hist) - choch_win - 3, 1, -1):
            ob, c1, c2 = hist[i], hist[i + 1], hist[i + 2]
            if float(ob["close"]) < float(ob["open"]) and float(c2["low"]) > float(ob["high"]) and (float(c1["close"]) - float(c1["open"])) >= 0.8 * atr_val:
                tap_idx = -1
                for k in range(max(i + 3, len(hist) - choch_win), len(hist) - 1):
                    if float(hist[k]["low"]) <= float(ob["high"]) and float(hist[k]["close"]) >= float(ob["low"]):
                        tap_idx = k
                        break
                if tap_idx != -1 and float(last["close"]) > float(prev["high"]) and float(last["close"]) > float(last["open"]):
                    zone_low = min(float(ob["low"]), *(float(hist[k]["low"]) for k in range(tap_idx, len(hist))))
                    return _build_candidate(
                        spec, "LONG", float(last["close"]), zone_low - buf, atr_val,
                        ["HTF bullish trend", "SMC OB/FVG mitigated", "LTF bullish ChoCH close confirmation"],
                        {"obLow": float(ob["low"]), "tapIdx": tap_idx},
                    )
                break
    else:
        for i in range(len(hist) - choch_win - 3, 1, -1):
            ob, c1, c2 = hist[i], hist[i + 1], hist[i + 2]
            if float(ob["close"]) > float(ob["open"]) and float(c2["high"]) < float(ob["low"]) and (float(c1["open"]) - float(c1["close"])) >= 0.8 * atr_val:
                tap_idx = -1
                for k in range(max(i + 3, len(hist) - choch_win), len(hist) - 1):
                    if float(hist[k]["high"]) >= float(ob["low"]) and float(hist[k]["close"]) <= float(ob["high"]):
                        tap_idx = k
                        break
                if tap_idx != -1 and float(last["close"]) < float(prev["low"]) and float(last["close"]) < float(last["open"]):
                    zone_high = max(float(ob["high"]), *(float(hist[k]["high"]) for k in range(tap_idx, len(hist))))
                    return _build_candidate(
                        spec, "SHORT", float(last["close"]), zone_high + buf, atr_val,
                        ["HTF bearish trend", "SMC OB/FVG mitigated", "LTF bearish ChoCH close confirmation"],
                        {"obHigh": float(ob["high"]), "tapIdx": tap_idx},
                    )
                break
    return None


def _eval_ctb_sr(spec: dict[str, Any], entry: list[dict[str, Any]], htf: list[dict[str, Any]], atr_val: float, mode: str) -> dict[str, Any] | None:
    if len(entry) < 60:
        return None
    params = spec["params"]
    ema_fast_p = int(params.get("emaFast", 20))
    ema_slow_p = int(params.get("emaSlow", 50))
    closes = [float(c["close"]) for c in entry]
    e_fast = compute_ema(closes, ema_fast_p)
    e_slow = compute_ema(closes, ema_slow_p)
    if not e_fast or not e_slow:
        return None
    entry_bias = "LONG" if e_fast[-1] > e_slow[-1] else "SHORT" if e_fast[-1] < e_slow[-1] else None
    if not entry_bias:
        return None
    htf_bias = _get_htf_bias(htf, ema_fast_p, ema_slow_p)
    if htf_bias and htf_bias != entry_bias:
        return None

    sr_lookback = int(params.get("srLookback", 60))
    sr_touch = float(params.get("srTouchAtr", 0.5)) * atr_val
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val
    wick_ratio = float(params.get("pinWickRatio", 2.0))
    opp_ratio = float(params.get("oppositeWickMaxRatio", 0.5))

    hist = entry[-sr_lookback:-1]
    highs, lows = find_confirmed_swings(hist, 2, 2)
    last = entry[-1]
    prior = entry[-2]
    o, h, l, c = float(last["open"]), float(last["high"]), float(last["low"]), float(last["close"])
    po, pc = float(prior["open"]), float(prior["close"])
    rng = h - l
    if rng <= 0:
        return None
    body = abs(c - o)
    upper_wick = h - max(o, c)
    lower_wick = min(o, c) - l

    if entry_bias == "LONG":
        if not any(abs(l - s["price"]) <= sr_touch or abs(c - s["price"]) <= sr_touch for s in lows[-6:]):
            return None
        if mode == "PIN":
            if body > 0 and lower_wick >= wick_ratio * body and upper_wick <= opp_ratio * body and min(o, c) >= l + rng * (2.0 / 3.0):
                return _build_candidate(spec, "LONG", c, l - buf, atr_val, ["EMA20>EMA50 trend aligned", "Confirmed S/R touch", "Bullish Pin Bar"], {"pattern": "pin_bar"})
            return None
        if c > o and pc < po and c >= po and o <= pc:
            return _build_candidate(spec, "LONG", c, min(l, float(prior["low"])) - buf, atr_val, ["EMA20>EMA50 trend aligned", "Confirmed S/R touch", "Bullish Engulfing"], {"pattern": "bullish_engulfing"})
        return None
    else:
        if not any(abs(h - s["price"]) <= sr_touch or abs(c - s["price"]) <= sr_touch for s in highs[-6:]):
            return None
        if mode == "PIN":
            if body > 0 and upper_wick >= wick_ratio * body and lower_wick <= opp_ratio * body and max(o, c) <= h - rng * (2.0 / 3.0):
                return _build_candidate(spec, "SHORT", c, h + buf, atr_val, ["EMA20<EMA50 trend aligned", "Confirmed S/R touch", "Bearish Pin Bar"], {"pattern": "shooting_star"})
            return None
        if c < o and pc > po and c <= po and o >= pc:
            return _build_candidate(spec, "SHORT", c, max(h, float(prior["high"])) + buf, atr_val, ["EMA20<EMA50 trend aligned", "Confirmed S/R touch", "Bearish Engulfing"], {"pattern": "bearish_engulfing"})
        return None


def _eval_rayner_stage_rev(spec: dict[str, Any], entry: list[dict[str, Any]], htf: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    params = spec["params"]
    base_bars = int(params.get("baseBars", 8))
    max_base_atr = float(params.get("maxBaseRangeAtr", 3.0))
    rsi_period = int(params.get("rsiPeriod", 14))
    rsi_long_min = float(params.get("rsiLongMin", 52))
    rsi_short_max = float(params.get("rsiShortMax", 48))
    htf_touch_mult = float(params.get("htfSrTouchAtr", 0.75))
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val

    if len(entry) < max(40, base_bars + 10) or len(htf) < 30:
        return None
    htf_atr = compute_wilder_atr(htf, 14)
    if htf_atr <= 0:
        return None
    htf_highs, htf_lows = find_confirmed_swings(htf[-80:], 2, 2)
    rsi_arr = compute_wilder_rsi([float(c["close"]) for c in entry], rsi_period)
    if not rsi_arr:
        return None
    rsi_now = rsi_arr[-1]
    last = entry[-1]
    base = entry[-(base_bars + 1):-1]
    base_high = max(float(b["high"]) for b in base)
    base_low = min(float(b["low"]) for b in base)
    if base_high - base_low > max_base_atr * atr_val:
        return None

    if any(abs(base_low - s["price"]) <= htf_touch_mult * htf_atr for s in htf_lows[-6:]) and float(last["close"]) > base_high and rsi_now >= rsi_long_min:
        return _build_candidate(
            spec, "LONG", float(last["close"]), base_low - buf, atr_val,
            ["HTF major support zone", f"Stage 1 accumulation ({base_bars} bars)", "Breakout close + RSI momentum"],
            {"baseHigh": base_high, "baseLow": base_low, "rsi": round(rsi_now * 100.0) / 100.0},
        )
    if any(abs(base_high - s["price"]) <= htf_touch_mult * htf_atr for s in htf_highs[-6:]) and float(last["close"]) < base_low and rsi_now <= rsi_short_max:
        return _build_candidate(
            spec, "SHORT", float(last["close"]), base_high + buf, atr_val,
            ["HTF major resistance zone", f"Stage 3 distribution ({base_bars} bars)", "Breakdown close + RSI momentum"],
            {"baseHigh": base_high, "baseLow": base_low, "rsi": round(rsi_now * 100.0) / 100.0},
        )
    return None


def _eval_emp_ema_pullback(spec: dict[str, Any], entry: list[dict[str, Any]], htf: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    params = spec["params"]
    fast_p = int(params.get("emaFast", 21))
    slow_p = int(params.get("emaSlow", 55))
    touch_atr = float(params.get("pullbackTouchAtr", 0.35))
    swing_bars = int(params.get("swingLookbackBars", 5))
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val

    if len(entry) < slow_p + 5 or len(htf) < slow_p + 5:
        return None
    htf_bias = _get_htf_bias(htf, fast_p, slow_p)
    if not htf_bias:
        return None
    closes = [float(c["close"]) for c in entry]
    e_fast = compute_ema(closes, fast_p)
    e_slow = compute_ema(closes, slow_p)
    if len(e_fast) < 2 or len(e_slow) < 2:
        return None
    f_now, s_now = e_fast[-1], e_slow[-1]
    last = entry[-1]

    if htf_bias == "LONG" and f_now > s_now:
        if float(last["low"]) <= f_now + touch_atr * atr_val and float(last["close"]) > f_now and float(last["close"]) > float(last["open"]):
            sl = min(float(b["low"]) for b in entry[-swing_bars:]) - buf
            return _build_candidate(spec, "LONG", float(last["close"]), sl, atr_val, ["HTF & LTF EMA21>EMA55", "Pullback to EMA21 & bullish reclaim", "Structure swing low stop"], {"emaFast": f_now})
    elif htf_bias == "SHORT" and f_now < s_now:
        if float(last["high"]) >= f_now - touch_atr * atr_val and float(last["close"]) < f_now and float(last["close"]) < float(last["open"]):
            sl = max(float(b["high"]) for b in entry[-swing_bars:]) + buf
            return _build_candidate(spec, "SHORT", float(last["close"]), sl, atr_val, ["HTF & LTF EMA21<EMA55", "Pullback to EMA21 & bearish reclaim", "Structure swing high stop"], {"emaFast": f_now})
    return None


def _eval_emp_day1(spec: dict[str, Any], entry: list[dict[str, Any]], atr_val: float) -> dict[str, Any] | None:
    if len(entry) < 50:
        return None
    params = spec["params"]
    last = entry[-1]
    last_day = _utc_date_key(int(last["closeTime"]))
    prior_day_bars = [b for b in entry if _utc_date_key(int(b["closeTime"])) < last_day]
    if not prior_day_bars:
        return None
    prev_day = _utc_date_key(int(prior_day_bars[-1]["closeTime"]))
    day_bars = [b for b in prior_day_bars if _utc_date_key(int(b["closeTime"])) == prev_day]
    if not day_bars:
        return None

    hp = max(float(b["high"]) for b in day_bars)
    lp = min(float(b["low"]) for b in day_bars)
    cp = float(day_bars[-1]["close"])
    p = (hp + lp + cp) / 3.0
    r = hp - lp
    pivots = [p, p + 0.382 * r, p + 0.618 * r, p + r, p - 0.382 * r, p - 0.618 * r, p - r]

    today_bars = [b for b in entry if _utc_date_key(int(b["closeTime"])) == last_day]
    if not today_bars:
        return None
    pv_sum = 0.0
    v_sum = 0.0
    for b in today_bars:
        vol = max(float(b.get("volume") or 1.0), 1.0)
        pv_sum += ((float(b["high"]) + float(b["low"]) + float(b["close"])) / 3.0) * vol
        v_sum += vol
    vwap = pv_sum / v_sum if v_sum > 0 else float(last["close"])

    rsi_arr = compute_wilder_rsi([float(b["close"]) for b in entry[-45:]], int(params.get("rsiPeriod", 14)))
    stoch_p = int(params.get("stochPeriod", 14))
    if len(rsi_arr) < stoch_p + 4:
        return None
    stochs: list[float] = []
    for i in range(stoch_p, len(rsi_arr) + 1):
        win = rsi_arr[i - stoch_p : i]
        lo, hi = min(win), max(win)
        stochs.append(((rsi_arr[i - 1] - lo) / (hi - lo)) * 100.0 if hi > lo else 50.0)
    if len(stochs) < 4:
        return None
    k_now = (stochs[-1] + stochs[-2] + stochs[-3]) / 3.0
    k_prev = (stochs[-2] + stochs[-3] + stochs[-4]) / 3.0
    d_now = (k_now + k_prev) / 2.0
    d_prev = k_prev

    pivot_tol = float(params.get("pivotTouchAtr", 0.35)) * atr_val
    c = float(last["close"])
    if not any(abs(c - lvl) <= pivot_tol or (float(last["low"]) <= lvl <= float(last["high"])) for lvl in pivots):
        return None

    swing_bars = int(params.get("swingLookbackBars", 5))
    buf = float(spec["stopLossParams"]["atrMultiplier"]) * atr_val
    if k_prev <= d_prev and k_now > d_now and c > vwap:
        sl = min(float(b["low"]) for b in entry[-swing_bars:]) - buf
        return _build_candidate(spec, "LONG", c, sl, atr_val, ["Prior UTC day Fib pivot confluence", "Close above UTC session VWAP", "Stoch RSI bullish K/D cross (no OB/OS gate)"], {"vwap": round8(vwap)})
    if k_prev >= d_prev and k_now < d_now and c < vwap:
        sl = max(float(b["high"]) for b in entry[-swing_bars:]) + buf
        return _build_candidate(spec, "SHORT", c, sl, atr_val, ["Prior UTC day Fib pivot confluence", "Close below UTC session VWAP", "Stoch RSI bearish K/D cross (no OB/OS gate)"], {"vwap": round8(vwap)})
    return None


def evaluate_crypto_kb_strategy(
    strategy_id: str,
    entry_candles_raw: list[dict[str, Any]],
    htf_candles_raw: list[dict[str, Any]] | None = None,
    specs: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    if specs is None:
        specs = load_crypto_kb_specs()
    spec = specs[strategy_id]
    entry = only_closed_candles(entry_candles_raw)
    if not entry:
        return None
    last_close = int(entry[-1]["closeTime"])
    htf = [c for c in only_closed_candles(htf_candles_raw or []) if int(c["closeTime"]) <= last_close]
    atr_val = compute_wilder_atr(entry, int(spec["stopLossParams"]["atrPeriod"]))
    if atr_val <= 0:
        return None

    if strategy_id in ("KB-MS-BOS-RETEST-1H", "KB-MS-BOS-RETEST-4H"):
        return _eval_ms_bos_retest(spec, entry, htf, atr_val)
    if strategy_id in ("KB-SWEEP-BMS-15M", "KB-SWEEP-BMS-1H-ATR"):
        return _eval_sweep_bms(spec, entry, atr_val)
    if strategy_id == "KB-OB-RTO-DIRECT-1H":
        return _eval_ob_rto_direct(spec, entry, htf, atr_val)
    if strategy_id == "KB-OB-FVG-CHOCH-1H":
        return _eval_ob_fvg_choch(spec, entry, htf, atr_val)
    if strategy_id == "KB-CTB-SR-PIN-1H":
        return _eval_ctb_sr(spec, entry, htf, atr_val, "PIN")
    if strategy_id == "KB-CTB-SR-ENGULF-15M":
        return _eval_ctb_sr(spec, entry, htf, atr_val, "ENGULF")
    if strategy_id in ("KB-RAYNER-STAGE-REV-1H", "KB-RAYNER-STAGE-REV-4H"):
        return _eval_rayner_stage_rev(spec, entry, htf, atr_val)
    if strategy_id == "KB-EMP-EMA-PULLBACK-1H":
        return _eval_emp_ema_pullback(spec, entry, htf, atr_val)
    if strategy_id == "KB-EMP-DAY1-15M":
        return _eval_emp_day1(spec, entry, atr_val)
    raise ValueError(f"Unhandled strategyId: {strategy_id}")
