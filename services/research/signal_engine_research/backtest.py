from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Callable, Literal
from .models import CostModel
from .engine import net_return as calculate_net_return

BACKTEST_ENGINE_VERSION = "2.0.0-portfolio-integrity"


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
    risk_fraction: Decimal = Decimal("0.01")
    stop_distance_pct: Decimal = Decimal("0")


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
                risk_fraction=setup.risk_fraction,
                stop_distance_pct=risk_pct,
            )
        )
    return trades


def _compute_return_stats(values: list[Decimal]) -> dict[str, Any]:
    """Compute distribution, profit-factor, and Sharpe/Sortino statistics for a return/PnL series."""
    if not values:
        return {
            "count": 0,
            "mean": Decimal("0"),
            "sum": Decimal("0"),
            "gross_win": Decimal("0"),
            "gross_loss": Decimal("0"),
            "average_win": Decimal("0"),
            "average_loss": Decimal("0"),
            "profit_factor": "0",
            "payoff_ratio": "0",
            "sharpe_ratio": Decimal("0"),
            "sortino_ratio": Decimal("0"),
        }
    count = Decimal(len(values))
    wins = [v for v in values if v > 0]
    losses = [v for v in values if v < 0]
    gross_win = sum(wins, Decimal("0"))
    gross_loss = abs(sum(losses, Decimal("0")))
    total = sum(values, Decimal("0"))
    mean = total / count
    variance = sum(((v - mean) ** 2 for v in values), Decimal("0")) / count
    std = variance.sqrt()
    downside_var = sum((min(v, Decimal("0")) ** 2 for v in values), Decimal("0")) / count
    downside_std = downside_var.sqrt()
    root_n = count.sqrt()
    avg_win = gross_win / Decimal(len(wins)) if wins else Decimal("0")
    avg_loss = gross_loss / Decimal(len(losses)) if losses else Decimal("0")
    pf = str(gross_win / gross_loss) if gross_loss else ("Infinity" if gross_win else "0")
    payoff = str(avg_win / avg_loss) if avg_loss else ("Infinity" if avg_win else "0")
    sharpe = (mean / std * root_n) if std > 0 else Decimal("0")
    sortino = (mean / downside_std * root_n) if downside_std > 0 else Decimal("0")
    return {
        "count": len(values),
        "mean": mean,
        "sum": total,
        "gross_win": gross_win,
        "gross_loss": gross_loss,
        "average_win": avg_win,
        "average_loss": avg_loss,
        "profit_factor": pf,
        "payoff_ratio": payoff,
        "sharpe_ratio": sharpe,
        "sortino_ratio": sortino,
    }


def _compute_chronological_portfolio_equity(trades: list[Trade]) -> dict[str, Any]:
    """Simulate a zero-lookahead chronological portfolio timeline across overlapping positions.

    Accounting assumptions:
    - Initial capital = 1.0.
    - At each trade's entry_time, the trade sizes off realized equity available at entry_time
      (concurrent open trades do not compound off each other's unrealized/future exits).
    - At exit_time, realized dollar PnL (= entry_equity * trade.net_pnl) is added to equity.
    - Exits at the exact same timestamp as an entry are processed before entries.
    """
    if not trades:
        return {
            "compounded_return": Decimal("0"),
            "gross_compounded_return": Decimal("0"),
            "peak_equity": Decimal("1"),
            "trough_equity": Decimal("1"),
            "max_drawdown": Decimal("0"),
            "drawdown_duration_hours": Decimal("0"),
            "recovery_duration_hours": Decimal("0"),
            "max_concurrent_positions": 0,
            "avg_concurrent_positions": Decimal("0"),
            "max_same_direction_exposure": 0,
            "max_aggregate_open_risk": Decimal("0"),
            "avg_aggregate_open_risk": Decimal("0"),
            "max_symbol_concurrent": 0,
            "symbol_concentration": {},
        }

    ordered = sorted(trades, key=lambda t: (t.entry_time, t.exit_time))
    # Event tuple: (timestamp, kind_order [-1=exit, 1=entry], trade_index)
    events: list[tuple[int, int, int]] = []
    for idx, t in enumerate(ordered):
        events.append((t.entry_time, 1, idx))
        events.append((t.exit_time, -1, idx))
    events.sort(key=lambda e: (e[0], e[1], e[2]))

    realized_eq = Decimal("1")
    gross_eq = Decimal("1")
    peak_eq = Decimal("1")
    trough_eq = Decimal("1")
    max_dd = Decimal("0")
    peak_time = ordered[0].entry_time
    max_dd_dur_ms = 0
    max_rec_dur_ms = 0
    in_drawdown = False

    entry_equities: dict[int, Decimal] = {}
    entry_gross_equities: dict[int, Decimal] = {}
    active: dict[int, Trade] = {}

    max_conc = 0
    max_same_dir = 0
    max_agg_risk = Decimal("0")
    max_sym_conc = 0
    weighted_conc_ms = Decimal("0")
    weighted_risk_ms = Decimal("0")
    prev_ts = events[0][0]
    first_ts = ordered[0].entry_time
    last_ts = max(t.exit_time for t in ordered)

    for ts, kind, idx in events:
        dt = ts - prev_ts
        if dt > 0 and active:
            dt_dec = Decimal(dt)
            weighted_conc_ms += Decimal(len(active)) * dt_dec
            weighted_risk_ms += sum((a.risk_fraction for a in active.values()), Decimal("0")) * dt_dec
        prev_ts = ts

        t = ordered[idx]
        if kind == -1:
            active.pop(idx, None)
            e_eq = entry_equities.get(idx, Decimal("1"))
            eg_eq = entry_gross_equities.get(idx, Decimal("1"))
            realized_eq = max(Decimal("0"), realized_eq + e_eq * t.net_pnl)
            gross_eq = max(Decimal("0"), gross_eq + eg_eq * t.gross_pnl)

            if realized_eq >= peak_eq:
                if in_drawdown:
                    max_rec_dur_ms = max(max_rec_dur_ms, ts - peak_time)
                    in_drawdown = False
                peak_eq = realized_eq
                peak_time = ts
            else:
                in_drawdown = True
                trough_eq = min(trough_eq, realized_eq)
                dd = (peak_eq - realized_eq) / peak_eq if peak_eq > 0 else Decimal("0")
                max_dd = max(max_dd, dd)
                max_dd_dur_ms = max(max_dd_dur_ms, ts - peak_time)
        else:
            entry_equities[idx] = realized_eq
            entry_gross_equities[idx] = gross_eq
            active[idx] = t

            max_conc = max(max_conc, len(active))
            dir_counts: dict[str, int] = defaultdict(int)
            sym_counts: dict[str, int] = defaultdict(int)
            agg_risk = Decimal("0")
            for a in active.values():
                dir_counts[a.direction] += 1
                sym_counts[a.symbol or "unknown"] += 1
                agg_risk += a.risk_fraction
            max_same_dir = max(max_same_dir, max(dir_counts.values(), default=0))
            max_sym_conc = max(max_sym_conc, max(sym_counts.values(), default=0))
            max_agg_risk = max(max_agg_risk, agg_risk)

    if in_drawdown and last_ts > peak_time:
        max_dd_dur_ms = max(max_dd_dur_ms, last_ts - peak_time)

    total_span_ms = Decimal(max(1, last_ts - first_ts))
    avg_conc = weighted_conc_ms / total_span_ms
    avg_agg_risk = weighted_risk_ms / total_span_ms

    sym_trades: dict[str, int] = defaultdict(int)
    sym_risk: dict[str, Decimal] = defaultdict(Decimal)
    total_risk = Decimal("0")
    for t in ordered:
        sym = t.symbol or "unknown"
        sym_trades[sym] += 1
        sym_risk[sym] += t.risk_fraction
        total_risk += t.risk_fraction
    n_trades = Decimal(len(ordered))
    sym_conc = {
        sym: {
            "trades": cnt,
            "trade_share": str(Decimal(cnt) / n_trades),
            "risk_share": str(sym_risk[sym] / total_risk) if total_risk > 0 else "0",
        }
        for sym, cnt in sorted(sym_trades.items())
    }

    ms_per_hour = Decimal("3600000")
    return {
        "compounded_return": realized_eq - Decimal("1"),
        "gross_compounded_return": gross_eq - Decimal("1"),
        "peak_equity": peak_eq,
        "trough_equity": trough_eq,
        "max_drawdown": max_dd,
        "drawdown_duration_hours": Decimal(max_dd_dur_ms) / ms_per_hour,
        "recovery_duration_hours": Decimal(max_rec_dur_ms) / ms_per_hour,
        "max_concurrent_positions": max_conc,
        "avg_concurrent_positions": avg_conc,
        "max_same_direction_exposure": max_same_dir,
        "max_aggregate_open_risk": max_agg_risk,
        "avg_aggregate_open_risk": avg_agg_risk,
        "max_symbol_concurrent": max_sym_conc,
        "symbol_concentration": sym_conc,
    }


def summarize(trades: list[Trade]) -> dict[str, Any]:
    if not trades:
        empty_unsized = {
            "profit_factor": "0",
            "expectancy": "0",
            "gross_expectancy": "0",
            "net_expectancy": "0",
            "net_return": "0",
            "gross_return": "0",
            "max_drawdown": "0",
            "sharpe_ratio": "0",
            "sortino_ratio": "0",
            "recovery_factor": "0",
        }
        empty_sized = {
            "profit_factor": "0",
            "net_expectancy": "0",
            "gross_expectancy": "0",
            "net_pnl_sum": "0",
            "gross_pnl_sum": "0",
            "compounded_return": "0",
            "gross_compounded_return": "0",
            "max_drawdown": "0",
            "peak_equity": "1",
            "trough_equity": "1",
            "drawdown_duration_hours": "0",
            "recovery_duration_hours": "0",
            "sharpe_ratio": "0",
            "sortino_ratio": "0",
            "recovery_factor": "0",
        }
        empty_r = {
            "average_r": "0",
            "gross_average_r": "0",
            "cumulative_r": "0",
            "gross_cumulative_r": "0",
            "r_profit_factor": "0",
            "r_sharpe_ratio": "0",
        }
        empty_diag = {
            "avg_risk_fraction": "0",
            "max_risk_fraction": "0",
            "mean_implied_leverage": "0",
            "max_implied_leverage": "0",
            "max_concurrent_positions": 0,
            "avg_concurrent_positions": "0",
            "max_same_direction_exposure": 0,
            "max_aggregate_open_risk": "0",
            "avg_aggregate_open_risk": "0",
            "max_symbol_concurrent": 0,
            "symbol_concentration": {},
        }
        return {
            "engine_version": BACKTEST_ENGINE_VERSION,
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
            "cumulative_r": "0",
            "gross_cumulative_r": "0",
            "payoff_ratio": "0",
            "sharpe_ratio": "0",
            "sortino_ratio": "0",
            "recovery_factor": "0",
            "average_holding_hours": "0",
            "median_holding_hours": "0",
            "max_drawdown": "0",
            "net_return": "0",
            "gross_return": "0",
            "pnl_net_expectancy": "0",
            "pnl_profit_factor": "0",
            "pnl_compounded_return": "0",
            "pnl_max_drawdown": "0",
            "pnl_sharpe_ratio": "0",
            "pnl_sortino_ratio": "0",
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
            "unsized": empty_unsized,
            "position_sized": empty_sized,
            "risk_units": empty_r,
            "portfolio_diagnostics": empty_diag,
        }

    # Always sort chronologically for order-invariant equity & drawdown calculation
    ordered = sorted(trades, key=lambda t: (t.entry_time, t.exit_time))
    count = Decimal(len(ordered))
    returns = [t.net_return for t in ordered]
    gross_returns = [t.gross_return for t in ordered]
    wins = [r for r in returns if r > 0]
    losses = [r for r in returns if r < 0]
    break_even = [r for r in returns if r == 0]

    unsized_stats = _compute_return_stats(returns)
    gross_unsized_stats = _compute_return_stats(gross_returns)

    equity = peak = Decimal("1")
    gross_equity = Decimal("1")
    max_dd = Decimal("0")
    for trade in ordered:
        equity *= Decimal("1") + trade.net_return
        gross_equity *= Decimal("1") + trade.gross_return
        peak = max(peak, equity)
        if peak > 0:
            max_dd = max(max_dd, (peak - equity) / peak)

    net_total_ret = equity - Decimal("1")
    gross_total_ret = gross_equity - Decimal("1")
    recovery_factor = net_total_ret / max_dd if max_dd > 0 else Decimal("0")

    # Position-sized PnL metrics
    net_pnls = [t.net_pnl for t in ordered]
    gross_pnls = [t.gross_pnl for t in ordered]
    pnl_stats = _compute_return_stats(net_pnls)
    gross_pnl_stats = _compute_return_stats(gross_pnls)
    portfolio_tl = _compute_chronological_portfolio_equity(ordered)
    pnl_max_dd = portfolio_tl["max_drawdown"]
    pnl_comp_ret = portfolio_tl["compounded_return"]
    pnl_rec_factor = pnl_comp_ret / pnl_max_dd if pnl_max_dd > 0 else Decimal("0")

    # Risk-unit (R) metrics
    net_rs = [t.net_r for t in ordered]
    gross_rs = [t.gross_r for t in ordered]
    r_stats = _compute_return_stats(net_rs)
    gross_r_stats = _compute_return_stats(gross_rs)

    # Holding hours & streaks
    holding_hours = sorted(Decimal(t.exit_time - t.entry_time) / Decimal("3600000") for t in ordered)
    mid = len(holding_hours) // 2
    median_holding = (
        holding_hours[mid]
        if len(holding_hours) % 2 == 1
        else (holding_hours[mid - 1] + holding_hours[mid]) / Decimal("2")
    )
    streak = 0
    worst_streak = 0
    for trade in sorted(ordered, key=lambda item: item.exit_time):
        if trade.net_return < 0:
            streak += 1
            worst_streak = max(worst_streak, streak)
        else:
            streak = 0

    reward_risks = [t.reward_risk for t in ordered if t.reward_risk > 0]
    average_reward_risk = (
        sum(reward_risks, Decimal("0")) / Decimal(len(reward_risks)) if reward_risks else Decimal("0")
    )
    total_costs = sum((t.total_cost for t in ordered), Decimal("0"))
    gross_profit_sum = sum((r for r in gross_returns if r > 0), Decimal("0"))
    cost_to_gross_profit = total_costs / gross_profit_sum if gross_profit_sum > 0 else Decimal("0")

    # Risk & leverage diagnostics
    risk_fracs = [t.risk_fraction for t in ordered]
    avg_rf = sum(risk_fracs, Decimal("0")) / count
    max_rf = max(risk_fracs)
    leverages = [
        t.risk_fraction / t.stop_distance_pct
        for t in ordered
        if t.stop_distance_pct > 0
    ]
    mean_lev = sum(leverages, Decimal("0")) / Decimal(len(leverages)) if leverages else Decimal("0")
    max_lev = max(leverages) if leverages else Decimal("0")

    unsized_block = {
        "profit_factor": unsized_stats["profit_factor"],
        "expectancy": str(unsized_stats["mean"]),
        "gross_expectancy": str(gross_unsized_stats["mean"]),
        "net_expectancy": str(unsized_stats["mean"]),
        "net_return": str(net_total_ret),
        "gross_return": str(gross_total_ret),
        "max_drawdown": str(max_dd),
        "sharpe_ratio": str(unsized_stats["sharpe_ratio"]),
        "sortino_ratio": str(unsized_stats["sortino_ratio"]),
        "recovery_factor": str(recovery_factor),
    }
    sized_block = {
        "profit_factor": pnl_stats["profit_factor"],
        "net_expectancy": str(pnl_stats["mean"]),
        "gross_expectancy": str(gross_pnl_stats["mean"]),
        "net_pnl_sum": str(pnl_stats["sum"]),
        "gross_pnl_sum": str(gross_pnl_stats["sum"]),
        "compounded_return": str(pnl_comp_ret),
        "gross_compounded_return": str(portfolio_tl["gross_compounded_return"]),
        "max_drawdown": str(pnl_max_dd),
        "peak_equity": str(portfolio_tl["peak_equity"]),
        "trough_equity": str(portfolio_tl["trough_equity"]),
        "drawdown_duration_hours": str(portfolio_tl["drawdown_duration_hours"]),
        "recovery_duration_hours": str(portfolio_tl["recovery_duration_hours"]),
        "sharpe_ratio": str(pnl_stats["sharpe_ratio"]),
        "sortino_ratio": str(pnl_stats["sortino_ratio"]),
        "recovery_factor": str(pnl_rec_factor),
    }
    r_block = {
        "average_r": str(r_stats["mean"]),
        "gross_average_r": str(gross_r_stats["mean"]),
        "cumulative_r": str(r_stats["sum"]),
        "gross_cumulative_r": str(gross_r_stats["sum"]),
        "r_profit_factor": r_stats["profit_factor"],
        "r_sharpe_ratio": str(r_stats["sharpe_ratio"]),
    }
    diag_block = {
        "avg_risk_fraction": str(avg_rf),
        "max_risk_fraction": str(max_rf),
        "mean_implied_leverage": str(mean_lev),
        "max_implied_leverage": str(max_lev),
        "max_concurrent_positions": portfolio_tl["max_concurrent_positions"],
        "avg_concurrent_positions": str(portfolio_tl["avg_concurrent_positions"]),
        "max_same_direction_exposure": portfolio_tl["max_same_direction_exposure"],
        "max_aggregate_open_risk": str(portfolio_tl["max_aggregate_open_risk"]),
        "avg_aggregate_open_risk": str(portfolio_tl["avg_aggregate_open_risk"]),
        "max_symbol_concurrent": portfolio_tl["max_symbol_concurrent"],
        "symbol_concentration": portfolio_tl["symbol_concentration"],
    }

    return {
        "engine_version": BACKTEST_ENGINE_VERSION,
        "trades": len(ordered),
        "winning_trades": len(wins),
        "losing_trades": len(losses),
        "break_even_trades": len(break_even),
        "win_rate": str(Decimal(len(wins)) / count),
        "profit_factor": unsized_stats["profit_factor"],
        "expectancy": str(unsized_stats["mean"]),
        "gross_expectancy": str(gross_unsized_stats["mean"]),
        "net_expectancy": str(unsized_stats["mean"]),
        "average_win": str(unsized_stats["average_win"]),
        "average_loss": str(unsized_stats["average_loss"]),
        "average_r": str(r_stats["mean"]),
        "gross_average_r": str(gross_r_stats["mean"]),
        "cumulative_r": str(r_stats["sum"]),
        "gross_cumulative_r": str(gross_r_stats["sum"]),
        "payoff_ratio": unsized_stats["payoff_ratio"],
        "sharpe_ratio": str(unsized_stats["sharpe_ratio"]),
        "sortino_ratio": str(unsized_stats["sortino_ratio"]),
        "recovery_factor": str(recovery_factor),
        "average_holding_hours": str(sum(holding_hours, Decimal("0")) / count),
        "median_holding_hours": str(median_holding),
        "max_drawdown": str(max_dd),
        "net_return": str(net_total_ret),
        "gross_return": str(gross_total_ret),
        "pnl_net_expectancy": str(pnl_stats["mean"]),
        "pnl_profit_factor": pnl_stats["profit_factor"],
        "pnl_compounded_return": str(pnl_comp_ret),
        "pnl_max_drawdown": str(pnl_max_dd),
        "pnl_sharpe_ratio": str(pnl_stats["sharpe_ratio"]),
        "pnl_sortino_ratio": str(pnl_stats["sortino_ratio"]),
        "total_transaction_costs": str(total_costs),
        "cost_to_gross_profit_ratio": str(cost_to_gross_profit),
        "consecutive_losses": worst_streak,
        "average_reward_risk": str(average_reward_risk),
        "gross_win": str(unsized_stats["gross_win"]),
        "gross_loss": str(unsized_stats["gross_loss"]),
        "stop_trades": sum(1 for trade in ordered if trade.exit_reason == "stop"),
        "target_trades": sum(1 for trade in ordered if trade.exit_reason == "target"),
        "expired_trades": sum(1 for trade in ordered if trade.exit_reason == "expired"),
        "ambiguous_bars": sum(1 for trade in ordered if trade.ambiguous_bar),
        "gap_stop_trades": sum(1 for trade in ordered if trade.gap_sl_slippage),
        "unsized": unsized_block,
        "position_sized": sized_block,
        "risk_units": r_block,
        "portfolio_diagnostics": diag_block,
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
    trade_post_fn: Callable[[list[Trade]], list[Trade]] | None = None,
) -> list[dict[str, Any]]:
    """Anchored expanding walk-forward with explicit purge, embargo, and optional fold-isolated post-processing."""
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

        train_trades = simulate(train_seg, train_setups, costs)
        test_trades = simulate(test_seg, test_setups, costs)
        if trade_post_fn is not None:
            train_trades = trade_post_fn(train_trades)
            test_trades = trade_post_fn(test_trades)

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
                "train": summarize(train_trades),
                "test": summarize(test_trades),
            }
        )
    return results


def purged_walk_forward_portfolio(
    dataset_streams: list[tuple[list[Bar], list[Setup]]],
    costs: CostModel,
    folds: int = 4,
    purge_bars: int = 5,
    embargo_bars: int = 5,
    trade_post_fn: Callable[[list[Trade]], list[Trade]] | None = None,
) -> list[dict[str, Any]]:
    """Run purged walk-forward across multiple (bars, setups) streams with fold-isolated portfolio post-processing."""
    if folds < 2:
        raise ValueError("purged walk-forward requires at least two folds")

    fold_train_trades: dict[int, list[Trade]] = defaultdict(list)
    fold_test_trades: dict[int, list[Trade]] = defaultdict(list)

    for bars, setups in dataset_streams:
        ordered = sorted(bars, key=lambda bar: bar.timestamp)
        min_required = (folds + 1) * 15 + purge_bars + embargo_bars
        if len(ordered) < min_required:
            continue
        block_size = len(ordered) // (folds + 1)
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
            fold_train_trades[fold + 1].extend(simulate(train_seg, train_setups, costs))
            fold_test_trades[fold + 1].extend(simulate(test_seg, test_setups, costs))

    results: list[dict[str, Any]] = []
    for fold_num in sorted(fold_test_trades.keys()):
        tr_trades = fold_train_trades[fold_num]
        te_trades = fold_test_trades[fold_num]
        if trade_post_fn is not None:
            tr_trades = trade_post_fn(tr_trades)
            te_trades = trade_post_fn(te_trades)
        results.append(
            {
                "fold": fold_num,
                "purgeBars": purge_bars,
                "embargoBars": embargo_bars,
                "train": summarize(tr_trades),
                "test": summarize(te_trades),
            }
        )
    return results
