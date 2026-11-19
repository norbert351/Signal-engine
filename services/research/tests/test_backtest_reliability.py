from decimal import Decimal

from signal_engine_research.api import BacktestInput, run_backtest
from signal_engine_research.backtest import (
    Bar,
    Setup,
    purged_walk_forward,
    simulate,
    summarize,
)
from signal_engine_research.data_integrity import classify_bar_regimes, validate_dataset
from signal_engine_research.models import COST_SCENARIOS, CostModel

STEP = 3_600_000


def test_limit_entry_fills_only_when_touched_and_tracks_missed_entries():
    bars = [
        Bar(1 * STEP, Decimal("100"), Decimal("101"), Decimal("99"), Decimal("100"), close_timestamp=2 * STEP),
        Bar(2 * STEP, Decimal("102"), Decimal("105"), Decimal("101"), Decimal("104"), close_timestamp=3 * STEP),
        Bar(3 * STEP, Decimal("104"), Decimal("106"), Decimal("103"), Decimal("105"), close_timestamp=4 * STEP),
    ]
    costs = COST_SCENARIOS["base"]
    missed = simulate(
        bars,
        [Setup(1 * STEP, "long", Decimal("95"), Decimal("110"), Decimal("0.01"), entry_type="limit", limit_price=Decimal("99.5"))],
        costs,
    )
    assert missed == []

    filled = simulate(
        bars,
        [Setup(1 * STEP, "long", Decimal("95"), Decimal("110"), Decimal("0.01"), entry_type="limit", limit_price=Decimal("101.5"))],
        costs,
    )
    assert len(filled) == 1
    assert filled[0].entry == Decimal("101.5")
    assert filled[0].market_entry == Decimal("102")


def test_gap_through_stop_and_ambiguous_bar_are_recorded():
    bars = [
        Bar(1 * STEP, Decimal("100"), Decimal("101"), Decimal("99"), Decimal("100"), close_timestamp=2 * STEP),
        Bar(2 * STEP, Decimal("100"), Decimal("101"), Decimal("99"), Decimal("100"), close_timestamp=3 * STEP),
        Bar(3 * STEP, Decimal("92"), Decimal("112"), Decimal("90"), Decimal("93"), close_timestamp=4 * STEP),
    ]
    costs = CostModel(
        fee_bps_per_side=Decimal("0"),
        spread_bps=Decimal("0"),
        slippage_bps=Decimal("0"),
        funding_bps_per_8h=Decimal("0"),
    )
    trades = simulate(bars, [Setup(1 * STEP, "long", Decimal("95"), Decimal("110"), Decimal("0.01"))], costs)
    assert len(trades) == 1
    t = trades[0]
    assert t.exit_reason == "stop"
    assert t.exit == Decimal("92")
    assert t.ambiguous_bar is True
    assert t.gap_sl_slippage is True
    summary = summarize(trades)
    assert summary["ambiguous_bars"] == 1
    assert summary["gap_stop_trades"] == 1


def test_cost_attribution_and_r_multiples_and_scenario_ordering():
    bars = [
        Bar(1 * STEP, Decimal("100"), Decimal("101"), Decimal("99"), Decimal("100"), close_timestamp=2 * STEP),
        Bar(2 * STEP, Decimal("100"), Decimal("101"), Decimal("99"), Decimal("100"), close_timestamp=3 * STEP),
        Bar(3 * STEP, Decimal("100"), Decimal("111"), Decimal("99"), Decimal("110"), close_timestamp=4 * STEP),
    ]
    setup = Setup(1 * STEP, "long", Decimal("95"), Decimal("110"), Decimal("0.01"))
    results = {name: simulate(bars, [setup], model)[0] for name, model in COST_SCENARIOS.items()}

    assert results["optimistic"].net_r > results["base"].net_r > results["conservative"].net_r > results["stress"].net_r
    base_trade = results["base"]
    assert base_trade.gross_r == Decimal("2")
    assert base_trade.total_cost == base_trade.entry_cost + base_trade.exit_cost
    assert base_trade.total_cost > 0
    assert base_trade.net_r < base_trade.gross_r
    assert base_trade.cost_pct_of_risk > 0
    assert base_trade.net_pnl == base_trade.net_r * Decimal("0.01")


def test_dataset_integrity_detects_duplicates_gaps_invalid_ohlc_and_versions():
    good_bars = [
        Bar(i * STEP, Decimal("100"), Decimal("102"), Decimal("98"), Decimal("101"), close_timestamp=(i + 1) * STEP)
        for i in range(1, 51)
    ]
    good_report = validate_dataset(good_bars, "1h", "BTCUSDT", "crypto_perpetual")
    assert good_report.data_quality_status == "VALID"
    assert good_report.missing_candle_count == 0
    assert good_report.duplicate_count == 0

    # Same data -> identical deterministic version
    assert good_report.dataset_version == validate_dataset(good_bars, "1h", "BTCUSDT", "crypto_perpetual").dataset_version

    # Gap + duplicate + invalid OHLC
    bad_bars = list(good_bars)
    bad_bars.pop(10)  # missing candle
    bad_bars.append(good_bars[5])  # duplicate
    bad_bars.append(Bar(60 * STEP, Decimal("100"), Decimal("95"), Decimal("99"), Decimal("100"), close_timestamp=61 * STEP))  # invalid OHLC
    bad_report = validate_dataset(bad_bars, "1h", "BTCUSDT", "crypto_perpetual")
    assert bad_report.data_quality_status == "INVALID"
    assert bad_report.missing_candle_count == 1
    assert bad_report.duplicate_count == 1
    assert bad_report.invalid_ohlc_count == 1


def test_purged_walk_forward_enforces_purge_and_embargo_gaps():
    bars = [
        Bar(i * STEP, Decimal("100"), Decimal("102"), Decimal("99"), Decimal("101"), close_timestamp=(i + 1) * STEP)
        for i in range(1, 161)
    ]
    setups = [
        Setup(i * STEP, "long", Decimal("98"), Decimal("103"), Decimal("0.01"))
        for i in range(10, 150, 10)
    ]
    folds = purged_walk_forward(bars, setups, COST_SCENARIOS["base"], folds=4, purge_bars=5, embargo_bars=5)
    assert len(folds) >= 3
    for fold in folds:
        assert fold["trainEnd"] < fold["testStart"]
        assert fold["testStart"] - fold["trainEnd"] >= (5 + 5) * STEP


def test_regime_classification_and_api_integration():
    bars = [
        {
            "timestamp": i * STEP,
            "close_timestamp": (i + 1) * STEP,
            "open": str(100 + i * 0.5),
            "high": str(101 + i * 0.5),
            "low": str(99 + i * 0.5),
            "close": str(100.5 + i * 0.5),
            "volume": "25",
        }
        for i in range(1, 121)
    ]
    bar_objs = [
        Bar(b["timestamp"], Decimal(b["open"]), Decimal(b["high"]), Decimal(b["low"]), Decimal(b["close"]), close_timestamp=b["close_timestamp"])
        for b in bars
    ]
    regimes = classify_bar_regimes(bar_objs)
    assert len(regimes) == 120
    assert any(v != "unknown" for v in regimes.values())

    payload = BacktestInput(
        strategy_key="ema-trend-pullback",
        symbol="BTCUSDT",
        timeframe="1h",
        bars=bars,
        trend_bars=bars,
        setups=[{"signal_time": 40 * STEP, "direction": "long", "stop": "115", "target": "140"}],
        costs=COST_SCENARIOS["base"].model_dump(),
    )
    res = run_backtest(payload)
    assert res["datasetIntegrity"]["dataQualityStatus"] == "VALID"
    assert set(res["costScenarios"].keys()) == {"optimistic", "base", "conservative", "stress"}
    assert len(res["purgedWalkForward"]) >= 2
