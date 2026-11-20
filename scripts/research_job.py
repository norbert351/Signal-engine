#!/usr/bin/env python3
"""CLI wrapper for detached, resource-monitored, resumable research jobs."""

from __future__ import annotations

import sys
from pathlib import Path

RESEARCH_DIR = Path(__file__).resolve().parents[1] / "services" / "research"
if str(RESEARCH_DIR) not in sys.path:
    sys.path.insert(0, str(RESEARCH_DIR))

from signal_engine_research.job_runner import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
