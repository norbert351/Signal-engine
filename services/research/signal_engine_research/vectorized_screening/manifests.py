from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


HypothesisStatus = Literal[
    "PRE_REGISTERED",
    "SCREENED",
    "INSUFFICIENT_DATA",
    "REJECTED_PRE_SCREEN",
    "CANDIDATE_FOR_OUTCOME_V3",
]


class HypothesisManifest(BaseModel):
    hypothesis_id: str = Field(..., description="Unique pre-registered hypothesis ID")
    name: str
    mechanism: str
    timeframe: str
    direction: Literal["LONG", "SHORT", "BOTH"]
    entry_rule: str
    stop_rule: str
    target_rule: str
    max_hold_bars: int
    cost_bps: float = 20.0
    authoritative: bool = False
    status: HypothesisStatus = "PRE_REGISTERED"
    parameters: dict[str, Any] = Field(default_factory=dict)


class ExperimentManifest(BaseModel):
    experiment_id: str
    hypothesis_id: str
    dataset_id: str
    dataset_sha256: str
    timeframe: str
    direction: Literal["LONG", "SHORT", "BOTH"]
    cost_bps: float
    total_bars_scanned: int
    total_trades: int
    unique_symbols: int
    profit_factor: float
    avg_net_r: float
    max_drawdown_r: float
    train_pf: float
    oos_pf: float
    elapsed_seconds: float
    authoritative: bool = False
    decision: HypothesisStatus
    notes: str = ""
