from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass(frozen=True)
class HypothesisSpec:
    hypothesis_id: str
    candidate_name: str
    strategy_key: str
    research_family: str
    source_references: list[str]
    source_page_refs: list[str]
    structured_rules: list[str]
    entry_conditions: list[str]
    exit_conditions: list[str]
    stop_loss_logic: str
    take_profit_logic: str
    position_sizing: str
    supported_instruments: list[str]
    supported_timeframes: list[str]
    required_market_conditions: list[str]
    disqualifying_conditions: list[str]
    expected_behavior: str
    failure_conditions: list[str]
    known_limitations: list[str]
    implementation_version: str
    default_params: dict[str, Any]
    param_grid: list[dict[str, Any]]
    baseline_keys: list[str]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


HYPOTHESIS_REGISTRY: dict[str, HypothesisSpec] = {
    "CTB-SR-PIN-ENGULF": HypothesisSpec(
        hypothesis_id="CTB-SR-PIN-ENGULF",
        candidate_name="Candlestick Bible S/R + Trend + Pin/Engulfing",
        strategy_key="ctb-sr-pin-engulf",
        research_family="price_action_sr_confluence",
        source_references=["the-candlestick-trading-bible-(KohanFx.com).pdf"],
        source_page_refs=["pp. 10-120"],
        structured_rules=[
            "No isolated candlestick patterns without higher/current trend alignment (EMA20 vs EMA50).",
            "Price must touch a confirmed Support (LONG) or Resistance (SHORT) swing cluster within 0.5 * ATR(14).",
            "Completed candle must form a valid Pin Bar (wick >= 2x body, opposite wick <= 0.5x body) or Engulfing bar.",
        ],
        entry_conditions=[
            "EMA20 > EMA50 for LONG; EMA20 < EMA50 for SHORT",
            "Completed candle low/close within srTouchAtr * ATR(14) of recent confirmed swing level",
            "Pin Bar or Engulfing pattern on completed candle; enter next bar open",
        ],
        exit_conditions=[
            "Stop-loss hit (conservative stop-first on ambiguous bars)",
            "Target 1 (50%) at 2.0R and Target 2 (50%) at 3.0R",
            "Setup expiry after configured expiryBars",
        ],
        stop_loss_logic="Beyond signal candle wick extreme +/- slAtrBuffer (0.2) * ATR(14)",
        take_profit_logic="2.0R (50% allocation) and 3.0R (50% allocation)",
        position_sizing="1.0% risk per trade (risk_fraction=0.01) derived from entry-to-stop distance",
        supported_instruments=["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"],
        supported_timeframes=["15m", "1h", "4h"],
        required_market_conditions=["trending_bull", "trending_bear", "ranging"],
        disqualifying_conditions=["high_volatility_whipsaw", "invalid_or_incomplete_candles"],
        expected_behavior="Higher selectivity and win rate than standalone S/R rejection by filtering counter-trend and non-S/R candle patterns.",
        failure_conditions=[
            "Negative cost-adjusted OOS expectancy or OOS profit factor < 1.15",
            "Isolated parameter peak or single-symbol/single-regime concentration",
            "Insufficient sample (< 100 total trades or < 30 OOS trades)",
        ],
        known_limitations=[
            "Source book uses illustrative chart examples without explicit ATR tolerance multipliers; srTouchAtr=0.5 and slAtrBuffer=0.2 are explicit research assumptions.",
            "On 15m crypto perpetuals, taker fees + spread + slippage consume a substantial fraction of 2R expectancy.",
        ],
        implementation_version="1.0.0",
        default_params={"srTouchAtr": 0.5, "slAtrBuffer": 0.2, "pinWickRatio": 2.0, "minRewardRisk": 2.0, "target2Multiple": 3.0},
        param_grid=[
            {"srTouchAtr": 0.35, "slAtrBuffer": 0.2, "pinWickRatio": 2.0},
            {"srTouchAtr": 0.5, "slAtrBuffer": 0.2, "pinWickRatio": 2.0},
            {"srTouchAtr": 0.75, "slAtrBuffer": 0.2, "pinWickRatio": 2.0},
            {"srTouchAtr": 0.5, "slAtrBuffer": 0.35, "pinWickRatio": 2.0},
            {"srTouchAtr": 0.5, "slAtrBuffer": 0.2, "pinWickRatio": 1.75},
        ],
        baseline_keys=["support-resistance-rejection", "ema-trend-pullback"],
    ),
    "WADE-SWEEP-BMS": HypothesisSpec(
        hypothesis_id="WADE-SWEEP-BMS",
        candidate_name="Wade Liquidity Sweep + Break in Market Structure",
        strategy_key="wade-sweep-bms",
        research_family="liquidity_sweep_market_structure",
        source_references=["4_5994601076114852448.pdf"],
        source_page_refs=["pp. 46-118"],
        structured_rules=[
            "Identify confirmed prior swing high/low (left=2, right=2, zero lookahead).",
            "Liquidity Sweep (SH): bar wicks beyond prior confirmed swing low/high and closes back inside the range.",
            "Break in Market Structure (BMS): subsequent completed candle within bmsWindow (8) bars closes beyond opposing internal swing.",
        ],
        entry_conditions=[
            "Confirmed swing low/high swept within last bmsWindow bars",
            "Completed candle closes beyond opposing confirmed swing (BMS)",
            "Enter next bar open",
        ],
        exit_conditions=[
            "Stop-loss hit (conservative stop-first on ambiguous bars)",
            "Target 1 (50%) at 2.0R and Target 2 (50%) at 3.0R",
            "Setup expiry after configured expiryBars",
        ],
        stop_loss_logic="Beyond sweep wick extreme +/- slAtrBuffer (0.2) * ATR(14) (replaces FX-only 10-pip rule per CONFLICT-FIXED-PIP-VS-VOLATILITY-SL)",
        take_profit_logic="2.0R (50% allocation) and 3.0R (50% allocation)",
        position_sizing="1.0% risk per trade (risk_fraction=0.01) derived from entry-to-stop distance",
        supported_instruments=["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"],
        supported_timeframes=["15m", "1h", "4h"],
        required_market_conditions=["trending_bull", "trending_bear", "ranging"],
        disqualifying_conditions=["low_liquidity_chop", "invalid_or_incomplete_candles"],
        expected_behavior="Captures stop-hunt reversals confirmed by structural break while avoiding premature knife-catching.",
        failure_conditions=[
            "Negative cost-adjusted OOS expectancy or OOS profit factor < 1.15",
            "High sensitivity to bmsWindow or swingLeftRight lookback",
            "Insufficient sample (< 100 total trades or < 30 OOS trades)",
        ],
        known_limitations=[
            "Source material is grounded in 24/5 FX killzones (CONFLICT-SESSION-FILTER-FX-VS-CRYPTO, CONFLICT-FOREX-TRANSFERABILITY).",
            "Crypto 24/7 perpetuals exhibit wider stop-hunt wicks and weekend liquidity shifts.",
        ],
        implementation_version="1.0.0",
        default_params={"bmsWindow": 8, "slAtrBuffer": 0.2, "swingLeftRight": 2, "minRewardRisk": 2.0, "target2Multiple": 3.0},
        param_grid=[
            {"bmsWindow": 6, "slAtrBuffer": 0.2, "swingLeftRight": 2},
            {"bmsWindow": 8, "slAtrBuffer": 0.2, "swingLeftRight": 2},
            {"bmsWindow": 12, "slAtrBuffer": 0.2, "swingLeftRight": 2},
            {"bmsWindow": 8, "slAtrBuffer": 0.35, "swingLeftRight": 2},
            {"bmsWindow": 8, "slAtrBuffer": 0.2, "swingLeftRight": 3},
        ],
        baseline_keys=["market-structure-continuation", "trend-reversal-momentum"],
    ),
    "EMP-DAY-1": HypothesisSpec(
        hypothesis_id="EMP-DAY-1",
        candidate_name="EmperorBTC Day Trading Strategy 1 (Fib Pivots + VWAP + Stoch RSI)",
        strategy_key="emp-day-1",
        research_family="intraday_pivot_vwap_momentum",
        source_references=["TA 2.pdf", "E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg"],
        source_page_refs=["pp. 142-149"],
        structured_rules=[
            "Daily Fibonacci Pivots computed strictly from prior completed UTC day (zero lookahead).",
            "Session-anchored VWAP reset daily at 00:00 UTC.",
            "Stochastic RSI K/D cross ignoring OB/OS thresholds (TA 2.pdf p. 146).",
        ],
        entry_conditions=[
            "Price near prior UTC day Fib pivot (<= 0.35 * ATR)",
            "Close above/below session VWAP in trade direction",
            "Stochastic RSI K/D crossover in trade direction",
        ],
        exit_conditions=[
            "Stop-loss hit",
            "Target 1 (50%) at 2.0R and Target 2 (50%) at 3.0R",
        ],
        stop_loss_logic="5-bar structural low/high +/- 0.25 * ATR(14)",
        take_profit_logic="2.0R (50%) and 3.0R (50%)",
        position_sizing="1.0% risk per trade (risk_fraction=0.01)",
        supported_instruments=["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"],
        supported_timeframes=["15m", "1h"],
        required_market_conditions=["trending_bull", "trending_bear"],
        disqualifying_conditions=["ranging", "low_volatility"],
        expected_behavior="Intraday momentum continuation around daily pivots and VWAP; vulnerable to VWAP chop without volatility filter.",
        failure_conditions=[
            "Whipsaw losses in compressed/ranging VWAP sessions (TA 2.pdf pp. 145-148)",
            "Negative cost-adjusted expectancy",
        ],
        known_limitations=[
            "Stoch RSI parameters (14, 14, 3, 3) are explicit research assumptions (unspecified in source).",
        ],
        implementation_version="1.0.0",
        default_params={"minRewardRisk": 2.0, "target2Multiple": 3.0},
        param_grid=[{"minRewardRisk": 2.0, "target2Multiple": 3.0}],
        baseline_keys=["support-resistance-rejection"],
    ),
}


def get_hypothesis(hypothesis_id: str) -> HypothesisSpec:
    if hypothesis_id not in HYPOTHESIS_REGISTRY:
        raise KeyError(f"Unknown hypothesis '{hypothesis_id}'")
    return HYPOTHESIS_REGISTRY[hypothesis_id]


def list_hypotheses() -> list[dict[str, Any]]:
    return [spec.to_dict() for spec in HYPOTHESIS_REGISTRY.values()]
