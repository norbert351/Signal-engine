from __future__ import annotations

import json
from pathlib import Path

from signal_engine_research.validation import (
    compute_dependence_stats,
    run_rolling_walk_forward,
)


def test_python_ts_validation_parity():
    fixture_path = Path(__file__).resolve().parents[3] / "tests" / "parity" / "validation-fixtures.json"
    fixture = json.loads(fixture_path.read_text(encoding="utf-8"))

    wf = run_rolling_walk_forward(fixture["trades"], fixture["config"])
    expected_wf = fixture["expectedWalkForward"]

    assert wf["totalFolds"] == expected_wf["totalFolds"]
    assert wf["evaluatedFolds"] == expected_wf["evaluatedFolds"]
    assert wf["positiveFolds"] == expected_wf["positiveFolds"]
    assert wf["positiveFoldPct"] == expected_wf["positiveFoldPct"]
    assert abs(wf["medianTestPf"] - expected_wf["medianTestPf"]) < 1e-4
    assert abs(wf["worstTestPf"] - expected_wf["worstTestPf"]) < 1e-4
    assert abs(wf["meanTestAvgNetR"] - expected_wf["meanTestAvgNetR"]) < 1e-4
    assert abs(wf["testExpectancyDispersion"] - expected_wf["testExpectancyDispersion"]) < 1e-4
    assert abs(wf["oosDegradationFromTrain"] - expected_wf["oosDegradationFromTrain"]) < 1e-4
    assert wf["folds"] == expected_wf["folds"]

    trades = fixture["trades"]
    dep = compute_dependence_stats(
        net_rs=[t["netR"] for t in trades],
        entry_timestamps=[t["entryTimestamp"] for t in trades],
        event_keys=[t["eventKey"] for t in trades],
        experiments_tested=3,
    )
    expected_dep = fixture["expectedDependence"]
    assert dep["rawTradeCount"] == expected_dep["rawTradeCount"]
    assert dep["uniqueEventCount"] == expected_dep["uniqueEventCount"]
    assert dep["uniqueClusterCount"] == expected_dep["uniqueClusterCount"]
    assert dep["effectiveSampleSize"] == expected_dep["effectiveSampleSize"]
    assert abs(dep["clusterMeanNetR"] - expected_dep["clusterMeanNetR"]) < 1e-4
    assert dep["clusterCi95"] == expected_dep["clusterCi95"]
    assert dep["bonferroniAlpha"] == expected_dep["bonferroniAlpha"]
