from signal_engine_research.data_integrity import compute_dataset_version, validate_dataset
from signal_engine_research.backtest import Bar


def _bar(ts: int, price: float = 100.0) -> Bar:
    return Bar(timestamp=ts, open=price, high=price + 1, low=price - 1, close=price, volume=10.0)


def test_compute_dataset_version_detects_intermediate_change() -> None:
    b1 = [_bar(0, 100.0), _bar(3_600_000, 101.0), _bar(7_200_000, 102.0)]
    b2 = [_bar(0, 100.0), _bar(3_600_000, 105.0), _bar(7_200_000, 102.0)]
    assert compute_dataset_version("BTCUSDT", "1h", b1) != compute_dataset_version("BTCUSDT", "1h", b2)


def test_validate_dataset_detects_forex_intraday_gaps_but_skips_weekend() -> None:
    # 1h gap inside trading week
    bars = [_bar(0, 1.1), _bar(3_600_000, 1.11), _bar(10_800_000, 1.12)]
    res = validate_dataset(bars, "1h", symbol="EUR_USD", market="forex", provider="twelve_data").to_dict()
    assert res["missingCandleCount"] == 1

    # 48h weekend gap should not be counted as missing
    weekend_bars = [_bar(0, 1.1), _bar(48 * 3_600_000, 1.11)]
    weekend_res = validate_dataset(weekend_bars, "1h", symbol="EUR_USD", market="forex", provider="twelve_data").to_dict()
    assert weekend_res["missingCandleCount"] == 0
