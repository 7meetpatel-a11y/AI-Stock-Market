"""
Paper trading Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List
from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID

from app.schemas.market import InstrumentResponse


class PaperPortfolioBase(BaseModel):
    """Base paper portfolio schema."""

    model_config = ConfigDict(from_attributes=True)

    name: str = Field(default="Default Portfolio", max_length=100)
    initial_balance: Decimal = Field(default=Decimal("1000000"), ge=0)


class PaperPortfolioCreate(PaperPortfolioBase):
    """Paper portfolio creation schema."""


class PaperPortfolioResponse(PaperPortfolioBase):
    """Paper portfolio response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    current_balance: Decimal
    available_margin: Decimal
    used_margin: Decimal

    total_pnl: Decimal
    realized_pnl: Decimal
    unrealized_pnl: Decimal
    total_trades: int
    winning_trades: int
    losing_trades: int

    max_drawdown: Decimal
    sharpe_ratio: Optional[Decimal] = None
    win_rate: Optional[Decimal] = None

    is_active: bool
    created_at: datetime
    updated_at: datetime


class PaperPortfolioSummary(BaseModel):
    """Portfolio summary for dashboard."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    current_balance: Decimal
    total_pnl: Decimal
    total_pnl_pct: Decimal
    day_pnl: Decimal
    day_pnl_pct: Decimal
    open_positions_count: int
    win_rate: Optional[Decimal] = None


class PaperTradeBase(BaseModel):
    """Base paper trade schema."""

    model_config = ConfigDict(from_attributes=True)

    instrument_id: UUID
    trade_type: str = Field(..., pattern="^(buy|sell)$")
    quantity: int = Field(..., gt=0)
    order_price: Decimal = Field(..., gt=0)
    stop_loss: Optional[Decimal] = Field(None, gt=0)
    target: Optional[Decimal] = Field(None, gt=0)
    trailing_stop: Optional[Decimal] = Field(None, gt=0)


class PaperTradeCreate(PaperTradeBase):
    """Paper trade creation schema."""


class PaperTradeUpdate(BaseModel):
    """Paper trade update schema (for closing/modifying)."""

    model_config = ConfigDict(from_attributes=True)

    stop_loss: Optional[Decimal] = Field(None, gt=0)
    target: Optional[Decimal] = Field(None, gt=0)
    trailing_stop: Optional[Decimal] = Field(None, gt=0)
    status: Optional[str] = Field(None, pattern="^(pending|open|closed|cancelled)$")


class PaperTradeResponse(PaperTradeBase):
    """Paper trade response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    portfolio_id: UUID
    status: str
    filled_price: Optional[Decimal] = None
    filled_quantity: int
    ordered_at: datetime
    filled_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None

    gross_pnl: Optional[Decimal] = None
    net_pnl: Optional[Decimal] = None
    commission: Decimal
    taxes: Decimal

    source_signal_id: Optional[UUID] = None
    notes: Optional[str] = None

    instrument: InstrumentResponse


class PaperTradeListResponse(BaseModel):
    """Paginated paper trade list."""

    model_config = ConfigDict(from_attributes=True)

    trades: List[PaperTradeResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class PaperPositionResponse(BaseModel):
    """Paper position response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    portfolio_id: UUID
    instrument_id: UUID
    trade_type: str
    quantity: int
    avg_entry_price: Decimal
    current_price: Decimal

    stop_loss: Optional[Decimal] = None
    target: Optional[Decimal] = None
    trailing_stop: Optional[Decimal] = None

    unrealized_pnl: Decimal
    realized_pnl: Decimal
    unrealized_pnl_pct: Decimal

    opened_at: datetime
    updated_at: datetime

    instrument: InstrumentResponse


class PaperTradingStats(BaseModel):
    """Paper trading performance statistics."""

    model_config = ConfigDict(from_attributes=True)

    portfolio_id: UUID
    period_start: datetime
    period_end: datetime

    total_trades: int
    winning_trades: int
    losing_trades: int
    win_rate: Decimal

    total_pnl: Decimal
    total_pnl_pct: Decimal
    avg_win: Decimal
    avg_loss: Decimal
    profit_factor: Decimal
    sharpe_ratio: Optional[Decimal] = None
    max_drawdown: Decimal
    max_drawdown_pct: Decimal

    best_trade: Optional[PaperTradeResponse] = None
    worst_trade: Optional[PaperTradeResponse] = None

    monthly_returns: List[dict] = Field(default_factory=list)  # [{"month": "2024-01", "return": 5.2}, ...]