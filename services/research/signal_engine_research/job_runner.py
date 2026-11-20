"""Detached, resource-monitored, and resumable research job execution."""

from __future__ import annotations

import argparse
import dataclasses
import fcntl
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

_FILE_PARENTS = Path(__file__).resolve().parents
DEFAULT_JOBS_DIR = Path(
    os.environ.get(
        "SIGNAL_ENGINE_JOBS_DIR",
        str((_FILE_PARENTS[3] / "research" / "jobs") if len(_FILE_PARENTS) > 3 else (Path.cwd() / ".research_jobs")),
    )
)


class JobRunnerError(RuntimeError):
    """Base error for research job runner operations."""


class DuplicateExperimentError(JobRunnerError):
    """Raised when an experiment with the same ID is already active."""


class ConfigMismatchError(JobRunnerError):
    """Raised when an existing experiment ID has a different configuration."""


class ResourcePressureError(JobRunnerError):
    """Raised when host resources are insufficient to safely start a job."""


class OutputValidationError(JobRunnerError):
    """Raised when a job's JSON output fails validation."""


@dataclass(frozen=True)
class ResourceLimits:
    """Preflight and runtime resource thresholds."""

    min_available_mem_mb: float = 768.0
    min_free_swap_mb: float = 128.0
    min_free_disk_gb: float = 2.0
    max_load_per_cpu: float = 2.0
    max_concurrent_heavy_jobs: int = 1
    mem_safety_multiplier: float = 1.5
    dataset_mem_multiplier: float = 12.0
    critical_available_mem_mb: float = 256.0
    critical_free_swap_mb: float = 64.0
    critical_free_disk_gb: float = 1.0


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:40] or "experiment"


def compute_config_hash(config: dict[str, Any]) -> str:
    """Compute a deterministic SHA-256 hash for an experiment configuration."""
    canonical = json.dumps(config, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def estimate_dataset_stats(dataset_path: Path | None, multiplier: float = 12.0) -> dict[str, Any]:
    """Estimate dataset size on disk and projected in-memory footprint."""
    if dataset_path is None:
        return {"dataset_path": None, "dataset_bytes": 0, "dataset_mb": 0.0, "estimated_memory_mb": 128.0}
    resolved = dataset_path.resolve()
    if not resolved.exists():
        return {
            "dataset_path": str(resolved),
            "dataset_exists": False,
            "dataset_bytes": 0,
            "dataset_mb": 0.0,
            "estimated_memory_mb": 128.0,
        }
    size_bytes = resolved.stat().st_size
    size_mb = size_bytes / (1024 * 1024)
    return {
        "dataset_path": str(resolved),
        "dataset_exists": True,
        "dataset_bytes": size_bytes,
        "dataset_mb": round(size_mb, 3),
        "estimated_memory_mb": round(max(128.0, size_mb * multiplier), 2),
    }


def compute_experiment_id(
    name: str,
    config: dict[str, Any],
    dataset_path: Path | None = None,
) -> str:
    """Compute a deterministic experiment identifier from name, config, and dataset."""
    payload = {
        "name": name,
        "config": config,
        "dataset_path": str(dataset_path.resolve()) if dataset_path else None,
    }
    digest = compute_config_hash(payload)[:12]
    return f"{_slugify(name)}-{digest}"


def atomic_write_text(path: Path, content: str) -> None:
    """Write text atomically using a temporary file, fsync, and os.replace."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_path, path)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def atomic_write_json(
    path: Path,
    data: Any,
    validator: Callable[[Any], None] | None = None,
) -> None:
    """Serialize, parse-verify, optionally validate, and atomically write JSON."""
    serialized = json.dumps(data, indent=2, sort_keys=True, default=str)
    parsed = json.loads(serialized)
    if validator is not None:
        validator(parsed)
    atomic_write_text(path, serialized + "\n")


def validate_json_output(data: Any) -> None:
    """Default validator ensuring completed JSON output is non-empty structured data."""
    if not isinstance(data, (dict, list)) or len(data) == 0:
        raise OutputValidationError("JSON output must be a non-empty object or array")


def publish_json_result(
    temp_path: Path,
    final_path: Path,
    validator: Callable[[Any], None] | None = None,
) -> Any:
    """Validate a temporary JSON output file and atomically publish it to final_path."""
    if not temp_path.exists():
        raise OutputValidationError(f"Temporary output file missing: {temp_path}")
    try:
        parsed = json.loads(temp_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise OutputValidationError(f"Invalid JSON in {temp_path}: {exc}") from exc
    (validator or validate_json_output)(parsed)
    atomic_write_json(final_path, parsed, validator=validator or validate_json_output)
    return parsed


def _read_proc_meminfo() -> dict[str, float]:
    values_kb: dict[str, int] = {}
    meminfo = Path("/proc/meminfo")
    if meminfo.exists():
        for line in meminfo.read_text(encoding="utf-8").splitlines():
            parts = line.split(":")
            if len(parts) != 2:
                continue
            key = parts[0].strip()
            num_part = parts[1].strip().split()[0]
            try:
                values_kb[key] = int(num_part)
            except ValueError:
                continue
    return {
        "mem_total_mb": round(values_kb.get("MemTotal", 0) / 1024, 2),
        "mem_available_mb": round(values_kb.get("MemAvailable", 0) / 1024, 2),
        "swap_total_mb": round(values_kb.get("SwapTotal", 0) / 1024, 2),
        "swap_free_mb": round(values_kb.get("SwapFree", 0) / 1024, 2),
    }


def _read_proc_loadavg(cpu_count: int) -> dict[str, float]:
    load_1m = load_5m = load_15m = 0.0
    loadavg = Path("/proc/loadavg")
    if loadavg.exists():
        parts = loadavg.read_text(encoding="utf-8").split()
        if len(parts) >= 3:
            load_1m, load_5m, load_15m = float(parts[0]), float(parts[1]), float(parts[2])
    return {
        "cpu_count": cpu_count,
        "load_1m": round(load_1m, 3),
        "load_5m": round(load_5m, 3),
        "load_15m": round(load_15m, 3),
        "load_per_cpu": round(load_1m / max(1, cpu_count), 3),
    }


def _read_proc_rss_mb(pid: int | None) -> float | None:
    if pid is None or pid <= 0:
        return None
    status_path = Path(f"/proc/{pid}/status")
    if not status_path.exists():
        return None
    try:
        for line in status_path.read_text(encoding="utf-8").splitlines():
            if line.startswith("VmRSS:"):
                kb = int(line.split()[1])
                return round(kb / 1024, 2)
    except (OSError, ValueError, IndexError):
        return None
    return None


def collect_resource_snapshot(
    disk_path: Path,
    dataset_path: Path | None = None,
    monitored_pid: int | None = None,
    limits: ResourceLimits | None = None,
) -> dict[str, Any]:
    """Collect host memory, CPU, disk, dataset estimate, and optional process RSS."""
    cfg = limits or ResourceLimits()
    disk_target = disk_path if disk_path.exists() else disk_path.parent
    disk_target.mkdir(parents=True, exist_ok=True)
    usage = shutil.disk_usage(disk_target)
    cpu_count = os.cpu_count() or 1
    mem = _read_proc_meminfo()
    cpu = _read_proc_loadavg(cpu_count)
    dataset = estimate_dataset_stats(dataset_path, multiplier=cfg.dataset_mem_multiplier)
    return {
        "timestamp": utc_now_iso(),
        **mem,
        **cpu,
        "disk_total_gb": round(usage.total / (1024**3), 3),
        "disk_free_gb": round(usage.free / (1024**3), 3),
        "disk_used_pct": round((usage.used / usage.total) * 100, 2) if usage.total else 0.0,
        "process_rss_mb": _read_proc_rss_mb(monitored_pid),
        "dataset": dataset,
    }


def is_pid_alive(pid: int | None) -> bool:
    """Return True if a non-zombie process with the given PID exists."""
    if pid is None or pid <= 0:
        return False
    stat_path = Path(f"/proc/{pid}/stat")
    if stat_path.exists():
        try:
            content = stat_path.read_text(encoding="utf-8")
            rparen = content.rfind(")")
            if rparen != -1:
                state = content[rparen + 2 : rparen + 3]
                if state == "Z":
                    return False
        except OSError:
            pass
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def is_lock_held(lock_path: Path) -> bool:
    """Return True if an exclusive flock is currently held on lock_path."""
    if not lock_path.exists():
        return False
    with open(lock_path, "a+", encoding="utf-8") as handle:
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return True
        else:
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
            return False


def list_jobs(jobs_dir: Path = DEFAULT_JOBS_DIR) -> list[dict[str, Any]]:
    """Return status dictionaries for all recorded jobs without modifying or restarting them."""
    if not jobs_dir.exists():
        return []
    items: list[dict[str, Any]] = []
    for entry in sorted(jobs_dir.iterdir()):
        if not entry.is_dir():
            continue
        status_path = entry / "status.json"
        if not status_path.exists():
            continue
        try:
            data = json.loads(status_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if data.get("status") == "running":
            lock_active = is_lock_held(entry / "job.lock")
            pid_active = is_pid_alive(data.get("pid"))
            data["live_process_active"] = lock_active or pid_active
        items.append(data)
    return items


def check_preflight_resources(
    snapshot: dict[str, Any],
    limits: ResourceLimits,
    active_jobs: list[dict[str, Any]],
) -> tuple[bool, list[str]]:
    """Evaluate whether host resources and concurrency allow starting a new job."""
    reasons: list[str] = []
    est_mem = float(snapshot.get("dataset", {}).get("estimated_memory_mb", 128.0))
    required_mem = max(limits.min_available_mem_mb, est_mem * limits.mem_safety_multiplier)
    avail_mem = float(snapshot.get("mem_available_mb", 0.0))
    if avail_mem < required_mem:
        reasons.append(f"available memory {avail_mem:.1f} MB < required {required_mem:.1f} MB")

    swap_total = float(snapshot.get("swap_total_mb", 0.0))
    if swap_total > 0:
        swap_free = float(snapshot.get("swap_free_mb", 0.0))
        if swap_free < limits.min_free_swap_mb:
            reasons.append(f"free swap {swap_free:.1f} MB < required {limits.min_free_swap_mb:.1f} MB")

    disk_free = float(snapshot.get("disk_free_gb", 0.0))
    if disk_free < limits.min_free_disk_gb:
        reasons.append(f"free disk {disk_free:.2f} GB < required {limits.min_free_disk_gb:.2f} GB")

    load_per_cpu = float(snapshot.get("load_per_cpu", 0.0))
    if load_per_cpu > limits.max_load_per_cpu:
        reasons.append(f"CPU load/core {load_per_cpu:.2f} > limit {limits.max_load_per_cpu:.2f}")

    running = [j for j in active_jobs if j.get("status") == "running" and j.get("live_process_active", True)]
    if len(running) >= limits.max_concurrent_heavy_jobs:
        ids = ", ".join(str(j.get("experiment_id")) for j in running)
        reasons.append(
            f"active heavy job count {len(running)} >= limit {limits.max_concurrent_heavy_jobs} ({ids})"
        )

    return len(reasons) == 0, reasons


class ResumableExperiment:
    """Stage-level checkpointing and atomic output helper for research scripts."""

    def __init__(self, job_dir: Path, experiment_id: str | None = None) -> None:
        self.job_dir = job_dir
        self.experiment_id = experiment_id or job_dir.name
        self.checkpoints_dir = self.job_dir / "checkpoints"
        self.status_path = self.job_dir / "status.json"
        self.checkpoints_dir.mkdir(parents=True, exist_ok=True)

    @classmethod
    def from_env(cls) -> ResumableExperiment | None:
        """Create helper from SIGNAL_ENGINE_JOB_DIR if running under job_runner."""
        job_dir_env = os.environ.get("SIGNAL_ENGINE_JOB_DIR")
        if not job_dir_env:
            return None
        return cls(Path(job_dir_env), os.environ.get("SIGNAL_ENGINE_EXPERIMENT_ID"))

    def stage_path(self, stage: str) -> Path:
        safe = re.sub(r"[^a-zA-Z0-9_.-]+", "_", stage)
        return self.checkpoints_dir / f"{safe}.json"

    def is_stage_completed(self, stage: str) -> bool:
        path = self.stage_path(stage)
        if not path.exists():
            return False
        try:
            json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return False
        return True

    def load_stage(self, stage: str) -> Any:
        return json.loads(self.stage_path(stage).read_text(encoding="utf-8"))

    def save_stage(self, stage: str, data: Any) -> Path:
        path = self.stage_path(stage)
        atomic_write_json(path, data)
        self._record_stage_completion(stage)
        return path

    def _record_stage_completion(self, stage: str) -> None:
        if not self.status_path.exists():
            return
        try:
            status = json.loads(self.status_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return
        completed = list(status.get("completed_stages") or [])
        if stage not in completed:
            completed.append(stage)
        status["completed_stages"] = completed
        status["last_completed_stage"] = stage
        status["updated_at"] = utc_now_iso()
        atomic_write_json(self.status_path, status)

    def publish_final(
        self,
        data: Any,
        output_path: Path | None = None,
        validator: Callable[[Any], None] | None = None,
    ) -> Path:
        temp_path = self.job_dir / "output.tmp.json"
        final_path = output_path or (self.job_dir / "output.json")
        atomic_write_json(temp_path, data, validator=validator or validate_json_output)
        publish_json_result(temp_path, final_path, validator=validator or validate_json_output)
        if final_path != (self.job_dir / "output.json"):
            publish_json_result(temp_path, self.job_dir / "output.json", validator=validator or validate_json_output)
        return final_path


def get_job_status(experiment_id: str, jobs_dir: Path = DEFAULT_JOBS_DIR) -> dict[str, Any]:
    """Read current status of an experiment without starting or modifying it."""
    job_dir = jobs_dir / experiment_id
    status_path = job_dir / "status.json"
    if not status_path.exists():
        raise FileNotFoundError(f"No status found for experiment '{experiment_id}' in {jobs_dir}")
    data = json.loads(status_path.read_text(encoding="utf-8"))
    if data.get("status") == "running":
        lock_active = is_lock_held(job_dir / "job.lock")
        pid_active = is_pid_alive(data.get("pid"))
        data["live_process_active"] = lock_active or pid_active
    return data


def read_job_logs(experiment_id: str, jobs_dir: Path = DEFAULT_JOBS_DIR, tail_lines: int = 100) -> str:
    """Read the last N lines of an experiment's persistent log file."""
    log_path = jobs_dir / experiment_id / "job.log"
    if not log_path.exists():
        raise FileNotFoundError(f"No log file found for experiment '{experiment_id}'")
    lines = log_path.read_text(encoding="utf-8", errors="replace").splitlines()
    return "\n".join(lines[-tail_lines:])


def launch_detached_job(
    name: str,
    command: list[str],
    config: dict[str, Any],
    *,
    jobs_dir: Path = DEFAULT_JOBS_DIR,
    experiment_id: str | None = None,
    dataset_path: Path | None = None,
    output_path: Path | None = None,
    temp_output_path: Path | None = None,
    limits: ResourceLimits | None = None,
    monitor_interval_sec: float = 5.0,
    force_rerun: bool = False,
    wait_for_start_sec: float = 3.0,
) -> dict[str, Any]:
    """Validate preflight resources/locks and launch a detached research job."""
    if not command:
        raise ValueError("command must be non-empty")
    cfg_limits = limits or ResourceLimits()
    exp_id = experiment_id or compute_experiment_id(name, config, dataset_path)
    cfg_hash = compute_config_hash(config)

    job_dir = jobs_dir / exp_id
    job_dir.mkdir(parents=True, exist_ok=True)
    config_path = job_dir / "config.json"
    status_path = job_dir / "status.json"
    lock_path = job_dir / "job.lock"
    log_path = job_dir / "job.log"

    if config_path.exists():
        existing_cfg = json.loads(config_path.read_text(encoding="utf-8"))
        if existing_cfg.get("config_hash") != cfg_hash:
            raise ConfigMismatchError(
                f"Experiment '{exp_id}' already exists with config_hash={existing_cfg.get('config_hash')}, "
                f"refusing to restart with different parameters (new hash={cfg_hash})."
            )

    if is_lock_held(lock_path):
        raise DuplicateExperimentError(f"Experiment '{exp_id}' is already running (lock held).")

    if status_path.exists():
        prev = json.loads(status_path.read_text(encoding="utf-8"))
        if prev.get("status") == "running" and is_pid_alive(prev.get("pid")):
            raise DuplicateExperimentError(
                f"Experiment '{exp_id}' is already running (pid={prev.get('pid')})."
            )
        if prev.get("status") == "completed" and not force_rerun:
            final_out = Path(prev.get("output_path") or (job_dir / "output.json"))
            if final_out.exists():
                return prev

    snapshot = collect_resource_snapshot(jobs_dir, dataset_path=dataset_path, limits=cfg_limits)
    active_jobs = list_jobs(jobs_dir)
    ok, reasons = check_preflight_resources(snapshot, cfg_limits, active_jobs)
    if not ok:
        paused_status = {
            "experiment_id": exp_id,
            "name": name,
            "config_hash": cfg_hash,
            "status": "paused_resource_pressure",
            "reasons": reasons,
            "resource_preflight": snapshot,
            "updated_at": utc_now_iso(),
            "command": command,
            "log_path": str(log_path),
            "output_path": str(output_path or (job_dir / "output.json")),
        }
        atomic_write_json(status_path, paused_status)
        raise ResourcePressureError("; ".join(reasons))

    persisted_cfg = {
        "experiment_id": exp_id,
        "name": name,
        "config_hash": cfg_hash,
        "config": config,
        "dataset_path": str(dataset_path.resolve()) if dataset_path else None,
        "command": command,
        "limits": asdict(cfg_limits),
        "created_at": utc_now_iso(),
    }
    atomic_write_json(config_path, persisted_cfg)

    final_out = output_path or (job_dir / "output.json")
    tmp_out = temp_output_path or (job_dir / "output.tmp.json")
    spec_path = job_dir / "launch_spec.json"
    atomic_write_json(
        spec_path,
        {
            "experiment_id": exp_id,
            "name": name,
            "config_hash": cfg_hash,
            "command": command,
            "job_dir": str(job_dir),
            "output_path": str(final_out),
            "temp_output_path": str(tmp_out),
            "dataset_path": str(dataset_path.resolve()) if dataset_path else None,
            "monitor_interval_sec": monitor_interval_sec,
            "limits": asdict(cfg_limits),
            "resource_preflight": snapshot,
        },
    )

    prev_stages = _read_checkpoints(job_dir / "checkpoints")
    atomic_write_json(
        status_path,
        {
            "experiment_id": exp_id,
            "name": name,
            "config_hash": cfg_hash,
            "status": "starting",
            "pid": None,
            "exit_code": None,
            "started_at": None,
            "completed_at": None,
            "updated_at": utc_now_iso(),
            "completed_stages": prev_stages,
            "last_completed_stage": prev_stages[-1] if prev_stages else None,
            "log_path": str(log_path),
            "output_path": str(final_out),
            "temp_output_path": str(tmp_out),
            "error": None,
        },
    )

    with open(log_path, "a", encoding="utf-8") as log_fh:
        log_fh.write(f"\n[{utc_now_iso()}] Launching detached supervisor for {exp_id}: {' '.join(command)}\n")
        log_fh.flush()
        proc = subprocess.Popen(
            [sys.executable, "-m", "signal_engine_research.job_runner", "_supervise", "--spec", str(spec_path)],
            cwd=str(Path(__file__).resolve().parents[1]),
            stdin=subprocess.DEVNULL,
            stdout=log_fh,
            stderr=subprocess.STDOUT,
            start_new_session=True,
            close_fds=True,
            env={**os.environ, "PYTHONUNBUFFERED": "1"},
        )

    deadline = time.monotonic() + wait_for_start_sec
    while time.monotonic() < deadline:
        if status_path.exists():
            try:
                st = json.loads(status_path.read_text(encoding="utf-8"))
                if st.get("pid") and st.get("status") in {"running", "completed", "failed"}:
                    return st
            except (OSError, json.JSONDecodeError):
                pass
        time.sleep(0.05)

    if status_path.exists():
        return json.loads(status_path.read_text(encoding="utf-8"))
    return {"experiment_id": exp_id, "status": "starting", "supervisor_pid": proc.pid, "log_path": str(log_path)}


def _read_checkpoints(checkpoints_dir: Path) -> list[str]:
    if not checkpoints_dir.exists():
        return []
    return sorted(p.stem for p in checkpoints_dir.glob("*.json"))


def _supervise(spec_path: Path) -> int:
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    job_dir = Path(spec["job_dir"])
    exp_id = spec["experiment_id"]
    command = spec["command"]
    output_path = Path(spec["output_path"])
    temp_output_path = Path(spec["temp_output_path"])
    dataset_path = Path(spec["dataset_path"]) if spec.get("dataset_path") else None
    monitor_interval = float(spec.get("monitor_interval_sec", 5.0))
    limits = ResourceLimits(**spec.get("limits", {}))

    lock_path = job_dir / "job.lock"
    status_path = job_dir / "status.json"
    log_path = job_dir / "job.log"
    resources_log = job_dir / "resources.jsonl"
    checkpoints_dir = job_dir / "checkpoints"
    checkpoints_dir.mkdir(parents=True, exist_ok=True)

    with open(lock_path, "a+", encoding="utf-8") as lock_fh:
        try:
            fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            sys.stderr.write(f"[{utc_now_iso()}] Duplicate supervisor blocked for {exp_id}\n")
            return 2

        lock_fh.seek(0)
        lock_fh.truncate()
        lock_fh.write(f"{os.getpid()}\n")
        lock_fh.flush()

        prev_stages = _read_checkpoints(checkpoints_dir)
        started_at = utc_now_iso()
        status: dict[str, Any] = {
            "experiment_id": exp_id,
            "name": spec.get("name"),
            "config_hash": spec.get("config_hash"),
            "status": "running",
            "pid": os.getpid(),
            "pgid": os.getpgrp(),
            "child_pid": None,
            "command": command,
            "started_at": started_at,
            "completed_at": None,
            "updated_at": started_at,
            "exit_code": None,
            "completed_stages": prev_stages,
            "last_completed_stage": prev_stages[-1] if prev_stages else None,
            "log_path": str(log_path),
            "output_path": str(output_path),
            "temp_output_path": str(temp_output_path),
            "resource_preflight": spec.get("resource_preflight"),
            "resource_latest": None,
            "peak_rss_mb": 0.0,
            "error": None,
        }
        atomic_write_json(status_path, status)

        research_root = str(Path(__file__).resolve().parents[1])
        existing_pp = os.environ.get("PYTHONPATH", "")
        pythonpath = f"{research_root}:{existing_pp}" if existing_pp else research_root
        child_env = {
            **os.environ,
            "PYTHONUNBUFFERED": "1",
            "PYTHONPATH": pythonpath,
            "SIGNAL_ENGINE_JOB_DIR": str(job_dir),
            "SIGNAL_ENGINE_EXPERIMENT_ID": exp_id,
            "SIGNAL_ENGINE_OUTPUT_TMP": str(temp_output_path),
            "SIGNAL_ENGINE_OUTPUT_FINAL": str(output_path),
        }

        def _handle_sigterm(signum: int, _frame: Any) -> None:
            sys.stderr.write(f"[{utc_now_iso()}] Supervisor received signal {signum}\n")

        signal.signal(signal.SIGHUP, signal.SIG_IGN)
        signal.signal(signal.SIGTERM, _handle_sigterm)

        with open(log_path, "a", encoding="utf-8") as log_fh:
            child = subprocess.Popen(
                command,
                stdin=subprocess.DEVNULL,
                stdout=log_fh,
                stderr=subprocess.STDOUT,
                env=child_env,
                close_fds=True,
            )
            status["child_pid"] = child.pid
            status["updated_at"] = utc_now_iso()
            atomic_write_json(status_path, status)

            peak_rss = 0.0
            while True:
                ret = child.poll()
                snap = collect_resource_snapshot(
                    job_dir, dataset_path=dataset_path, monitored_pid=child.pid, limits=limits
                )
                rss = snap.get("process_rss_mb") or 0.0
                if rss > peak_rss:
                    peak_rss = rss
                with open(resources_log, "a", encoding="utf-8") as rfh:
                    rfh.write(json.dumps(snap) + "\n")

                if snap["mem_available_mb"] < limits.critical_available_mem_mb:
                    log_fh.write(
                        f"[{utc_now_iso()}] WARNING: critical memory pressure "
                        f"(avail={snap['mem_available_mb']} MB)\n"
                    )
                    log_fh.flush()
                if snap.get("swap_total_mb", 0.0) > 0 and snap.get("swap_free_mb", 0.0) < limits.critical_free_swap_mb:
                    log_fh.write(
                        f"[{utc_now_iso()}] WARNING: critical swap pressure "
                        f"(free_swap={snap['swap_free_mb']} MB)\n"
                    )
                    log_fh.flush()
                if snap["disk_free_gb"] < limits.critical_free_disk_gb:
                    log_fh.write(
                        f"[{utc_now_iso()}] WARNING: critical disk pressure "
                        f"(free={snap['disk_free_gb']} GB)\n"
                    )
                    log_fh.flush()

                stages = _read_checkpoints(checkpoints_dir)
                latest_status = json.loads(status_path.read_text(encoding="utf-8"))
                latest_status["resource_latest"] = snap
                latest_status["peak_rss_mb"] = peak_rss
                latest_status["completed_stages"] = stages
                latest_status["last_completed_stage"] = stages[-1] if stages else latest_status.get("last_completed_stage")
                latest_status["updated_at"] = utc_now_iso()
                atomic_write_json(status_path, latest_status)

                if ret is not None:
                    exit_code = ret
                    break
                time.sleep(monitor_interval)

            completed_at = utc_now_iso()
            final_status = json.loads(status_path.read_text(encoding="utf-8"))
            final_status["exit_code"] = exit_code
            final_status["completed_at"] = completed_at
            final_status["updated_at"] = completed_at

            if exit_code == 0:
                candidate = temp_output_path if temp_output_path.exists() else output_path
                if candidate.exists():
                    try:
                        publish_json_result(candidate, output_path)
                        final_status["status"] = "completed"
                    except OutputValidationError as exc:
                        final_status["status"] = "failed"
                        final_status["error"] = str(exc)
                        log_fh.write(f"[{completed_at}] Output validation failed: {exc}\n")
                        exit_code = 1
                else:
                    final_status["status"] = "completed"
            else:
                final_status["status"] = "failed"
                final_status["error"] = (
                    f"Command exited with code {exit_code}; "
                    f"last_completed_stage={final_status.get('last_completed_stage')}"
                )
                log_fh.write(f"[{completed_at}] {final_status['error']}\n")

            atomic_write_json(status_path, final_status)
            return exit_code


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Detached, resource-monitored research job runner")
    parser.add_argument("--jobs-dir", type=Path, default=DEFAULT_JOBS_DIR, help="Base directory for job state")
    sub = parser.add_subparsers(dest="subcommand", required=True)

    p_launch = sub.add_parser("launch", help="Launch a detached research job")
    p_launch.add_argument("--name", required=True, help="Human-readable experiment name")
    p_launch.add_argument("--experiment-id", default=None, help="Optional explicit deterministic ID")
    p_launch.add_argument("--config-json", default="{}", help="JSON string of experiment parameters")
    p_launch.add_argument("--dataset", type=Path, default=None, help="Path to dataset file for size estimation")
    p_launch.add_argument("--output", type=Path, default=None, help="Final validated JSON output path")
    p_launch.add_argument("--temp-output", type=Path, default=None, help="Temporary JSON output path")
    p_launch.add_argument("--monitor-interval", type=float, default=5.0, help="Resource sampling interval (seconds)")
    p_launch.add_argument("--force-rerun", action="store_true", help="Re-run even if already completed")
    p_launch.add_argument("command", nargs=argparse.REMAINDER, help="Command to execute (after --)")

    p_status = sub.add_parser("status", help="Check job status without restarting")
    p_status.add_argument("--experiment-id", default=None, help="Specific experiment ID (omit to list all)")

    p_logs = sub.add_parser("logs", help="View persistent job logs")
    p_logs.add_argument("--experiment-id", required=True, help="Experiment ID")
    p_logs.add_argument("--tail", type=int, default=100, help="Number of trailing lines to show")

    p_sup = sub.add_parser("_supervise", help=argparse.SUPPRESS)
    p_sup.add_argument("--spec", type=Path, required=True)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.subcommand == "_supervise":
        return _supervise(args.spec)

    if args.subcommand == "status":
        if args.experiment_id:
            print(json.dumps(get_job_status(args.experiment_id, jobs_dir=args.jobs_dir), indent=2))
        else:
            print(json.dumps(list_jobs(jobs_dir=args.jobs_dir), indent=2))
        return 0

    if args.subcommand == "logs":
        print(read_job_logs(args.experiment_id, jobs_dir=args.jobs_dir, tail_lines=args.tail))
        return 0

    if args.subcommand == "launch":
        cmd = list(args.command)
        if cmd and cmd[0] == "--":
            cmd = cmd[1:]
        if not cmd:
            parser.error("launch requires a command after --")
        cfg = json.loads(args.config_json)
        res = launch_detached_job(
            name=args.name,
            command=cmd,
            config=cfg,
            jobs_dir=args.jobs_dir,
            experiment_id=args.experiment_id,
            dataset_path=args.dataset,
            output_path=args.output,
            temp_output_path=args.temp_output,
            monitor_interval_sec=args.monitor_interval,
            force_rerun=args.force_rerun,
        )
        print(json.dumps(res, indent=2))
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
