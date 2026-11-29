#!/usr/bin/env python3
from __future__ import annotations

import bisect
import fcntl
import json
import os
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "research"))
sys.path.insert(0, str(ROOT / "scripts"))

from run_crypto_kb_qualification import (
    COST_TIERS,
    SYMBOLS,
    check_preflight,
    compute_metrics,
    dependence_stats,
    load_candles_from_staging,
    simulate_trade,
)
from signal_engine_research.crypto_kb_strategies import compute_wilder_atr
from signal_engine_research.crypto_kb_v2 import (
    evaluate_crypto_kb_v2_strategy,
    load_crypto_kb_v2_specs,
)

LOCK_PATH = Path("/tmp/se-phase2-qual.lock")
OUT_JSON = ROOT / "research" / "crypto_kb_v2_qualification_results.json"


def main() -> None:
    lock_f = open(LOCK_PATH, "w")
    fcntl.flock(lock_f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    ok, pre = check_preflight()
    if not ok:
        print(f"ABORT: resource preflight failed: {pre}", file=sys.stderr)
        sys.exit(2)

    specs = load_crypto_kb_v2_specs()
    candles = load_candles_from_staging()
    m1_opens = {sym: [int(b["openTime"]) for b in candles[sym]["1m"]] for sym in SYMBOLS}

    results: list[dict[str, Any]] = []
    for spec_id, spec in specs.items():
        t0 = time.monotonic()
        cooldown = int(spec["cooldownBars"])
        all_std, all_cons, tv_trades, oos_trades, pert_tv = [], [], [], [], []
        pert_spec = json.loads(json.dumps(spec))
        pert_spec["stopLossParams"]["atrMultiplier"] = float(spec["stopLossParams"]["atrMultiplier"]) * 1.10

        for sym in SYMBOLS:
            eb = candles[sym]["1h"]
            hb = candles[sym]["4h"]
            hc = [int(b["closeTime"]) for b in hb]
            n = len(eb)
            if n < 80:
                continue
            oos_start = int(n * 0.70)
            last_i, last_pi = -cooldown - 1, -cooldown - 1
            for idx in range(60, n - 1):
                win_e = eb[max(0, idx - 119) : idx + 1]
                cur_ms = int(win_e[-1]["closeTime"])
                hend = bisect.bisect_right(hc, cur_ms)
                win_h = hb[max(0, hend - 90) : hend]
                if idx - last_i >= cooldown:
                    sig = evaluate_crypto_kb_v2_strategy(spec_id, win_e, win_h, specs=specs)
                    if sig:
                        atr_val = compute_wilder_atr(win_e, 14)
                        ts = simulate_trade(spec, sym, sig, eb, idx, candles[sym]["1m"], m1_opens[sym], COST_TIERS["cost-v2-20bps"], atr_val)
                        if ts:
                            last_i = idx
                            tc = simulate_trade(spec, sym, sig, eb, idx, candles[sym]["1m"], m1_opens[sym], COST_TIERS["cost-v3-30bps"], atr_val)
                            all_std.append(ts)
                            if tc:
                                all_cons.append(tc)
                            (tv_trades if idx < oos_start else oos_trades).append(ts)
                if idx < oos_start and (idx - last_pi >= cooldown):
                    psig = evaluate_crypto_kb_v2_strategy(spec_id, win_e, win_h, specs={spec_id: pert_spec})
                    if psig:
                        atr_val = compute_wilder_atr(win_e, 14)
                        pt = simulate_trade(pert_spec, sym, psig, eb, idx, candles[sym]["1m"], m1_opens[sym], COST_TIERS["cost-v2-20bps"], atr_val)
                        if pt:
                            last_pi = idx
                            pert_tv.append(pt)

        ov_m = compute_metrics(all_std)
        c30_m = compute_metrics(all_cons)
        tv_m = compute_metrics(tv_trades)
        oos_m = compute_metrics(oos_trades)
        pert_m = compute_metrics(pert_tv)
        dep = dependence_stats(all_std, experiments_tested=len(specs))

        ordered = sorted(all_std, key=lambda t: t["entryTs"])
        wf_pos = 0
        if len(ordered) >= 20:
            chunk = len(ordered) // 4
            for fi in range(4):
                sub = ordered[fi * chunk : (fi + 1) * chunk if fi < 3 else len(ordered)]
                if sub and sum(t["netR"] for t in sub) > 0:
                    wf_pos += 1
        wf_ratio = wf_pos / 4.0

        sym_p: dict[str, float] = defaultdict(float)
        evt_p: dict[int, float] = defaultdict(float)
        for t in ordered:
            sym_p[t["symbol"]] += t["netR"]
            evt_p[t["entryTs"] // (4 * 3600 * 1000)] += t["netR"]
        tot_r = sum(t["netR"] for t in ordered)
        max_sym = (max(sym_p.values()) / tot_r) if tot_r > 0 and sym_p else 1.0
        max_evt = (max(evt_p.values()) / tot_r) if tot_r > 0 and evt_p else 1.0

        param_pass = tv_m["netExpectancyR"] > 0 and pert_m["netExpectancyR"] > 0
        shadow_fail = []
        if tv_m["netExpectancyR"] <= 0:
            shadow_fail.append(f"train_val_exp={tv_m['netExpectancyR']}<=0")
        if ov_m["trades"] < 100:
            shadow_fail.append(f"total_trades={ov_m['trades']}<100")
        if oos_m["trades"] < 30:
            shadow_fail.append(f"oos_trades={oos_m['trades']}<30")

        exp_fail = list(shadow_fail)
        if oos_m["profitFactor"] < 1.10:
            exp_fail.append(f"oos_pf={oos_m['profitFactor']}<1.10")
        if ov_m["profitFactor"] < 1.0:
            exp_fail.append(f"overall_pf={ov_m['profitFactor']}<1.0")
        if ov_m["maxDrawdownPct"] > 20.0:
            exp_fail.append(f"max_dd={ov_m['maxDrawdownPct']}%>20%")
        if not param_pass:
            exp_fail.append("param_sensitivity_fail")
        if tot_r <= 0 or max_sym > 0.50:
            exp_fail.append(f"symbol_concentration={round(max_sym, 2)}")
        if tot_r <= 0 or max_evt > 0.50:
            exp_fail.append(f"event_concentration={round(max_evt, 2)}")

        tier = "EXPERIMENTAL" if not exp_fail else ("SHADOW" if not shadow_fail else "DISABLED")
        row = {
            "strategyId": spec_id,
            "specHash": spec["specHash"],
            "overall": ov_m,
            "conservative30bps": c30_m,
            "trainVal": tv_m,
            "oos": oos_m,
            "dependence": dep,
            "walkForwardPositiveRatio": wf_ratio,
            "paramSensitivity": {"perturbedTrainVal": pert_m, "passed": param_pass},
            "concentration": {"maxSymbolShare": round(max_sym, 3), "maxEventShare": round(max_evt, 3)},
            "tierOutcome": tier,
            "tierFailReasons": exp_fail if tier != "EXPERIMENTAL" else [],
            "elapsedSec": round(time.monotonic() - t0, 2),
        }
        results.append(row)
        print(f"[{spec_id}] trades={ov_m['trades']} (OOS={oos_m['trades']}) TV_exp={tv_m['netExpectancyR']} OOS_PF={oos_m['profitFactor']} Ov_PF={ov_m['profitFactor']} DD={ov_m['maxDrawdownPct']}% tier={tier}", flush=True)

    tmp = OUT_JSON.with_suffix(".json.tmp")
    tmp.write_text(json.dumps({"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "variants": results}, indent=2) + "\n")
    os.replace(tmp, OUT_JSON)


if __name__ == "__main__":
    main()
