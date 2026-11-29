#!/usr/bin/env python3
"""
Pre-register and freeze the 12 Next-Generation Crypto Research Strategy Specifications
(6 Track A Intraday + 6 Track B Swing) BEFORE any backtesting is executed.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

OUTPUT_PATH = Path("/home/deploy/Signal-engine/research/crypto_next_generation/strategy_specs.json")

VERIFIED_SYMBOLS = [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT",
    "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT",
    "DOTUSDT", "TRXUSDT", "SUIUSDT", "NEARUSDT", "APTUSDT",
    "ARBUSDT", "OPUSDT", "UNIUSDT", "BCHUSDT",
]

VALID_CONFLICT_IDS = {
    "CONFLICT-STOCH-RSI-OB-OS",
    "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL",
    "CONFLICT-OB-DEFINITION-SMC-VS-WADE",
    "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO",
    "CONFLICT-FOREX-TRANSFERABILITY",
}


def canonical_json(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def compute_config_hash(spec: dict[str, Any]) -> str:
    hashable = {k: v for k, v in spec.items() if k not in {"configHash", "frozenAt"}}
    return hashlib.sha256(canonical_json(hashable).encode("utf-8")).hexdigest()[:16]


def build_raw_specs() -> list[dict[str, Any]]:
    return [
        # ---------------- TRACK A: INTRADAY (15m / 1h) ----------------
        {
            "strategyId": "NX-INTRA-1H-MS-REGIME-V1",
            "version": "1.0.0",
            "track": "TRACK_A_INTRADAY",
            "timeframe": "1h",
            "htfTimeframe": "4h",
            "family": "market_structure_bos_retest",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["wade-fx-setups:p005", "wade-fx-setups:p079", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "Use 0.60*ATR(14) structural swing buffer + 1.25% min stop floor.",
                "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO": "24/7 crypto; no FX London/NY killzone gate.",
                "CONFLICT-FOREX-TRANSFERABILITY": "Adapted to 24/7 crypto perpetuals with regime + funding model.",
            },
            "entryRules": {
                "htfBias": "4h close > EMA50 and EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "1h ADX(14) >= 22 and ATR(14)/SMA(ATR(14),50) >= 1.00",
                "trigger": "1h BOS followed by 61.8%-78.6% OTE pullback retest with bullish/bearish confirmation close",
            },
            "exitRules": {
                "stopLoss": "Structural swing low/high +/- 0.60*ATR(14), floored at 1.25% distance",
                "takeProfit": "2.20R fixed target",
                "maxHoldBars": 48,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-INTRA-1H-OB-CHOCH-V1",
            "version": "1.0.0",
            "track": "TRACK_A_INTRADAY",
            "timeframe": "1h",
            "htfTimeframe": "4h",
            "family": "smc_order_block_choch",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["smart-money-concepts:p018", "smart-money-concepts:p042", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-OB-DEFINITION-SMC-VS-WADE": "Require ChoCH confirmation after OB+FVG mitigation.",
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "Use 0.60*ATR(14) beyond OB extreme + 1.25% min stop floor.",
                "CONFLICT-FOREX-TRANSFERABILITY": "Adapted to 24/7 crypto perpetuals with ADX regime gate.",
            },
            "entryRules": {
                "htfBias": "4h EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "1h ADX(14) >= 20",
                "trigger": "Mitigation of unmitigated OB+FVG zone followed by 1h ChoCH confirmation close",
            },
            "exitRules": {
                "stopLoss": "OB distal edge +/- 0.60*ATR(14), floored at 1.25% distance",
                "takeProfit": "2.50R fixed target",
                "maxHoldBars": 48,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-INTRA-1H-EMA-PULLBACK-V1",
            "version": "1.0.0",
            "track": "TRACK_A_INTRADAY",
            "timeframe": "1h",
            "htfTimeframe": "4h",
            "family": "ema_trend_pullback",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["emperorbtc-manual:p142", "candlestick-trading-bible:p010", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "Replace 0.25*ATR wick stop with 1.50*ATR(14) structural stop + 1.25% floor.",
            },
            "entryRules": {
                "htfBias": "4h EMA20 > EMA50 and 1h EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "1h ADX(14) >= 22 and ATR(14)/SMA(ATR(14),50) >= 1.05",
                "trigger": "Pullback into 1h EMA20 zone followed by rejection/engulfing close back in trend direction",
            },
            "exitRules": {
                "stopLoss": "max(swing_buffer + 0.50*ATR(14), 1.50*ATR(14)), floored at 1.25%",
                "takeProfit": "2.20R fixed target",
                "maxHoldBars": 48,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-INTRA-1H-VWAP-SR-CROSS-V1",
            "version": "1.0.0",
            "track": "TRACK_A_INTRADAY",
            "timeframe": "1h",
            "htfTimeframe": "4h",
            "family": "vwap_pivot_stochrsi",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["emperorbtc-manual:p146", "emperorbtc-strategy-image:01", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-STOCH-RSI-OB-OS": "Use StochRSI %K/%D crossover only without OB/OS gating per TA 2.pdf p.146.",
                "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO": "Use 00:00 UTC anchored session VWAP and daily pivots.",
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "1.50*ATR(14) structural stop, floored at 1.25%.",
            },
            "entryRules": {
                "htfBias": "4h EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "1h ADX(14) >= 20",
                "trigger": "Price at UTC Daily Pivot S/R + Session VWAP confluence with StochRSI %K/%D crossover",
            },
            "exitRules": {
                "stopLoss": "1.50*ATR(14) beyond pivot/VWAP swing, floored at 1.25%",
                "takeProfit": "2.00R fixed target",
                "maxHoldBars": 36,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-INTRA-15M-SWEEP-BMS-V1",
            "version": "1.0.0",
            "track": "TRACK_A_INTRADAY",
            "timeframe": "15m",
            "htfTimeframe": "1h",
            "family": "liquidity_sweep_bms",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["wade-fx-setups:p046", "wade-fx-setups:p079", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "Replace 10-pip FX stop with 0.60*ATR(14) buffer + 0.80% min stop floor.",
                "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO": "24/7 crypto; no FX killzone restriction.",
                "CONFLICT-FOREX-TRANSFERABILITY": "Require 1h HTF ADX >= 22 and trend bias for crypto.",
            },
            "entryRules": {
                "htfBias": "1h EMA20 > EMA50 and 1h ADX(14) >= 22",
                "regimeGate": "15m ATR(14)/SMA(ATR(14),50) >= 1.05",
                "trigger": "15m swing liquidity sweep + immediate BMS close + pullback entry",
            },
            "exitRules": {
                "stopLoss": "Sweep extreme +/- 0.60*ATR(14), floored at 0.80% distance",
                "takeProfit": "2.50R fixed target",
                "maxHoldBars": 96,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-INTRA-15M-VOL-BREAKOUT-V1",
            "version": "1.0.0",
            "track": "TRACK_A_INTRADAY",
            "timeframe": "15m",
            "htfTimeframe": "1h",
            "family": "volatility_expansion_breakout",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["wade-fx-setups:p005", "emperorbtc-manual:p142", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "1.75*ATR(14) structural volatility stop + 0.85% min stop floor.",
                "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO": "24/7 crypto volume-confirmed breakout.",
            },
            "entryRules": {
                "htfBias": "1h EMA20 > EMA50 and 1h ADX(14) >= 20",
                "regimeGate": "Prior 10-bar BB width compression followed by volume >= 1.50x SMA(volume,20)",
                "trigger": "15m Donchian(20) breakout close aligned with 1h trend",
            },
            "exitRules": {
                "stopLoss": "1.75*ATR(14), floored at 0.85% distance",
                "takeProfit": "2.50R fixed target",
                "maxHoldBars": 96,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        # ---------------- TRACK B: SWING (4h / 1d) ----------------
        {
            "strategyId": "NX-SWING-4H-MS-BOS-V1",
            "version": "1.0.0",
            "track": "TRACK_B_SWING",
            "timeframe": "4h",
            "htfTimeframe": "1d",
            "family": "market_structure_bos_retest",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["wade-fx-setups:p005", "wade-fx-setups:p079", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "0.75*ATR(14) structural swing buffer + 2.00% min stop floor.",
                "CONFLICT-FOREX-TRANSFERABILITY": "1d HTF alignment + 4h ADX regime gate + 8h funding carry.",
            },
            "entryRules": {
                "htfBias": "1d close > EMA50 and EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "4h ADX(14) >= 20",
                "trigger": "4h BOS followed by 61.8%-78.6% OTE retest with confirmation close",
            },
            "exitRules": {
                "stopLoss": "Swing extreme +/- 0.75*ATR(14), floored at 2.00% distance",
                "takeProfit": "2.50R fixed target",
                "maxHoldBars": 84,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-SWING-4H-EMA-TREND-V1",
            "version": "1.0.0",
            "track": "TRACK_B_SWING",
            "timeframe": "4h",
            "htfTimeframe": "1d",
            "family": "ema_trend_pullback",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["emperorbtc-manual:p142", "candlestick-trading-bible:p010", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "2.00*ATR(14) structural stop + 2.00% min stop floor.",
            },
            "entryRules": {
                "htfBias": "1d EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "4h ADX(14) >= 20",
                "trigger": "4h pullback into EMA20/EMA50 zone + engulfing or pin-bar rejection close",
            },
            "exitRules": {
                "stopLoss": "2.00*ATR(14), floored at 2.00% distance",
                "takeProfit": "2.50R fixed target",
                "maxHoldBars": 84,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-SWING-4H-OB-MITIGATION-V1",
            "version": "1.0.0",
            "track": "TRACK_B_SWING",
            "timeframe": "4h",
            "htfTimeframe": "1d",
            "family": "smc_order_block_choch",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["smart-money-concepts:p018", "smart-money-concepts:p042", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-OB-DEFINITION-SMC-VS-WADE": "Require 4h ChoCH confirmation after OB mitigation.",
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "0.75*ATR(14) beyond OB + 2.00% min stop floor.",
                "CONFLICT-FOREX-TRANSFERABILITY": "1d bias + 8h funding carry modeled.",
            },
            "entryRules": {
                "htfBias": "1d EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "4h ADX(14) >= 18",
                "trigger": "4h OB mitigation + ChoCH confirmation close",
            },
            "exitRules": {
                "stopLoss": "OB distal edge +/- 0.75*ATR(14), floored at 2.00%",
                "takeProfit": "2.80R fixed target",
                "maxHoldBars": 84,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-SWING-4H-STAGE-REV-V1",
            "version": "1.0.0",
            "track": "TRACK_B_SWING",
            "timeframe": "4h",
            "htfTimeframe": "1d",
            "family": "stage_base_breakout",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["rayner-reversal:p006", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "2.00*ATR(14) structural stop beyond base + 2.00% floor.",
            },
            "entryRules": {
                "htfBias": "Do not trade counter to strong 1d trend (reject if opposing 1d ADX(14) >= 30)",
                "regimeGate": "4h >= 24-bar ATR compression base followed by range expansion >= 1.30x",
                "trigger": "Close outside multi-week base with volume >= 1.30x SMA(20)",
            },
            "exitRules": {
                "stopLoss": "2.00*ATR(14) inside base, floored at 2.00%",
                "takeProfit": "2.50R fixed target",
                "maxHoldBars": 84,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-SWING-1D-DONCHIAN-TREND-V1",
            "version": "1.0.0",
            "track": "TRACK_B_SWING",
            "timeframe": "1d",
            "htfTimeframe": "1d",
            "family": "donchian_macro_trend",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["wade-fx-setups:p005", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "2.00*ATR(14) structural stop + 3.00% min stop floor.",
                "CONFLICT-FOREX-TRANSFERABILITY": "24/7 daily close + 8h funding carry modeled.",
            },
            "entryRules": {
                "htfBias": "1d EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "1d ADX(14) >= 18",
                "trigger": "1d close breaks 20-day Donchian high/low in EMA trend direction",
            },
            "exitRules": {
                "stopLoss": "2.00*ATR(14), floored at 3.00% distance",
                "takeProfit": "3.00R fixed target",
                "maxHoldBars": 45,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
        {
            "strategyId": "NX-SWING-1D-PULLBACK-SWING-V1",
            "version": "1.0.0",
            "track": "TRACK_B_SWING",
            "timeframe": "1d",
            "htfTimeframe": "1d",
            "family": "daily_ema_pullback_swing",
            "status": "PRE_REGISTERED",
            "enabled": False,
            "approved": False,
            "tradingExecution": False,
            "market": "crypto_perpetual",
            "symbols": VERIFIED_SYMBOLS,
            "sourceCitations": ["emperorbtc-manual:p142", "candlestick-trading-bible:p010", "emperorbtc-stop-loss:p001"],
            "conflictResolutions": {
                "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL": "1.80*ATR(14) structural swing stop + 3.00% min stop floor.",
            },
            "entryRules": {
                "htfBias": "1d EMA20 > EMA50 (long); inverse for short",
                "regimeGate": "1d ADX(14) >= 20",
                "trigger": "3-to-8 day pullback touching 1d EMA20 followed by candlestick rejection/engulfing close",
            },
            "exitRules": {
                "stopLoss": "1.80*ATR(14) beyond pullback extreme, floored at 3.00% distance",
                "takeProfit": "2.50R fixed target",
                "maxHoldBars": 35,
            },
            "costProfile": {"primary": "cost-v2-20bps", "stress": "cost-v3-30bps", "fundingBpsPer8h": 1.0},
        },
    ]


def validate_specs(specs: list[dict[str, Any]]) -> None:
    if len(specs) > 12:
        raise ValueError(f"Exceeded max 12 variants: {len(specs)}")
    track_a = [s for s in specs if s["track"] == "TRACK_A_INTRADAY"]
    track_b = [s for s in specs if s["track"] == "TRACK_B_SWING"]
    if len(track_a) > 6 or len(track_b) > 6:
        raise ValueError(f"Track limit exceeded: A={len(track_a)}, B={len(track_b)}")
    ids = set()
    for s in specs:
        sid = s["strategyId"]
        if sid in ids:
            raise ValueError(f"Duplicate strategyId: {sid}")
        ids.add(sid)
        if s["enabled"] or s["approved"] or s["tradingExecution"]:
            raise ValueError(f"Safety violation on {sid}")
        if s["status"] != "PRE_REGISTERED":
            raise ValueError(f"Status must be PRE_REGISTERED on {sid}")
        if "TONUSDT" in s["symbols"] or len(s["symbols"]) != 19:
            raise ValueError(f"Invalid symbols on {sid}")
        if not s["sourceCitations"]:
            raise ValueError(f"Missing citations on {sid}")
        for cid in s["conflictResolutions"]:
            if cid not in VALID_CONFLICT_IDS:
                raise ValueError(f"Unknown conflict id {cid} on {sid}")
        if s["track"] == "TRACK_A_INTRADAY" and s["timeframe"] not in {"15m", "1h"}:
            raise ValueError(f"Invalid Track A timeframe {s['timeframe']} on {sid}")
        if s["track"] == "TRACK_B_SWING" and s["timeframe"] not in {"4h", "1d"}:
            raise ValueError(f"Invalid Track B timeframe {s['timeframe']} on {sid}")


def freeze_specs(output_path: Path = OUTPUT_PATH) -> dict[str, Any]:
    specs = build_raw_specs()
    validate_specs(specs)
    frozen_at = datetime.now(timezone.utc).isoformat()
    frozen_specs = []
    for s in specs:
        item = dict(s)
        item["configHash"] = compute_config_hash(item)
        item["frozenAt"] = frozen_at
        frozen_specs.append(item)

    bundle = {
        "schemaVersion": "2.0.0",
        "programme": "next-generation-crypto-research",
        "frozenAt": frozen_at,
        "tradingExecution": False,
        "backtestExecuted": False,
        "totalVariants": len(frozen_specs),
        "trackCounts": {
            "TRACK_A_INTRADAY": sum(1 for s in frozen_specs if s["track"] == "TRACK_A_INTRADAY"),
            "TRACK_B_SWING": sum(1 for s in frozen_specs if s["track"] == "TRACK_B_SWING"),
        },
        "strategies": frozen_specs,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(bundle, indent=2) + "\n")
    return bundle


if __name__ == "__main__":
    bundle = freeze_specs()
    print(f"Froze {bundle['totalVariants']} strategies -> {OUTPUT_PATH}")
    for s in bundle["strategies"]:
        print(f"  {s['track']} | {s['strategyId']} | {s['timeframe']} | {s['configHash']}")
