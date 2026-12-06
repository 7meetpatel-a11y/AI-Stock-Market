"""
Market data Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List
from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID


class InstrumentBase(BaseModel):
    """Base instrument schema."""

    model_config = ConfigDict(from_attributes=True)

    symbol: str
    name: str
    exchange: str
    instrument_type: str
    isin: Optional[str] = None
    sector: Optional[str] = None
    industry: Optional[str] = None
    lot_size: int = 1
    tick_size: Decimal = Field(default=Decimal("0.01"))
    is_fno: bool = False
    is_active: bool = True


class InstrumentResponse(InstrumentBase):
    """Instrument response schema."""

    id: UUID
    market_cap: Optional[Decimal] = None
    face_value: Optional[Decimal] = None
    expiry_date: Optional[datetime] = None
    strike_price: Optional[Decimal] = None
    option_type: Optional[str] = None
    underlying_symbol: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class InstrumentSearch(BaseModel):
    """Instrument search parameters."""

    query: Optional[str] = None
    exchange: Optional[str] = None
    instrument_type: Optional[str] = None
    sector: Optional[str] = None
    is_fno: Optional[bool] = None
    is_active: bool = True
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class MarketDataPoint(BaseModel):
    """Single market data point (OHLCV)."""

    model_config = ConfigDict(from_attributes=True)

    timestamp: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: int
    vwap: Optional[Decimal] = None
    oi: Optional[int] = None
    change: Optional[Decimal] = None
    change_percent: Optional[Decimal] = None


class MarketDataResponse(BaseModel):
    """Market data response with pagination."""

    model_config = ConfigDict(from_attributes=True)

    instrument_id: UUID
    instrument_symbol: str
    interval: str
    data: List[MarketDataPoint]
    count: int
    latest_timestamp: Optional[datetime] = None


class TechnicalIndicatorPoint(BaseModel):
    """Technical indicator values at a timestamp."""

    model_config = ConfigDict(from_attributes=True)

    timestamp: datetime

    # Trend
    ema_9: Optional[Decimal] = None
    ema_20: Optional[Decimal] = None
    ema_50: Optional[Decimal] = None
    sma_50: Optional[Decimal] = None
    sma_200: Optional[Decimal] = None
    supertrend: Optional[Decimal] = None
    supertrend_direction: Optional[int] = None
    adx: Optional[Decimal] = None
    di_plus: Optional[Decimal] = None
    di_minus: Optional[Decimal] = None

    # Momentum
    rsi: Optional[Decimal] = None
    stoch_rsi_k: Optional[Decimal] = None
    stoch_rsi_d: Optional[Decimal] = None
    macd: Optional[Decimal] = None
    macd_signal: Optional[Decimal] = None
    macd_histogram: Optional[Decimal] = None

    # Volatility
    bb_upper: Optional[Decimal] = None
    bb_middle: Optional[Decimal] = None
    bb_lower: Optional[Decimal] = None
    bb_width: Optional[Decimal] = None
    atr: Optional[Decimal] = None

    # Volume
    obv: Optional[Decimal] = None
    vwap: Optional[Decimal] = None
    volume_sma_20: Optional[Decimal] = None
    relative_volume: Optional[Decimal] = None

    # Support/Resistance
    pivot_point: Optional[Decimal] = None
    resistance_1: Optional[Decimal] = None
    resistance_2: Optional[Decimal] = None
    support_1: Optional[Decimal] = None
    support_2: Optional[Decimal] = None
    fib_236: Optional[Decimal] = None
    fib_382: Optional[Decimal] = None
    fib_500: Optional[Decimal] = None
    fib_618: Optional[Decimal] = None
    fib_786: Optional[Decimal] = None


class TechnicalIndicatorResponse(BaseModel):
    """Technical indicators response."""

    model_config = ConfigDict(from_attributes=True)

    instrument_id: UUID
    instrument_symbol: str
    interval: str
    data: List[TechnicalIndicatorPoint]
    count: int
    latest_timestamp: Optional[datetime] = None


class MarketStatusResponse(BaseModel):
    """Market status response."""

    model_config = ConfigDict(from_attributes=True)

    exchange: str
    is_open: bool
    current_session: Optional[str] = None
    session_start: Optional[datetime] = None
    session_end: Optional[datetime] = None
    next_session_start: Optional[datetime] = None
    last_updated: datetime
    metadata: Optional[dict] = None


class QuoteResponse(BaseModel):
    """Real-time quote response."""

    model_config = ConfigDict(from_attributes=True)

    symbol: str
    name: str
    exchange: str
    last_price: Decimal
    change: Decimal
    change_percent: Decimal
    open: Decimal
    high: Decimal
    low: Decimal
    prev_close: Decimal
    volume: int
    vwap: Optional[Decimal] = None
    timestamp: datetime
    is_market_open: bool


class MarketOverviewResponse(BaseModel):
    """Market overview with major indices."""

    model_config = ConfigDict(from_attributes=True)

    indices: List[QuoteResponse]
    market_status: MarketStatusResponse
    timestamp: datetime