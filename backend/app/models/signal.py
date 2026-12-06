"""
Trading signal models for research signals and their outcomes.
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
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import uuid

from app.core.database import Base
from app.models.market import Instrument
from app.models.user import User


class SignalType(str, enum.Enum):
    """Signal direction."""
    BULLISH = "bullish"
    BEARISH = "bearish"
    NEUTRAL = "neutral"


class SignalStatus(str, enum.Enum):
    """Signal lifecycle status."""
    ACTIVE = "active"
    EXPIRED = "expired"
    CANCELLED = "cancelled"
    STOP_LOSS_HIT = "stop_loss_hit"
    TARGET_HIT = "target_hit"


class SignalOutcome(str, enum.Enum):
    """Signal outcome after expiration."""
    SUCCESS = "success"
    FAILURE = "failure"
    PARTIAL = "partial"
    EXPIRED_UNFILLED = "expired_unfilled"


class Signal(Base):
    """Research trading signal."""

    __tablename__ = "signals"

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
    signal_type: Mapped[SignalType] = mapped_column(
        Enum(SignalType),
        nullable=False,
        index=True,
    )
    status: Mapped[SignalStatus] = mapped_column(
        Enum(SignalStatus),
        default=SignalStatus.ACTIVE,
        nullable=False,
        index=True,
    )

    # Signal details
    current_price: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    entry_zone_low: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    entry_zone_high: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    target_zone_low: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    target_zone_high: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    stop_loss: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    risk_reward_ratio: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)

    # Metadata
    confidence: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    prediction_horizon: Mapped[str] = mapped_column(String(20), nullable=False)  # 5m, 15m, 30m, 1h, intraday, next_session
    supporting_indicators: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # List of indicator names
    news_impact: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # Related news impact
    volume_confirmation: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)

    # Timing
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
        index=True,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    closed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Outcome
    outcome: Mapped[Optional[SignalOutcome]] = mapped_column(Enum(SignalOutcome), nullable=True)
    exit_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    profit_loss_pct: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    max_favorable_pct: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    max_adverse_pct: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)

    # Source
    source: Mapped[str] = mapped_column(String(50), default="ai_engine", nullable=False)  # ai_engine, manual, screener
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

    # Relationships
    instrument: Mapped["Instrument"] = relationship("Instrument", back_populates="signals")

    __table_args__ = (
        Index("ix_signals_instrument_status_generated", "instrument_id", "status", desc("generated_at")),
        Index("ix_signals_status_expires", "status", "expires_at"),
        Index("ix_signals_type_confidence", "signal_type", "confidence"),
    )


class SignalSubscription(Base):
    """User subscriptions to signal notifications."""

    __tablename__ = "signal_subscriptions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    instrument_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("instruments.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    signal_types: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # List of signal types to subscribe
    min_confidence: Mapped[Decimal] = mapped_column(Numeric(5, 4), default=0.6, nullable=False)
    horizons: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # List of horizons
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