"""
Paper trading models for simulated trading.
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
    JSON,
    desc,
    CheckConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import uuid

from app.core.database import Base
from app.models.user import User
from app.models.market import Instrument


class TradeType(str, enum.Enum):
    """Trade direction."""
    BUY = "buy"
    SELL = "sell"


class TradeStatus(str, enum.Enum):
    """Trade lifecycle status."""
    PENDING = "pending"
    OPEN = "open"
    CLOSED = "closed"
    CANCELLED = "cancelled"
    REJECTED = "rejected"


class PaperPortfolio(Base):
    """User's paper trading portfolio."""

    __tablename__ = "paper_portfolios"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(100), default="Default Portfolio", nullable=False)
    initial_balance: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=1000000, nullable=False)  # 10L INR
    current_balance: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=1000000, nullable=False)
    available_margin: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=1000000, nullable=False)
    used_margin: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=0, nullable=False)

    # Performance
    total_pnl: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=0, nullable=False)
    realized_pnl: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=0, nullable=False)
    unrealized_pnl: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=0, nullable=False)
    total_trades: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    winning_trades: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    losing_trades: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Risk metrics
    max_drawdown: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=0, nullable=False)
    sharpe_ratio: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    win_rate: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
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

    user: Mapped["User"] = relationship("User", back_populates="paper_portfolios")
    trades: Mapped[List["PaperTrade"]] = relationship(
        "PaperTrade",
        back_populates="portfolio",
        cascade="all, delete-orphan",
    )
    positions: Mapped[List["PaperPosition"]] = relationship(
        "PaperPosition",
        back_populates="portfolio",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        CheckConstraint("initial_balance > 0", name="ck_portfolio_initial_balance_positive"),
    )


class PaperTrade(Base):
    """Individual paper trade."""

    __tablename__ = "paper_trades"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    portfolio_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("paper_portfolios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    instrument_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("instruments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    trade_type: Mapped[TradeType] = mapped_column(Enum(TradeType), nullable=False)
    status: Mapped[TradeStatus] = mapped_column(Enum(TradeStatus), default=TradeStatus.PENDING, nullable=False)

    # Order details
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    order_price: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)  # Limit/market price
    filled_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    filled_quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Risk management
    stop_loss: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    target: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    trailing_stop: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)

    # Execution
    ordered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    filled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # P&L
    gross_pnl: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 2), nullable=True)
    net_pnl: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 2), nullable=True)
    commission: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0, nullable=False)
    taxes: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0, nullable=False)

    # Source
    source_signal_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("signals.id", ondelete="SET NULL"),
        nullable=True,
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)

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

    portfolio: Mapped["PaperPortfolio"] = relationship("PaperPortfolio", back_populates="trades")
    instrument: Mapped["Instrument"] = relationship("Instrument", back_populates="paper_trades")

    __table_args__ = (
        Index("ix_paper_trades_portfolio_status", "portfolio_id", "status"),
        Index("ix_paper_trades_instrument_ordered", "instrument_id", desc("ordered_at")),
        CheckConstraint("quantity > 0", name="ck_paper_trade_quantity_positive"),
    )


class PaperPosition(Base):
    """Current open positions in paper portfolio."""

    __tablename__ = "paper_positions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    portfolio_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("paper_portfolios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    instrument_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("instruments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    trade_type: Mapped[TradeType] = mapped_column(Enum(TradeType), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    avg_entry_price: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    current_price: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)

    # Risk management
    stop_loss: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    target: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    trailing_stop: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)

    # P&L
    unrealized_pnl: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=0, nullable=False)
    realized_pnl: Mapped[Decimal] = mapped_column(Numeric(15, 2), default=0, nullable=False)

    opened_at: Mapped[datetime] = mapped_column(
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

    portfolio: Mapped["PaperPortfolio"] = relationship("PaperPortfolio", back_populates="positions")
    instrument: Mapped["Instrument"] = relationship("Instrument")

    __table_args__ = (
        UniqueConstraint("portfolio_id", "instrument_id", "trade_type", name="uq_paper_position_unique"),
        CheckConstraint("quantity > 0", name="ck_paper_position_quantity_positive"),
    )