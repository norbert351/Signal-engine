"""Regression tests for backtesting position sizing, chronological portfolio equity, and walk-forward post-processing."""

from dataclasses import replace
from decimal import Decimal

from signal_engine_research.backtest import (
    BACKTEST_ENGINE_VERSION,
    Bar,
    Setup,
    Trade,
    purged_walk_forward,
    purged_walk_forward_portfolio,
    simulate,
    summarize,
)
from signal_engine_research.models import CostModel

HOUR = 3_600_000
ZERO_COSTS = CostModel(
    fee_bps_per_side=Decimal("0"),
    spread_bps=Decimal("0"),
    slippage_bps=Decimal("0"),
    funding_bps_per_8h=Decimal("0"),
)


def _make_trade(
    entry_h: int,
    exit_h: int,
    net_ret: str,
    net_r: str,
    risk_frac: str,
    symbol: str = "BTCUSDT",
    direction: str = "long",
    stop_dist: str = "0.02",
) -> Trade:
    nr = Decimal(net_ret)
    r_mult = Decimal(net_r)
    rf = Decimal(risk_frac)
    pnl = r_mult * rf
    return Trade(
        direction=direction,
        entry_time=entry_h * HOUR,
        exit_time=exit_h * HOUR,
        entry=Decimal("100"),
        exit=Decimal("102"),
        gross_return=nr,
        net_return=nr,
        exit_reason="target" if nr > 0 else "stop",
        reward_risk=Decimal("2"),
        symbol=symbol,
        timeframe="1h",
        gross_pnl=pnl,
        net_pnl=pnl,
        gross_r=r_mult,
        net_r=r_mult,
        risk_fraction=rf,
        stop_distance_pct=Decimal(stop_dist),
    )


def test_position_sized_pnl_differs_from_unsized_returns_and_r_units():
    # Two trades with identical 1x price returns (+2% and -2%), but 2x vs 0.5x risk_fraction
    t1 = _make_trade(0, 1, "0.02", "1.0", "0.02", symbol="BTCUSDT")   # +0.02 PnL
    t2 = _make_trade(2, 3, "-0.02", "-1.0", "0.005", symbol="ETHUSDT")  # -0.005 PnL
    summary = summarize([t1, t2])

    assert summary["engine_version"] == BACKTEST_ENGINE_VERSION
    # Un-sized returns cancel out: PF = 1.0, net_expectancy = 0
    assert Decimal(summary["unsized"]["profit_factor"]) == Decimal("1")
    assert Decimal(summary["unsized"]["net_expectancy"]) == Decimal("0")
    # Position-sized PnL is positive: +0.02 vs -0.005 -> PF = 4.0, net_exp = +0.0075
    assert Decimal(summary["position_sized"]["profit_factor"]) == Decimal("4")
    assert Decimal(summary["position_sized"]["net_expectancy"]) == Decimal("0.0075")
    assert Decimal(summary["position_sized"]["net_pnl_sum"]) == Decimal("0.015")
    # R-units remain pure per-unit-of-risk: average_r = 0, cumulative_r = 0
    assert Decimal(summary["risk_units"]["average_r"]) == Decimal("0")
    assert Decimal(summary["risk_units"]["cumulative_r"]) == Decimal("0")
    # Risk & leverage diagnostics
    assert Decimal(summary["portfolio_diagnostics"]["avg_risk_fraction"]) == Decimal("0.0125")
    assert Decimal(summary["portfolio_diagnostics"]["max_risk_fraction"]) == Decimal("0.02")
    assert Decimal(summary["portfolio_diagnostics"]["max_implied_leverage"]) == Decimal("1")


def test_summarize_is_chronologically_order_invariant():
    trades = [
        _make_trade(0, 1, "0.04", "2.0", "0.01", symbol="BTCUSDT"),
        _make_trade(2, 3, "-0.02", "-1.0", "0.01", symbol="BTCUSDT"),
        _make_trade(4, 5, "-0.02", "-1.0", "0.01", symbol="ETHUSDT"),
        _make_trade(6, 7, "0.04", "2.0", "0.01", symbol="ETHUSDT"),
    ]
    s_chrono = summarize(trades)
    s_shuffled = summarize([trades[3], trades[1], trades[0], trades[2]])
    assert s_chrono["max_drawdown"] == s_shuffled["max_drawdown"]
    assert s_chrono["position_sized"]["max_drawdown"] == s_shuffled["position_sized"]["max_drawdown"]
    assert s_chrono["position_sized"]["compounded_return"] == s_shuffled["position_sized"]["compounded_return"]


def test_overlapping_positions_use_entry_equity_and_track_exposure_and_durations():
    # t1: enters h=0, exits h=10, +10% PnL (entry_eq=1.0 -> +0.10)
    # t2: enters h=2, exits h=6,  -5% PnL  (entry_eq=1.0 -> -0.05, NOT 1.10 * -0.05!)
    # t3: enters h=10, exits h=14, +5% PnL (t1 & t2 already exited at h=10 -> entry_eq=1.05)
    t1 = _make_trade(0, 10, "0.10", "5.0", "0.02", symbol="BTCUSDT", direction="long")
    t2 = _make_trade(2, 6, "-0.05", "-2.5", "0.02", symbol="ETHUSDT", direction="long")
    t3 = _make_trade(10, 14, "0.05", "2.5", "0.02", symbol="SOLUSDT", direction="short")

    s = summarize([t1, t2, t3])
    ps = s["position_sized"]
    diag = s["portfolio_diagnostics"]

    # At h=6: eq = 1.0 - 0.05 = 0.95 (drawdown = 5% from peak 1.0, trough = 0.95)
    # At h=10: eq = 0.95 + 0.10 = 1.05 (recovered after 10h)
    # At h=14: eq = 1.05 + 1.05 * 0.05 = 1.1025
    assert Decimal(ps["trough_equity"]) == Decimal("0.95")
    assert Decimal(ps["max_drawdown"]) == Decimal("0.05")
    assert Decimal(ps["peak_equity"]) == Decimal("1.1025")
    assert Decimal(ps["compounded_return"]) == Decimal("0.1025")
    assert Decimal(ps["drawdown_duration_hours"]) == Decimal("6")
    assert Decimal(ps["recovery_duration_hours"]) == Decimal("10")

    assert diag["max_concurrent_positions"] == 2
    assert diag["max_same_direction_exposure"] == 2
    assert Decimal(diag["max_aggregate_open_risk"]) == Decimal("0.04")
    assert diag["max_symbol_concurrent"] == 1
    assert set(diag["symbol_concentration"].keys()) == {"BTCUSDT", "ETHUSDT", "SOLUSDT"}


def test_purged_walk_forward_and_portfolio_apply_h2_and_h4_post_processing_without_leakage():
    bars_btc = [
        Bar(i * HOUR, Decimal("100"), Decimal("102"), Decimal("99"), Decimal("101"), close_timestamp=(i + 1) * HOUR)
        for i in range(1, 161)
    ]
    bars_eth = list(bars_btc)
    setups_btc = [
        Setup(i * HOUR, "long", Decimal("98"), Decimal("101.5"), Decimal("0.02"), symbol="BTCUSDT", timeframe="1h")
        for i in range(5, 155, 8)
    ]
    setups_eth = [
        Setup(i * HOUR, "long", Decimal("98"), Decimal("101.5"), Decimal("0.02"), symbol="ETHUSDT", timeframe="1h")
        for i in range(5, 155, 8)
    ]

    def h2_throttle(trades: list[Trade]) -> list[Trade]:
        return [replace(t, net_pnl=t.net_pnl * Decimal("0.25"), risk_fraction=t.risk_fraction * Decimal("0.25")) for t in trades]

    def h4_anti_overlap_one_per_ts(trades: list[Trade]) -> list[Trade]:
        kept: list[Trade] = []
        active: list[Trade] = []
        for t in sorted(trades, key=lambda x: x.entry_time):
            active = [a for a in active if a.exit_time > t.entry_time]
            if len(active) >= 1:
                continue
            active.append(t)
            kept.append(t)
        return kept

    base_single = purged_walk_forward(bars_btc, setups_btc, ZERO_COSTS, folds=4, purge_bars=5, embargo_bars=5)
    h2_single = purged_walk_forward(bars_btc, setups_btc, ZERO_COSTS, folds=4, purge_bars=5, embargo_bars=5, trade_post_fn=h2_throttle)
    assert len(base_single) == len(h2_single) >= 3
    for bf, hf in zip(base_single, h2_single):
        assert bf["trainEnd"] < bf["testStart"]
        if bf["test"]["trades"] > 0:
            assert Decimal(hf["test"]["position_sized"]["net_pnl_sum"]) < Decimal(bf["test"]["position_sized"]["net_pnl_sum"])

    streams = [(bars_btc, setups_btc), (bars_eth, setups_eth)]
    base_port = purged_walk_forward_portfolio(streams, ZERO_COSTS, folds=4, purge_bars=5, embargo_bars=5)
    h4_port = purged_walk_forward_portfolio(streams, ZERO_COSTS, folds=4, purge_bars=5, embargo_bars=5, trade_post_fn=h4_anti_overlap_one_per_ts)
    for bf, hf in zip(base_port, h4_port):
        assert hf["test"]["trades"] < bf["test"]["trades"]
        assert hf["test"]["portfolio_diagnostics"]["max_concurrent_positions"] <= 1


def test_backtest_is_deterministic_and_reproducible():
    bars = [
        Bar(i * HOUR, Decimal("100"), Decimal("103"), Decimal("98"), Decimal("101"), close_timestamp=(i + 1) * HOUR)
        for i in range(1, 20)
    ]
    setups = [
        Setup(2 * HOUR, "long", Decimal("95"), Decimal("102"), Decimal("0.01")),
        Setup(8 * HOUR, "long", Decimal("95"), Decimal("102"), Decimal("0.015")),
    ]
    r1 = summarize(simulate(bars, setups, ZERO_COSTS))
    r2 = summarize(simulate(bars, setups, ZERO_COSTS))
    assert r1 == r2
