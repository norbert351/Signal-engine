"""Tests for detached, resource-monitored, and resumable research job execution."""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

import pytest

from signal_engine_research.job_runner import (
    ConfigMismatchError,
    DuplicateExperimentError,
    OutputValidationError,
    ResourceLimits,
    ResourcePressureError,
    ResumableExperiment,
    check_preflight_resources,
    compute_experiment_id,
    collect_resource_snapshot,
    get_job_status,
    launch_detached_job,
    list_jobs,
    publish_json_result,
    read_job_logs,
)


def _healthy_snapshot() -> dict:
    return {
        "mem_available_mb": 4096.0,
        "swap_total_mb": 4096.0,
        "swap_free_mb": 1024.0,
        "disk_free_gb": 50.0,
        "load_per_cpu": 0.25,
        "active_jobs": 0,
    }


def _wait_for_terminal_status(exp_id: str, jobs_dir: Path, timeout: float = 10.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        st = get_job_status(exp_id, jobs_dir=jobs_dir)
        if st.get("status") in {"completed", "failed", "paused_resource_pressure"}:
            return st
        time.sleep(0.1)
    raise TimeoutError(f"Timed out waiting for {exp_id}")


def test_deterministic_experiment_id_and_config_mismatch(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "signal_engine_research.job_runner.collect_resource_snapshot",
        lambda *args, **kwargs: _healthy_snapshot(),
    )
    ds = tmp_path / "candles.json"
    ds.write_text("[]", encoding="utf-8")
    id1 = compute_experiment_id("wade-sweep", {"a": 1, "b": 2}, dataset_path=ds)
    id2 = compute_experiment_id("wade-sweep", {"b": 2, "a": 1}, dataset_path=ds)
    id3 = compute_experiment_id("wade-sweep", {"a": 1, "b": 3}, dataset_path=ds)
    assert id1 == id2
    assert id1 != id3

    jobs_dir = tmp_path / "jobs"
    st = launch_detached_job(
        name="cfg-test",
        command=[sys.executable, "-c", "print('ok')"],
        config={"x": 1},
        jobs_dir=jobs_dir,
        experiment_id="fixed-id",
        limits=ResourceLimits(min_available_mem_mb=1.0, min_free_disk_gb=0.01, max_load_per_cpu=100.0),
    )
    _wait_for_terminal_status(st["experiment_id"], jobs_dir)

    with pytest.raises(ConfigMismatchError):
        launch_detached_job(
            name="cfg-test",
            command=[sys.executable, "-c", "print('ok')"],
            config={"x": 2},
            jobs_dir=jobs_dir,
            experiment_id="fixed-id",
            limits=ResourceLimits(min_available_mem_mb=1.0, min_free_disk_gb=0.01, max_load_per_cpu=100.0),
        )


def test_preflight_resource_pressure_blocks_launch(tmp_path: Path) -> None:
    snapshot = {
        "mem_available_mb": 200.0,
        "disk_free_gb": 0.5,
        "load_per_cpu": 4.0,
        "dataset": {"estimated_memory_mb": 300.0},
    }
    limits = ResourceLimits(
        min_available_mem_mb=768.0,
        min_free_disk_gb=2.0,
        max_load_per_cpu=2.0,
        max_concurrent_heavy_jobs=1,
    )
    ok, reasons = check_preflight_resources(
        snapshot,
        limits,
        active_jobs=[{"experiment_id": "other-job", "status": "running", "live_process_active": True}],
    )
    assert not ok
    assert len(reasons) == 4

    jobs_dir = tmp_path / "jobs"
    with pytest.raises(ResourcePressureError):
        launch_detached_job(
            name="blocked",
            command=[sys.executable, "-c", "print('never')"],
            config={"k": 1},
            jobs_dir=jobs_dir,
            limits=ResourceLimits(min_available_mem_mb=999_999_999.0),
        )
    jobs = list_jobs(jobs_dir)
    assert len(jobs) == 1
    assert jobs[0]["status"] == "paused_resource_pressure"


def test_detached_execution_logs_validation_and_duplicate_prevention(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "signal_engine_research.job_runner.collect_resource_snapshot",
        lambda *args, **kwargs: _healthy_snapshot(),
    )
    jobs_dir = tmp_path / "jobs"
    script = tmp_path / "worker.py"
    final_out = tmp_path / "final_result.json"
    script.write_text(
        "\n".join(
            [
                "import json, os, sys, time",
                "from pathlib import Path",
                "print('stdout hello', flush=True)",
                "print('stderr hello', file=sys.stderr, flush=True)",
                "time.sleep(0.4)",
                "tmp = Path(os.environ['SIGNAL_ENGINE_OUTPUT_TMP'])",
                "tmp.write_text(json.dumps({'ok': True, 'sid': os.getsid(0)}), encoding='utf-8')",
            ]
        ),
        encoding="utf-8",
    )

    limits = ResourceLimits(min_available_mem_mb=1.0, min_free_disk_gb=0.01, max_load_per_cpu=100.0)
    st = launch_detached_job(
        name="detached-ok",
        command=[sys.executable, str(script)],
        config={"mode": "verify"},
        jobs_dir=jobs_dir,
        output_path=final_out,
        limits=limits,
        monitor_interval_sec=0.1,
    )
    exp_id = st["experiment_id"]
    assert st["status"] == "running"
    assert st["pid"] != os.getpid()

    # Duplicate launch while running must be refused.
    with pytest.raises(DuplicateExperimentError):
        launch_detached_job(
            name="detached-ok",
            command=[sys.executable, str(script)],
            config={"mode": "verify"},
            jobs_dir=jobs_dir,
            output_path=final_out,
            limits=limits,
        )

    done = _wait_for_terminal_status(exp_id, jobs_dir)
    assert done["status"] == "completed"
    assert done["exit_code"] == 0
    assert done["started_at"] is not None
    assert done["completed_at"] is not None
    assert final_out.exists()

    published = json.loads(final_out.read_text(encoding="utf-8"))
    assert published["ok"] is True
    assert published["sid"] != os.getsid(os.getpid())

    logs = read_job_logs(exp_id, jobs_dir=jobs_dir)
    assert "stdout hello" in logs
    assert "stderr hello" in logs
    assert (jobs_dir / exp_id / "resources.jsonl").exists()

    # Re-calling launch after completion returns existing completed status without rerunning.
    cached = launch_detached_job(
        name="detached-ok",
        command=[sys.executable, str(script)],
        config={"mode": "verify"},
        jobs_dir=jobs_dir,
        output_path=final_out,
        limits=limits,
    )
    assert cached["completed_at"] == done["completed_at"]


def test_resumable_stage_checkpoints_across_failure(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "signal_engine_research.job_runner.collect_resource_snapshot",
        lambda *args, **kwargs: _healthy_snapshot(),
    )
    jobs_dir = tmp_path / "jobs"
    marker_file = tmp_path / "stage1_runs.txt"
    fail_flag = tmp_path / "fail_stage2"
    fail_flag.write_text("1", encoding="utf-8")

    script = tmp_path / "resumable_worker.py"
    script.write_text(
        "\n".join(
            [
                "import os, sys",
                "from pathlib import Path",
                "from signal_engine_research.job_runner import ResumableExperiment",
                f"marker = Path({str(marker_file)!r})",
                f"fail_flag = Path({str(fail_flag)!r})",
                "exp = ResumableExperiment.from_env()",
                "assert exp is not None",
                "if not exp.is_stage_completed('stage_1'):",
                "    with open(marker, 'a', encoding='utf-8') as f: f.write('ran\\n')",
                "    exp.save_stage('stage_1', {'value': 42})",
                "s1 = exp.load_stage('stage_1')",
                "if fail_flag.exists():",
                "    sys.exit(3)",
                "if not exp.is_stage_completed('stage_2'):",
                "    exp.save_stage('stage_2', {'value': s1['value'] + 8})",
                "s2 = exp.load_stage('stage_2')",
                "exp.publish_final({'stage_1': s1, 'stage_2': s2})",
            ]
        ),
        encoding="utf-8",
    )

    limits = ResourceLimits(min_available_mem_mb=1.0, min_free_disk_gb=0.01, max_load_per_cpu=100.0)
    st1 = launch_detached_job(
        name="resumable",
        command=[sys.executable, str(script)],
        config={"step": "all"},
        jobs_dir=jobs_dir,
        limits=limits,
        monitor_interval_sec=0.1,
    )
    exp_id = st1["experiment_id"]
    failed = _wait_for_terminal_status(exp_id, jobs_dir)
    assert failed["status"] == "failed"
    assert failed["exit_code"] == 3
    assert failed["last_completed_stage"] == "stage_1"
    assert marker_file.read_text(encoding="utf-8").splitlines() == ["ran"]

    # Remove failure trigger and resume same experiment.
    fail_flag.unlink()
    launch_detached_job(
        name="resumable",
        command=[sys.executable, str(script)],
        config={"step": "all"},
        jobs_dir=jobs_dir,
        limits=limits,
        monitor_interval_sec=0.1,
    )
    completed = _wait_for_terminal_status(exp_id, jobs_dir)
    assert completed["status"] == "completed"
    assert completed["exit_code"] == 0
    assert completed["last_completed_stage"] == "stage_2"
    # Stage 1 was NOT re-executed.
    assert marker_file.read_text(encoding="utf-8").splitlines() == ["ran"]
    final_data = json.loads((jobs_dir / exp_id / "output.json").read_text(encoding="utf-8"))
    assert final_data == {"stage_1": {"value": 42}, "stage_2": {"value": 50}}


def test_publish_json_result_rejects_corrupt_or_empty(tmp_path: Path) -> None:
    bad = tmp_path / "bad.tmp.json"
    out = tmp_path / "out.json"
    bad.write_text("{not valid json", encoding="utf-8")
    with pytest.raises(OutputValidationError):
        publish_json_result(bad, out)
    assert not out.exists()

    bad.write_text("{}", encoding="utf-8")
    with pytest.raises(OutputValidationError):
        publish_json_result(bad, out)
    assert not out.exists()


def test_preflight_swap_pressure_blocks_launch() -> None:
    snapshot = {
        "mem_available_mb": 2000.0,
        "swap_total_mb": 4096.0,
        "swap_free_mb": 32.0,
        "disk_free_gb": 20.0,
        "load_per_cpu": 0.5,
        "dataset": {"estimated_memory_mb": 128.0},
    }
    limits = ResourceLimits(min_free_swap_mb=128.0)
    ok, reasons = check_preflight_resources(snapshot, limits, active_jobs=[])
    assert not ok
    assert len(reasons) == 1
    assert "free swap" in reasons[0]


def test_preflight_matrix_and_resource_recovery(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    limits = ResourceLimits(
        min_available_mem_mb=768.0,
        min_free_swap_mb=128.0,
        min_free_disk_gb=2.0,
        max_load_per_cpu=2.0,
    )

    # 1. Healthy state passes
    ok, reasons = check_preflight_resources(_healthy_snapshot(), limits, active_jobs=[])
    assert ok and reasons == []

    # 2. Low RAM, low swap, low disk, high CPU each fail with clear reason
    for field, bad_val in [
        ("mem_available_mb", 128.0),
        ("swap_free_mb", 64.0),
        ("disk_free_gb", 0.5),
        ("load_per_cpu", 4.5),
    ]:
        snap = dict(_healthy_snapshot())
        snap[field] = bad_val
        ok, reasons = check_preflight_resources(snap, limits, active_jobs=[])
        assert not ok
        assert len(reasons) >= 1

    # 3. Job refusal under unsafe swap -> recovery succeeds when swap recovers
    state = {"swap": 64.0}
    monkeypatch.setattr(
        "signal_engine_research.job_runner.collect_resource_snapshot",
        lambda *args, **kwargs: {**_healthy_snapshot(), "swap_free_mb": state["swap"]},
    )
    jobs_dir = tmp_path / "jobs"
    with pytest.raises(ResourcePressureError, match="free swap"):
        launch_detached_job(
            name="recovery-test",
            command=[sys.executable, "-c", "print('ok')"],
            config={"v": 1},
            jobs_dir=jobs_dir,
            limits=limits,
        )
    paused = list_jobs(jobs_dir)[0]
    assert paused["status"] == "paused_resource_pressure"

    state["swap"] = 512.0
    resumed = launch_detached_job(
        name="recovery-test",
        command=[sys.executable, "-c", "print('ok')"],
        config={"v": 1},
        jobs_dir=jobs_dir,
        limits=limits,
    )
    done = _wait_for_terminal_status(resumed["experiment_id"], jobs_dir)
    assert done["status"] == "completed"


def test_real_host_resource_snapshot_diagnostic(tmp_path: Path) -> None:
    """Operational diagnostic: verifies real host snapshot collection without assuming host swap headroom."""
    snap = collect_resource_snapshot(tmp_path, limits=ResourceLimits())
    assert "mem_available_mb" in snap
    assert "swap_free_mb" in snap
    assert "disk_free_gb" in snap
    assert "load_per_cpu" in snap
