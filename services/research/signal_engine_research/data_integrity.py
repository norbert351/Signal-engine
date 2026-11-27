from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from .backtest import Bar

TIMEFRAME_MS: dict[str, int] = {
    "1m": 60_000,
    "5m": 300_000,
    "15m": 900_000,
    "1h": 3_600_000,
    "4h": 14_400_000,
    "1d": 86_400_000,
}


@dataclass(frozen=True)
class DatasetIntegrityReport:
    dataset_version: str
    symbol: str
    timeframe: str
    provider: str
    market: str
    start_time: int | None
    end_time: int | None
    candle_count: int
    completed_count: int
    incomplete_count: int
    duplicate_count: int
    missing_candle_count: int
    invalid_ohlc_count: int
    invalid_timestamp_count: int
    non_monotonic_count: int
    outlier_count: int
    data_quality_status: str
    gap_windows: list[dict[str, int]]
    excluded_observations: list[dict[str, Any]]

    def to_dict(self) -> dict[str, Any]:
        return {
            "datasetVersion": self.dataset_version,
            "symbol": self.symbol,
            "timeframe": self.timeframe,
            "provider": self.provider,
            "market": self.market,
            "startTime": self.start_time,
            "endTime": self.end_time,
            "candleCount": self.candle_count,
            "completedCount": self.completed_count,
            "incompleteCount": self.incomplete_count,
            "duplicateCount": self.duplicate_count,
            "missingCandleCount": self.missing_candle_count,
            "invalidOhlcCount": self.invalid_ohlc_count,
            "invalidTimestampCount": self.invalid_timestamp_count,
            "nonMonotonicCount": self.non_monotonic_count,
            "outlierCount": self.outlier_count,
            "dataQualityStatus": self.data_quality_status,
            "gapWindows": self.gap_windows,
            "excludedObservations": self.excluded_observations,
        }


def compute_dataset_version(
    symbol: str,
    timeframe: str,
    bars: list[Bar],
) -> str:
    if not bars:
        raw = f"{symbol}|{timeframe}|empty"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]
    ordered = sorted(bars, key=lambda b: b.timestamp)
    h = hashlib.sha256()
    h.update(f"{symbol}|{timeframe}|{len(ordered)}|".encode("utf-8"))
    for bar in ordered:
        h.update(f"{bar.timestamp}:{bar.close};".encode("utf-8"))
    return h.hexdigest()[:16]


def validate_dataset(
    bars: list[Bar],
    timeframe: str,
    symbol: str = "unknown",
    market: str = "crypto_perpetual",
    provider: str = "binance_usdm",
    outlier_jump_pct: float = 0.25,
) -> DatasetIntegrityReport:
    if not bars:
        return DatasetIntegrityReport(
            dataset_version=compute_dataset_version(symbol, timeframe, []),
            symbol=symbol,
            timeframe=timeframe,
            provider=provider,
            market=market,
            start_time=None,
            end_time=None,
            candle_count=0,
            completed_count=0,
            incomplete_count=0,
            duplicate_count=0,
            missing_candle_count=0,
            invalid_ohlc_count=0,
            invalid_timestamp_count=0,
            non_monotonic_count=0,
            outlier_count=0,
            data_quality_status="INVALID",
            gap_windows=[],
            excluded_observations=[{"timestamp": None, "reason": "empty_dataset"}],
        )

    seen_ts: set[int] = set()
    duplicate_count = 0
    invalid_ohlc_count = 0
    invalid_ts_count = 0
    non_monotonic_count = 0
    incomplete_count = 0
    outlier_count = 0
    excluded: list[dict[str, Any]] = []
    valid_bars: list[Bar] = []

    prev_input_ts: int | None = None
    for bar in bars:
        if prev_input_ts is not None and bar.timestamp < prev_input_ts:
            non_monotonic_count += 1
        prev_input_ts = bar.timestamp

        if bar.timestamp <= 0 or (bar.close_timestamp is not None and bar.close_timestamp <= bar.timestamp):
            invalid_ts_count += 1
            excluded.append({"timestamp": bar.timestamp, "reason": "invalid_timestamp"})
            continue

        if bar.timestamp in seen_ts:
            duplicate_count += 1
            excluded.append({"timestamp": bar.timestamp, "reason": "duplicate_timestamp"})
            continue
        seen_ts.add(bar.timestamp)

        if (
            min(bar.open, bar.high, bar.low, bar.close) <= Decimal("0")
            or bar.high < max(bar.open, bar.close, bar.low)
            or bar.low > min(bar.open, bar.close, bar.high)
        ):
            invalid_ohlc_count += 1
            excluded.append({"timestamp": bar.timestamp, "reason": "invalid_ohlc"})
            continue

        if not bar.complete:
            incomplete_count += 1
            excluded.append({"timestamp": bar.timestamp, "reason": "incomplete_candle"})
            continue

        valid_bars.append(bar)

    ordered = sorted(valid_bars, key=lambda b: b.timestamp)
    step = TIMEFRAME_MS.get(timeframe)
    missing_count = 0
    gap_windows: list[dict[str, int]] = []

    for idx in range(1, len(ordered)):
        prev_bar = ordered[idx - 1]
        cur_bar = ordered[idx]
        if step and cur_bar.timestamp - prev_bar.timestamp > step:
            delta = cur_bar.timestamp - prev_bar.timestamp
            # Skip forex weekend closures (~48h)
            is_forex_weekend = market == "forex" and delta >= 36 * 3_600_000 and delta <= 60 * 3_600_000
            if not is_forex_weekend and (market == "crypto_perpetual" or market == "forex"):
                gap_bars = int(delta // step) - 1
                if gap_bars > 0:
                    missing_count += gap_bars
                    if len(gap_windows) < 50:
                        gap_windows.append(
                            {
                                "from": prev_bar.timestamp + step,
                                "to": cur_bar.timestamp - step,
                                "missing": gap_bars,
                            }
                        )
        prev_close = float(prev_bar.close)
        cur_close = float(cur_bar.close)
        if prev_close > 0 and abs(cur_close - prev_close) / prev_close > outlier_jump_pct:
            outlier_count += 1

    total = len(bars)
    missing_ratio = missing_count / max(1, total + missing_count)
    if (
        len(ordered) < 40
        or invalid_ohlc_count > 0
        or invalid_ts_count > 0
        or duplicate_count > 0
        or missing_ratio > 0.05
    ):
        status = "INVALID"
    elif missing_count > 0 or incomplete_count > 0 or non_monotonic_count > 0 or outlier_count > 0:
        status = "DEGRADED"
    else:
        status = "VALID"

    return DatasetIntegrityReport(
        dataset_version=compute_dataset_version(symbol, timeframe, ordered),
        symbol=symbol,
        timeframe=timeframe,
        provider=provider,
        market=market,
        start_time=ordered[0].timestamp if ordered else None,
        end_time=ordered[-1].timestamp if ordered else None,
        candle_count=len(bars),
        completed_count=len(ordered),
        incomplete_count=incomplete_count,
        duplicate_count=duplicate_count,
        missing_candle_count=missing_count,
        invalid_ohlc_count=invalid_ohlc_count,
        invalid_timestamp_count=invalid_ts_count,
        non_monotonic_count=non_monotonic_count,
        outlier_count=outlier_count,
        data_quality_status=status,
        gap_windows=gap_windows,
        excluded_observations=excluded[:100],
    )


def classify_bar_regimes(bars: list[Bar], ema_period: int = 20, atr_period: int = 14) -> dict[int, str]:
    """Classify each bar timestamp into a deterministic market regime without lookahead."""
    ordered = sorted(bars, key=lambda b: b.timestamp)
    if len(ordered) < max(ema_period, atr_period) + 2:
        return {b.timestamp: "unknown" for b in ordered}

    closes = [float(b.close) for b in ordered]
    highs = [float(b.high) for b in ordered]
    lows = [float(b.low) for b in ordered]

    alpha = 2.0 / (ema_period + 1.0)
    emas: list[float] = [closes[0]]
    for c in closes[1:]:
        emas.append(alpha * c + (1.0 - alpha) * emas[-1])

    trs: list[float] = [highs[0] - lows[0]]
    for i in range(1, len(ordered)):
        tr = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        trs.append(tr)

    atrs: list[float] = []
    atr_sum = sum(trs[:atr_period])
    for i in range(len(ordered)):
        if i < atr_period - 1:
            atrs.append(sum(trs[: i + 1]) / (i + 1))
        elif i == atr_period - 1:
            atrs.append(atr_sum / atr_period)
        else:
            atrs.append((atrs[-1] * (atr_period - 1) + trs[i]) / atr_period)

    atr_pcts = [atrs[i] / closes[i] if closes[i] > 0 else 0.0 for i in range(len(ordered))]
    regimes: dict[int, str] = {}
    for i, bar in enumerate(ordered):
        if i < max(ema_period, atr_period):
            regimes[bar.timestamp] = "unknown"
            continue
        hist_window = atr_pcts[max(0, i - 50) : i + 1]
        med_vol = sorted(hist_window)[len(hist_window) // 2]
        cur_vol = atr_pcts[i]
        slope = (emas[i] - emas[i - 5]) / emas[i - 5] if emas[i - 5] > 0 else 0.0
        if not math.isfinite(slope):
            regimes[bar.timestamp] = "unknown"
            continue
        if cur_vol > med_vol * 1.45:
            regimes[bar.timestamp] = "high_volatility"
        elif slope > 0.008:
            regimes[bar.timestamp] = "trending_bull"
        elif slope < -0.008:
            regimes[bar.timestamp] = "trending_bear"
        elif cur_vol < med_vol * 0.75:
            regimes[bar.timestamp] = "low_volatility"
        else:
            regimes[bar.timestamp] = "ranging"
    return regimes
