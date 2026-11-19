from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Literal
from .models import CostModel
from .engine import net_return as calculate_net_return


@dataclass(frozen=True)
class Bar:
    timestamp: int
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    close_timestamp: int | None = None
    volume: Decimal = Decimal("0")
    complete: bool = True


@dataclass(frozen=True)
class Setup:
    signal_time: int
    direction: Literal["long", "short"]
    stop: Decimal
    target: Decimal
    risk_fraction: Decimal
    target2: Decimal | None = None
    target1_allocation_pct: Decimal = Decimal("50")
    target2_allocation_pct: Decimal = Decimal("50")
    expires_at: int | None = None
    symbol: str | None = None
    timeframe: str | None = None
    trading_style: str | None = None
    entry_type: Literal["market", "limit"] = "market"
    limit_price: Decimal | None = None
    regime: str | None = None


@dataclass(frozen=True)
class Trade:
    direction: str
    entry_time: int
    exit_time: int
    entry: Decimal
    exit: Decimal
    gross_return: Decimal
    net_return: Decimal
    exit_reason: str
    reward_risk: Decimal = Decimal("0")
    symbol: str | None = None
    timeframe: str | None = None
    trading_style: str | None = None
    market_entry: Decimal = Decimal("0")
    market_exit: Decimal = Decimal("0")
    gross_pnl: Decimal = Decimal("0")
    entry_cost: Decimal = Decimal("0")
    exit_cost: Decimal = Decimal("0")
    total_cost: Decimal = Decimal("0")
    net_pnl: Decimal = Decimal("0")
    gross_r: Decimal = Decimal("0")
    net_r: Decimal = Decimal("0")
    cost_pct_of_risk: Decimal = Decimal("0")
    ambiguous_bar: bool = False
    gap_sl_slippage: bool = False
    regime: str | None = None


def _cost_components(costs: CostModel, holding_hours: Decimal) -> tuple[Decimal, Decimal]:
    """Return (entry_cost_fraction, exit_cost_fraction) consistent with engine.net_return."""
    half_spread = costs.spread_bps / Decimal("2")
    entry_bps = costs.fee_bps_per_side + half_spread + costs.slippage_bps
    funding_bps = costs.funding_bps_per_8h * (holding_hours / Decimal("8"))
    exit_bps = costs.fee_bps_per_side + half_spread + costs.slippage_bps + funding_bps
    return entry_bps / Decimal("10000"), exit_bps / Decimal("10000")


def simulate(bars: list[Bar], setups: list[Setup], costs: CostModel) -> list[Trade]:
    """Enter next bar open (or verified limit touch), model partial targets, and resolve ambiguous bars stop-first."""
    ordered = sorted(bars, key=lambda b: b.timestamp)
    if len({b.timestamp for b in ordered}) != len(ordered):
        raise ValueError("bar timestamps must be unique")
    setup_by_time = {s.signal_time: s for s in setups}
    trades: list[Trade] = []
    next_available_index = 0
    for i, bar in enumerate(ordered[:-1]):
        setup = setup_by_time.get(bar.timestamp)
        if setup is None or i + 1 < next_available_index:
            continue
        entry_bar = ordered[i + 1]
        is_long = setup.direction == "long"

        if setup.entry_type == "limit" and setup.limit_price is not None:
            limit_px = setup.limit_price
            if not (entry_bar.low <= limit_px <= entry_bar.high):
                continue
            entry = min(limit_px, entry_bar.open) if is_long else max(limit_px, entry_bar.open)
        else:
            entry = entry_bar.open

        position_costs = costs.model_copy(
            update={"funding_bps_per_8h": costs.funding_bps_per_8h if is_long else -costs.funding_bps_per_8h}
        )
        risk = entry - setup.stop if is_long else setup.stop - entry
        if risk <= 0 or (is_long and entry >= setup.target) or (not is_long and entry <= setup.target):
            continue
        risk_pct = risk / entry
        reward = abs(setup.target - entry)
        reward_risk = reward / risk
        targets = [(setup.target, setup.target1_allocation_pct if setup.target2 is not None else Decimal("100"))]
        if setup.target2 is not None:
            targets.append((setup.target2, setup.target2_allocation_pct))
        remaining = Decimal("100")
        realized_gross = Decimal("0")
        realized_net = Decimal("0")
        realized_entry_cost = Decimal("0")
        realized_exit_cost = Decimal("0")
        target_index = 0
        exit_price = entry
        exit_time = entry_bar.timestamp
        reason = "data_end"
        closed = False
        ambiguous_bar = False
        gap_sl_slippage = False
        last_close = entry_bar.close
        last_close_time = entry_bar.close_timestamp if entry_bar.close_timestamp is not None else entry_bar.timestamp

        for future_index, future in enumerate(ordered[i + 1 :], start=i + 1):
            future_close_time = future.close_timestamp if future.close_timestamp is not None else future.timestamp
            if setup.expires_at is not None and future_close_time > setup.expires_at:
                exit_price = last_close
                exit_time = last_close_time
                gross = (exit_price - entry) / entry if is_long else (entry - exit_price) / entry
                holding_hours = Decimal(exit_time - entry_bar.timestamp) / Decimal("3600000")
                weight = remaining / Decimal("100")
                e_cost, x_cost = _cost_components(position_costs, holding_hours)
                realized_gross += weight * gross
                realized_net += weight * calculate_net_return(gross, position_costs, holding_hours)
                realized_entry_cost += weight * e_cost
                realized_exit_cost += weight * x_cost
                remaining = Decimal("0")
                reason = "expired"
                next_available_index = future_index
                closed = True
                break
            last_close = future.close
            last_close_time = future_close_time
            stop_hit = future.low <= setup.stop if is_long else future.high >= setup.stop
            next_target = targets[target_index][0] if target_index < len(targets) else None
            target_reachable = (
                (future.high >= next_target if is_long else future.low <= next_target)
                if next_target is not None
                else False
            )
            if stop_hit and target_reachable:
                ambiguous_bar = True
            if stop_hit:
                if is_long and future.open < setup.stop:
                    gap_sl_slippage = True
                elif not is_long and future.open > setup.stop:
                    gap_sl_slippage = True
                exit_price = min(setup.stop, future.open) if is_long else max(setup.stop, future.open)
                exit_time = future.close_timestamp if future.close_timestamp is not None else future.timestamp
                gross = (exit_price - entry) / entry if is_long else (entry - exit_price) / entry
                holding_hours = Decimal(exit_time - entry_bar.timestamp) / Decimal("3600000")
                weight = remaining / Decimal("100")
                e_cost, x_cost = _cost_components(position_costs, holding_hours)
                realized_gross += weight * gross
                realized_net += weight * calculate_net_return(gross, position_costs, holding_hours)
                realized_entry_cost += weight * e_cost
                realized_exit_cost += weight * x_cost
                remaining = Decimal("0")
                reason = "stop"
                next_available_index = future_index + 1
                closed = True
                break
            while target_index < len(targets):
                target, allocation = targets[target_index]
                target_hit = future.high >= target if is_long else future.low <= target
                if not target_hit:
                    break
                portion = min(remaining, allocation)
                gross = (target - entry) / entry if is_long else (entry - target) / entry
                t_exit = future.close_timestamp if future.close_timestamp is not None else future.timestamp
                holding_hours = Decimal(t_exit - entry_bar.timestamp) / Decimal("3600000")
                weight = portion / Decimal("100")
                e_cost, x_cost = _cost_components(position_costs, holding_hours)
                realized_gross += weight * gross
                realized_net += weight * calculate_net_return(gross, position_costs, holding_hours)
                realized_entry_cost += weight * e_cost
                realized_exit_cost += weight * x_cost
                remaining -= portion
                exit_price, exit_time = target, t_exit
                target_index += 1
            if remaining <= Decimal("0.0001"):
                remaining = Decimal("0")
                reason = "target"
                next_available_index = future_index + 1
                closed = True
                break

        if not closed:
            future = ordered[-1]
            exit_price = future.close
            exit_time = future.close_timestamp if future.close_timestamp is not None else future.timestamp
            if remaining > 0:
                gross = (exit_price - entry) / entry if is_long else (entry - exit_price) / entry
                holding_hours = Decimal(exit_time - entry_bar.timestamp) / Decimal("3600000")
                weight = remaining / Decimal("100")
                e_cost, x_cost = _cost_components(position_costs, holding_hours)
                realized_gross += weight * gross
                realized_net += weight * calculate_net_return(gross, position_costs, holding_hours)
                realized_entry_cost += weight * e_cost
                realized_exit_cost += weight * x_cost
            reason = "data_end"
            next_available_index = len(ordered)

        total_cost = realized_entry_cost + realized_exit_cost
        gross_r = realized_gross / risk_pct if risk_pct > 0 else Decimal("0")
        net_r = realized_net / risk_pct if risk_pct > 0 else Decimal("0")
        cost_pct_of_risk = (total_cost / risk_pct * Decimal("100")) if risk_pct > 0 else Decimal("0")
        gross_pnl = gross_r * setup.risk_fraction
        net_pnl = net_r * setup.risk_fraction

        trades.append(
            Trade(
                direction=setup.direction,
                entry_time=entry_bar.timestamp,
                exit_time=exit_time,
                entry=entry,
                exit=exit_price,
                gross_return=realized_gross,
                net_return=realized_net,
                exit_reason=reason,
                reward_risk=reward_risk,
                symbol=setup.symbol,
                timeframe=setup.timeframe,
                trading_style=setup.trading_style,
                market_entry=entry_bar.open,
                market_exit=exit_price,
                gross_pnl=gross_pnl,
                entry_cost=realized_entry_cost,
                exit_cost=realized_exit_cost,
                total_cost=total_cost,
                net_pnl=net_pnl,
                gross_r=gross_r,
                net_r=net_r,
                cost_pct_of_risk=cost_pct_of_risk,
                ambiguous_bar=ambiguous_bar,
                gap_sl_slippage=gap_sl_slippage,
                regime=setup.regime,
            )
        )
    return trades


def summarize(trades: list[Trade]) -> dict[str, Any]:
    if not trades:
        return {
            "trades": 0,
            "winning_trades": 0,
            "losing_trades": 0,
            "break_even_trades": 0,
            "win_rate": "0",
            "profit_factor": "0",
            "expectancy": "0",
            "gross_expectancy": "0",
            "net_expectancy": "0",
            "average_win": "0",
            "average_loss": "0",
            "average_r": "0",
            "gross_average_r": "0",
            "payoff_ratio": "0",
            "sharpe_ratio": "0",
            "sortino_ratio": "0",
            "recovery_factor": "0",
            "average_holding_hours": "0",
            "median_holding_hours": "0",
            "max_drawdown": "0",
            "net_return": "0",
            "gross_return": "0",
            "total_transaction_costs": "0",
            "cost_to_gross_profit_ratio": "0",
            "consecutive_losses": 0,
            "average_reward_risk": "0",
            "gross_win": "0",
            "gross_loss": "0",
            "stop_trades": 0,
            "target_trades": 0,
            "expired_trades": 0,
            "ambiguous_bars": 0,
            "gap_stop_trades": 0,
        }
    wins = [t.net_return for t in trades if t.net_return > 0]
    losses = [t.net_return for t in trades if t.net_return < 0]
    break_even = [t for t in trades if t.net_return == 0]
    gross_win = sum(wins, Decimal("0"))
    gross_loss = abs(sum(losses, Decimal("0")))
    returns = [t.net_return for t in trades]
    gross_returns = [t.gross_return for t in trades]
    count = Decimal(len(returns))
    mean = sum(returns, Decimal("0")) / count
    gross_mean = sum(gross_returns, Decimal("0")) / count
    variance = sum(((value - mean) ** 2 for value in returns), Decimal("0")) / count
    standard_deviation = variance.sqrt()
    downside = [min(value, Decimal("0")) for value in returns]
    downside_variance = sum((value**2 for value in downside), Decimal("0")) / count
    downside_deviation = downside_variance.sqrt()
    root_count = count.sqrt()

    equity = peak = Decimal("1")
    gross_equity = Decimal("1")
    max_dd = Decimal("0")
    for trade in trades:
        equity *= Decimal("1") + trade.net_return
        gross_equity *= Decimal("1") + trade.gross_return
        peak = max(peak, equity)
        if peak > 0:
            max_dd = max(max_dd, (peak - equity) / peak)

    net_total_ret = equity - Decimal("1")
    gross_total_ret = gross_equity - Decimal("1")
    average_win = gross_win / Decimal(len(wins)) if wins else Decimal("0")
    average_loss = gross_loss / Decimal(len(losses)) if losses else Decimal("0")
    holding_hours = sorted(Decimal(t.exit_time - t.entry_time) / Decimal("3600000") for t in trades)
    mid = len(holding_hours) // 2
    median_holding = (
        holding_hours[mid]
        if len(holding_hours) % 2 == 1
        else (holding_hours[mid - 1] + holding_hours[mid]) / Decimal("2")
    )

    streak = 0
    worst_streak = 0
    for trade in sorted(trades, key=lambda item: item.exit_time):
        if trade.net_return < 0:
            streak += 1
            worst_streak = max(worst_streak, streak)
        else:
            streak = 0

    reward_risks = [t.reward_risk for t in trades if t.reward_risk > 0]
    average_reward_risk = (
        sum(reward_risks, Decimal("0")) / Decimal(len(reward_risks)) if reward_risks else Decimal("0")
    )
    avg_net_r = sum((t.net_r for t in trades), Decimal("0")) / count
    avg_gross_r = sum((t.gross_r for t in trades), Decimal("0")) / count
    total_costs = sum((t.total_cost for t in trades), Decimal("0"))
    gross_profit_sum = sum((r for r in gross_returns if r > 0), Decimal("0"))
    cost_to_gross_profit = total_costs / gross_profit_sum if gross_profit_sum > 0 else Decimal("0")
    recovery_factor = net_total_ret / max_dd if max_dd > 0 else Decimal("0")

    return {
        "trades": len(trades),
        "winning_trades": len(wins),
        "losing_trades": len(losses),
        "break_even_trades": len(break_even),
        "win_rate": str(Decimal(len(wins)) / count),
        "profit_factor": str(gross_win / gross_loss) if gross_loss else ("Infinity" if gross_win else "0"),
        "expectancy": str(mean),
        "gross_expectancy": str(gross_mean),
        "net_expectancy": str(mean),
        "average_win": str(average_win),
        "average_loss": str(average_loss),
        "average_r": str(avg_net_r),
        "gross_average_r": str(avg_gross_r),
        "payoff_ratio": str(average_win / average_loss) if average_loss else ("Infinity" if average_win else "0"),
        "sharpe_ratio": str(mean / standard_deviation * root_count) if standard_deviation else "0",
        "sortino_ratio": str(mean / downside_deviation * root_count) if downside_deviation else "0",
        "recovery_factor": str(recovery_factor),
        "average_holding_hours": str(sum(holding_hours, Decimal("0")) / count),
        "median_holding_hours": str(median_holding),
        "max_drawdown": str(max_dd),
        "net_return": str(net_total_ret),
        "gross_return": str(gross_total_ret),
        "total_transaction_costs": str(total_costs),
        "cost_to_gross_profit_ratio": str(cost_to_gross_profit),
        "consecutive_losses": worst_streak,
        "average_reward_risk": str(average_reward_risk),
        "gross_win": str(gross_win),
        "gross_loss": str(gross_loss),
        "stop_trades": sum(1 for trade in trades if trade.exit_reason == "stop"),
        "target_trades": sum(1 for trade in trades if trade.exit_reason == "target"),
        "expired_trades": sum(1 for trade in trades if trade.exit_reason == "expired"),
        "ambiguous_bars": sum(1 for trade in trades if trade.ambiguous_bar),
        "gap_stop_trades": sum(1 for trade in trades if trade.gap_sl_slippage),
    }


def breakdowns(trades: list[Trade]) -> dict[str, dict[str, dict[str, Any]]]:
    groups: dict[str, dict[str, list[Trade]]] = {
        "byInstrument": {},
        "byTimeframe": {},
        "byTradingStyle": {},
        "byRegime": {},
        "byDirection": {},
    }
    for trade in trades:
        for name, key in (
            ("byInstrument", trade.symbol or "unknown"),
            ("byTimeframe", trade.timeframe or "unknown"),
            ("byTradingStyle", trade.trading_style or "unknown"),
            ("byRegime", trade.regime or "unknown"),
            ("byDirection", trade.direction),
        ):
            groups[name].setdefault(key, []).append(trade)
    return {
        name: {key: summarize(items) for key, items in sorted(buckets.items())}
        for name, buckets in groups.items()
    }


def chronological_split(
    bars: list[Bar],
    train: Decimal = Decimal("0.6"),
    validation: Decimal = Decimal("0.2"),
) -> tuple[list[Bar], list[Bar], list[Bar]]:
    if train <= 0 or validation <= 0 or train + validation >= 1:
        raise ValueError("split fractions must be positive and leave an out-of-sample segment")
    ordered = sorted(bars, key=lambda b: b.timestamp)
    a = int(len(ordered) * train)
    b = a + int(len(ordered) * validation)
    return ordered[:a], ordered[a:b], ordered[b:]


def walk_forward(
    bars: list[Bar],
    setups: list[Setup],
    costs: CostModel,
    folds: int = 4,
) -> list[dict[str, object]]:
    if folds < 2:
        raise ValueError("walk-forward requires at least two folds")
    ordered = sorted(bars, key=lambda bar: bar.timestamp)
    if len(ordered) < folds * 10:
        raise ValueError("insufficient bars for walk-forward folds")
    size = len(ordered) // folds
    results: list[dict[str, object]] = []
    for fold in range(folds):
        start = fold * size
        end = len(ordered) if fold == folds - 1 else (fold + 1) * size
        segment = ordered[start:end]
        timestamps = {bar.timestamp for bar in segment}
        selected = [setup for setup in setups if setup.signal_time in timestamps]
        results.append(
            {
                "fold": fold + 1,
                "start": segment[0].timestamp,
                "end": segment[-1].timestamp,
                "bars": len(segment),
                **summarize(simulate(segment, selected, costs)),
            }
        )
    return results


def purged_walk_forward(
    bars: list[Bar],
    setups: list[Setup],
    costs: CostModel,
    folds: int = 4,
    purge_bars: int = 5,
    embargo_bars: int = 5,
) -> list[dict[str, Any]]:
    """Anchored expanding walk-forward with explicit purge and embargo gaps to prevent leakage."""
    if folds < 2:
        raise ValueError("purged walk-forward requires at least two folds")
    ordered = sorted(bars, key=lambda bar: bar.timestamp)
    min_required = (folds + 1) * 15 + purge_bars + embargo_bars
    if len(ordered) < min_required:
        return []

    block_size = len(ordered) // (folds + 1)
    results: list[dict[str, Any]] = []
    for fold in range(folds):
        raw_train_end = (fold + 1) * block_size
        purged_train_end = max(10, raw_train_end - purge_bars)
        test_start = min(len(ordered) - 10, raw_train_end + embargo_bars)
        test_end = len(ordered) if fold == folds - 1 else min(len(ordered), (fold + 2) * block_size)
        if test_end - test_start < 10:
            continue

        train_seg = ordered[:purged_train_end]
        test_seg = ordered[test_start:test_end]
        train_ts = {b.timestamp for b in train_seg}
        test_ts = {b.timestamp for b in test_seg}
        train_setups = [s for s in setups if s.signal_time in train_ts]
        test_setups = [s for s in setups if s.signal_time in test_ts]

        results.append(
            {
                "fold": fold + 1,
                "trainStart": train_seg[0].timestamp,
                "trainEnd": train_seg[-1].timestamp,
                "trainBars": len(train_seg),
                "purgeBars": purge_bars,
                "embargoBars": embargo_bars,
                "testStart": test_seg[0].timestamp,
                "testEnd": test_seg[-1].timestamp,
                "testBars": len(test_seg),
                "train": summarize(simulate(train_seg, train_setups, costs)),
                "test": summarize(simulate(test_seg, test_setups, costs)),
            }
        )
    return results
