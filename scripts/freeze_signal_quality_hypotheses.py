#!/usr/bin/env python3
"""
Phase 5: Pre-register and freeze up to 8 source-derived strategy hypotheses
(3 Intraday + 5 Swing) BEFORE running any historical validation.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

OUT_PATH = Path("/home/deploy/Signal-engine/research/signal_quality/strategy_hypotheses.json")
SYMBOLS = [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT",
    "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT",
    "DOTUSDT", "TRXUSDT", "SUIUSDT", "NEARUSDT", "APTUSDT",
    "ARBUSDT", "OPUSDT", "UNIUSDT", "BCHUSDT",
]


def cfg_hash(item: dict[str, Any]) -> str:
    body = {k: v for k, v in item.items() if k not in {"configHash", "frozenAt"}}
    return hashlib.sha256(json.dumps(body, sort_keys=True, separators=(",", ":")).encode()).hexdigest()[:16]


def build_hypotheses() -> list[dict[str, Any]]:
    return [
        {
            "strategyId": "SQ-INTRA-1H-BOS-RETEST-V1",
            "version": "1.0.0",
            "track": "INTRADAY",
            "timeframe": "1h",
            "htfTimeframe": "4h",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "wade-fx-setups", "chunk": "wade-fx-setups:p005"}, {"sourceId": "wade-fx-setups", "chunk": "wade-fx-setups:p079"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "4h EMA20>EMA50 + 1h ADX>=22 + 1h causal BOS + EMA20 pullback confirmation",
            "stopRules": "max(swing+/-0.75*ATR14, 1.50% floor)",
            "exitRules": "2.50R TP or 48 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
        {
            "strategyId": "SQ-INTRA-1H-SWEEP-REV-V1",
            "version": "1.0.0",
            "track": "INTRADAY",
            "timeframe": "1h",
            "htfTimeframe": "4h",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "wade-fx-setups", "chunk": "wade-fx-setups:p046"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "4h EMA20>EMA50 + 1h ADX>=20 + 16-bar swing sweep + rejection close",
            "stopRules": "max(sweep+/-0.75*ATR14, 1.50% floor)",
            "exitRules": "2.50R TP or 36 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
        {
            "strategyId": "SQ-INTRA-1H-VOL-EXP-V1",
            "version": "1.0.0",
            "track": "INTRADAY",
            "timeframe": "1h",
            "htfTimeframe": "4h",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "emperorbtc-manual", "chunk": "emperorbtc-manual:p142"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "4h EMA20>EMA50 + prior compression relATR<=0.85 -> expansion relATR>=1.25 + 1h EMA alignment",
            "stopRules": "max(2.00*ATR14, 1.50% floor)",
            "exitRules": "2.50R TP or 48 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
        {
            "strategyId": "SQ-SWING-4H-BOS-RETEST-V1",
            "version": "1.0.0",
            "track": "SWING",
            "timeframe": "4h",
            "htfTimeframe": "1d",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "wade-fx-setups", "chunk": "wade-fx-setups:p005"}, {"sourceId": "wade-fx-setups", "chunk": "wade-fx-setups:p079"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "1d EMA20>EMA50 + 4h ADX>=20 + 4h BOS + EMA20 pullback close",
            "stopRules": "max(swing+/-0.75*ATR14, 2.00% floor)",
            "exitRules": "2.80R TP or 84 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
        {
            "strategyId": "SQ-SWING-4H-DAILY-PULLBACK-V1",
            "version": "1.0.0",
            "track": "SWING",
            "timeframe": "4h",
            "htfTimeframe": "1d",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "emperorbtc-manual", "chunk": "emperorbtc-manual:p142"}, {"sourceId": "candlestick-trading-bible", "chunk": "candlestick-trading-bible:p010"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "1d EMA20>EMA50 + 1d ADX>=20 + 4h pullback to EMA20 + engulfing/rejection close",
            "stopRules": "max(2.00*ATR14, 2.00% floor)",
            "exitRules": "2.50R TP or 84 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
        {
            "strategyId": "SQ-SWING-4H-FVG-MITIGATION-V1",
            "version": "1.0.0",
            "track": "SWING",
            "timeframe": "4h",
            "htfTimeframe": "1d",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "smart-money-concepts", "chunk": "smart-money-concepts:p018"}, {"sourceId": "smart-money-concepts", "chunk": "smart-money-concepts:p042"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "1d EMA20>EMA50 + 4h ADX>=18 + 4h FVG mitigation + confirmation close",
            "stopRules": "max(FVG+/-0.75*ATR14, 2.00% floor)",
            "exitRules": "2.80R TP or 84 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
        {
            "strategyId": "SQ-SWING-1D-VOL-EXP-TREND-V1",
            "version": "1.0.0",
            "track": "SWING",
            "timeframe": "1d",
            "htfTimeframe": "1d",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "wade-fx-setups", "chunk": "wade-fx-setups:p005"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "1d EMA20>EMA50 + 1d ADX>=20 + relATR>=1.05 + 20-day Donchian breakout",
            "stopRules": "max(2.00*ATR14, 3.00% floor)",
            "exitRules": "3.00R TP or 45 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
        {
            "strategyId": "SQ-SWING-1D-SWEEP-CONT-V1",
            "version": "1.0.0",
            "track": "SWING",
            "timeframe": "1d",
            "htfTimeframe": "1d",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "sources": [{"sourceId": "wade-fx-setups", "chunk": "wade-fx-setups:p046"}, {"sourceId": "rayner-reversal", "chunk": "rayner-reversal:p006"}, {"sourceId": "emperorbtc-stop-loss", "chunk": "emperorbtc-stop-loss:p001"}],
            "entryRules": "1d EMA20>EMA50 + 1d ADX>=18 + 10-day swing sweep + trend continuation close",
            "stopRules": "max(2.00*ATR14, 3.00% floor)",
            "exitRules": "2.80R TP or 40 bars max hold",
            "costProfile": {"primaryBps": 20, "stressBps": 30, "fundingBpsPer8h": 1.0},
            "symbols": SYMBOLS,
        },
    ]


def freeze_all() -> dict[str, Any]:
    hyps = build_hypotheses()
    assert len(hyps) <= 8
    now = datetime.now(timezone.utc).isoformat()
    frozen = []
    for h in hyps:
        item = dict(h)
        item["configHash"] = cfg_hash(item)
        item["frozenAt"] = now
        frozen.append(item)
    bundle = {
        "schemaVersion": "1.0.0",
        "programme": "signal-quality-programme",
        "frozenAt": now,
        "tradingExecution": False,
        "totalVariants": len(frozen),
        "intradayCount": sum(1 for x in frozen if x["track"] == "INTRADAY"),
        "swingCount": sum(1 for x in frozen if x["track"] == "SWING"),
        "hypotheses": frozen,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(bundle, indent=2) + "\n")
    print(f"Froze {len(frozen)} hypotheses -> {OUT_PATH}")
    for x in frozen:
        print(f"  {x['track']} | {x['strategyId']} | {x['timeframe']} | {x['configHash']}")
    return bundle


if __name__ == "__main__":
    freeze_all()
