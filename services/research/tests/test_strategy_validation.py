from decimal import Decimal

from signal_engine_research.backtest import Bar
from signal_engine_research.hypotheses import get_hypothesis, list_hypotheses
from signal_engine_research.strategies import RESEARCH_CANDIDATE_STRATEGIES, generate_setups
from signal_engine_research.validation import validate_hypothesis

STEP_1H = 3_600_000


def _synthetic_wave(count: int = 240, step: int = STEP_1H) -> list[Bar]:
    import math

    bars: list[Bar] = []
    for i in range(count):
        base = Decimal(str(round(100 + i * 0.15 + 4.0 * math.sin(i / 5.0), 4)))
        o = base - Decimal("0.2")
        c = base + Decimal("0.2")
        h = max(o, c) + Decimal("0.6")
        l = min(o, c) - Decimal("0.6")
        bars.append(Bar(i * step, o, h, l, c, close_timestamp=(i + 1) * step, volume=Decimal("100")))
    return bars


def test_hypothesis_registry_has_source_traceability():
    items = list_hypotheses()
    ids = {item["hypothesis_id"] for item in items}
    assert {"CTB-SR-PIN-ENGULF", "WADE-SWEEP-BMS", "EMP-DAY-1"}.issubset(ids)
    for hid in ("CTB-SR-PIN-ENGULF", "WADE-SWEEP-BMS", "EMP-DAY-1"):
        spec = get_hypothesis(hid)
        assert len(spec.source_references) >= 1
        assert len(spec.source_page_refs) >= 1
        assert len(spec.structured_rules) >= 1


def test_research_candidate_strategies_generate_without_lookahead():
    bars = _synthetic_wave(200)
    for key in RESEARCH_CANDIDATE_STRATEGIES:
        setups = generate_setups(key, bars, bars, {}, timeframe="1h")
        assert isinstance(setups, list)
        for s in setups:
            assert s.signal_time <= bars[-2].timestamp


def test_validate_hypothesis_produces_complete_evidence_and_failure_reasons():
    bars = _synthetic_wave(220)
    datasets = [{"symbol": "BTCUSDT", "timeframe": "1h", "bars": bars, "trend_bars": bars}]
    res = validate_hypothesis("CTB-SR-PIN-ENGULF", datasets)
    assert res["hypothesis"]["hypothesis_id"] == "CTB-SR-PIN-ENGULF"
    assert len(res["datasetReports"]) == 1
    assert "outOfSample" in res
    assert "costSensitivity" in res
    assert "parameterSensitivity" in res
    assert "baselineComparisons" in res
    assert "no-trade" in res["baselineComparisons"]
    assert isinstance(res["failureReasons"], list)
    assert len(res["failureReasons"]) >= 1
