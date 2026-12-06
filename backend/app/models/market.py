"""
Market data models for instruments, price data, and technical indicators.
"""
import enum
from datetime import datetime, UTC
from typing import Optional, List
from decimal import Decimal
from sqlalchemy import (
    String,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    UniqueConstraint,
    Text,
    Integer,
    Numeric,
    BigInteger,
    CheckConstraint,
    desc,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import uuid

from app.core.database import Base


class InstrumentType(str, enum.Enum):
    """Types of financial instruments."""
    INDEX = "index"
    EQUITY = "equity"
    FUTURE = "future"
    OPTION = "option"
    CURRENCY = "currency"
    COMMODITY = "commodity"


class Exchange(str, enum.Enum):
    """Indian exchanges."""
    NSE = "NSE"
    BSE = "BSE"
    MCX = "MCX"
    NCDEX = "NCDEX"


class Instrument(Base):
    """Financial instrument (stock, index, etc.)."""

    __tablename__ = "instruments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    symbol: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    exchange: Mapped[Exchange] = mapped_column(Enum(Exchange), nullable=False, index=True)
    instrument_type: Mapped[InstrumentType] = mapped_column(
        Enum(InstrumentType),
        nullable=False,
        index=True,
    )
    isin: Mapped[Optional[str]] = mapped_column(String(12), unique=True, nullable=True, index=True)
    sector: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    industry: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    lot_size: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    tick_size: Mapped[Decimal] = mapped_column(Numeric(10, 4), default=0.01, nullable=False)

    # F&O specific
    expiry_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    strike_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 2), nullable=True)
    option_type: Mapped[Optional[str]] = mapped_column(String(2), nullable=True)  # CE/PE
    underlying_symbol: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)

    # Market info
    market_cap: Mapped[Optional[Decimal]] = mapped_column(Numeric(20, 2), nullable=True)
    face_value: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    is_fno: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Metadata
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    logo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Relationships
    market_data: Mapped[List["MarketData"]] = relationship(
        "MarketData",
        back_populates="instrument",
        cascade="all, delete-orphan",
    )
    technical_indicators: Mapped[List["TechnicalIndicator"]] = relationship(
        "TechnicalIndicator",
        back_populates="instrument",
        cascade="all, delete-orphan",
    )
    predictions: Mapped[List["Prediction"]] = relationship(
        "Prediction",
        back_populates="instrument",
        cascade="all, delete-orphan",
    )
    signals: Mapped[List["Signal"]] = relationship(
        "Signal",
        back_populates="instrument",
        cascade="all, delete-orphan",
    )
    watchlist_items: Mapped[List["WatchlistItem"]] = relationship(
        "WatchlistItem",
        back_populates="instrument",
        cascade="all, delete-orphan",
    )
    paper_trades: Mapped[List["PaperTrade"]] = relationship(
        "PaperTrade",
        back_populates="instrument",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_instruments_exchange_type_active", "exchange", "instrument_type", "is_active"),
        Index("ix_instruments_sector_active", "sector", "is_active"),
        Index("ix_instruments_underlying", "underlying_symbol"),
        CheckConstraint("lot_size > 0", name="ck_instruments_lot_size_positive"),
    )

    def __repr__(self) -> str:
        return f"<Instrument(symbol={self.symbol}, name={self.name}, exchange={self.exchange})>"


class MarketData(Base):
    """OHLCV market data for instruments."""

    __tablename__ = "market_data"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    instrument_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("instruments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    interval: Mapped[str] = mapped_column(String(10), nullable=False, index=True)  # 1m, 5m, 15m, 1h, 1d, 1w
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )

    # OHLCV
    open: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    high: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    low: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    close: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    volume: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)

    # Additional
    vwap: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    oi: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)  # Open Interest
    change: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    change_percent: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)

    # Metadata
    source: Mapped[str] = mapped_column(String(50), default="yfinance", nullable=False)
    is_complete: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)  # Candle closed
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    instrument: Mapped["Instrument"] = relationship("Instrument", back_populates="market_data")

    __table_args__ = (
        UniqueConstraint(
            "instrument_id",
            "interval",
            "timestamp",
            name="uq_market_data_instrument_interval_timestamp",
        ),
        Index("ix_market_data_instrument_timestamp_desc", "instrument_id", desc("timestamp")),
        Index("ix_market_data_interval_timestamp", "interval", "timestamp"),
        CheckConstraint("high >= low", name="ck_market_data_high_gte_low"),
        CheckConstraint("high >= open", name="ck_market_data_high_gte_open"),
        CheckConstraint("high >= close", name="ck_market_data_high_gte_close"),
        CheckConstraint("low <= open", name="ck_market_data_low_lte_open"),
        CheckConstraint("low <= close", name="ck_market_data_low_lte_close"),
        CheckConstraint("volume >= 0", name="ck_market_data_volume_nonnegative"),
    )


class TechnicalIndicator(Base):
    """Computed technical indicators for instruments."""

    __tablename__ = "technical_indicators"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    instrument_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("instruments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    interval: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )

    # Trend indicators
    ema_9: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    ema_20: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    ema_50: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    sma_50: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    sma_200: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    supertrend: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    supertrend_direction: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1=up, -1=down
    adx: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    di_plus: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    di_minus: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)

    # Momentum indicators
    rsi: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    stoch_rsi_k: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    stoch_rsi_d: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    macd: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    macd_signal: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    macd_histogram: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)

    # Volatility indicators
    bb_upper: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    bb_middle: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    bb_lower: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    bb_width: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    atr: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)

    # Volume indicators
    obv: Mapped[Optional[Decimal]] = mapped_column(Numeric(20, 4), nullable=True)
    vwap: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    volume_sma_20: Mapped[Optional[Decimal]] = mapped_column(Numeric(20, 4), nullable=True)
    relative_volume: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)

    # Support/Resistance
    pivot_point: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    resistance_1: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    resistance_2: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    support_1: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    support_2: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    fib_236: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    fib_382: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    fib_500: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    fib_618: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    fib_786: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)

    # Metadata
    computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    instrument: Mapped["Instrument"] = relationship("Instrument", back_populates="technical_indicators")

    __table_args__ = (
        UniqueConstraint(
            "instrument_id",
            "interval",
            "timestamp",
            name="uq_technical_indicators_instrument_interval_timestamp",
        ),
        Index("ix_technical_indicators_instrument_timestamp_desc", "instrument_id", desc("timestamp")),
    )


class MarketStatus(Base):
    """Market status and timing information."""

    __tablename__ = "market_status"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    exchange: Mapped[Exchange] = mapped_column(Enum(Exchange), nullable=False, unique=True)
    is_open: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    current_session: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)  # pre_market, regular, post_market
    session_start: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    session_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    next_session_start: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_updated: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON string for additional info

    def __repr__(self) -> str:
        return f"<MarketStatus(exchange={self.exchange}, is_open={self.is_open})>"