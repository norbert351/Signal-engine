from datetime import datetime
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

COST_MODEL_VERSION = "costs-v1"
REQUIRED_COST_FIELDS = ("fee_bps_per_side", "spread_bps", "slippage_bps", "funding_bps_per_8h")


class Candle(BaseModel):
    model_config = ConfigDict(frozen=True)
    symbol: str
    timeframe: str
    open_time: datetime
    close_time: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: Decimal = Decimal("0")
    complete: bool = False

    @model_validator(mode="after")
    def validate_ohlc(self):
        if self.high < max(self.open, self.close, self.low):
            raise ValueError("high must bound OHLC")
        if self.low > min(self.open, self.close, self.high):
            raise ValueError("low must bound OHLC")
        return self


class CostModel(BaseModel):
    fee_bps_per_side: Decimal = Field(ge=0)
    spread_bps: Decimal = Field(ge=0)
    slippage_bps: Decimal = Field(ge=0)
    funding_bps_per_8h: Decimal = Field(ge=0)


COST_SCENARIOS: dict[str, CostModel] = {
    "optimistic": CostModel(
        fee_bps_per_side=Decimal("2"),
        spread_bps=Decimal("1"),
        slippage_bps=Decimal("1"),
        funding_bps_per_8h=Decimal("0.5"),
    ),
    "base": CostModel(
        fee_bps_per_side=Decimal("5"),
        spread_bps=Decimal("2"),
        slippage_bps=Decimal("3"),
        funding_bps_per_8h=Decimal("1"),
    ),
    "conservative": CostModel(
        fee_bps_per_side=Decimal("6"),
        spread_bps=Decimal("4"),
        slippage_bps=Decimal("6"),
        funding_bps_per_8h=Decimal("2"),
    ),
    "stress": CostModel(
        fee_bps_per_side=Decimal("10"),
        spread_bps=Decimal("8"),
        slippage_bps=Decimal("12"),
        funding_bps_per_8h=Decimal("4"),
    ),
}

INSTRUMENT_COST_PROFILES: dict[str, CostModel] = {
    "BTCUSDT": CostModel(
        fee_bps_per_side=Decimal("5"),
        spread_bps=Decimal("1"),
        slippage_bps=Decimal("2"),
        funding_bps_per_8h=Decimal("1"),
    ),
    "ETHUSDT": CostModel(
        fee_bps_per_side=Decimal("5"),
        spread_bps=Decimal("1.5"),
        slippage_bps=Decimal("2.5"),
        funding_bps_per_8h=Decimal("1"),
    ),
    "BNBUSDT": CostModel(
        fee_bps_per_side=Decimal("5"),
        spread_bps=Decimal("2"),
        slippage_bps=Decimal("3"),
        funding_bps_per_8h=Decimal("1"),
    ),
    "SOLUSDT": CostModel(
        fee_bps_per_side=Decimal("5"),
        spread_bps=Decimal("2.5"),
        slippage_bps=Decimal("4"),
        funding_bps_per_8h=Decimal("1.5"),
    ),
}


class BacktestRequest(BaseModel):
    strategy_key: str
    strategy_version: int = Field(ge=1)
    symbol: str
    timeframe: str
    start: datetime
    end: datetime
    costs: CostModel
    direction: Literal["long", "short", "both"] = "both"
