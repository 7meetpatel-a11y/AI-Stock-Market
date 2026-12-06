"""
Prediction models for AI/ML predictions and model performance tracking.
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


class PredictionHorizon(str, enum.Enum):
    """Prediction time horizons."""
    MIN_5 = "5m"
    MIN_15 = "15m"
    MIN_30 = "30m"
    HOUR_1 = "1h"
    INTRADAY = "intraday"
    NEXT_SESSION = "next_session"


class PredictionDirection(str, enum.Enum):
    """Prediction direction."""
    BULLISH = "bullish"
    BEARISH = "bearish"
    SIDEWAYS = "sideways"


class ModelType(str, enum.Enum):
    """ML model types."""
    XGBOOST = "xgboost"
    RANDOM_FOREST = "random_forest"
    LIGHTGBM = "lightgbm"
    LSTM = "lstm"
    ENSEMBLE = "ensemble"
    STATISTICAL = "statistical"


class Prediction(Base):
    """AI/ML prediction for an instrument."""

    __tablename__ = "predictions"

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
    horizon: Mapped[PredictionHorizon] = mapped_column(
        Enum(PredictionHorizon),
        nullable=False,
        index=True,
    )
    prediction_timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )

    # Current market context at prediction time
    current_price: Mapped[Decimal] = mapped_column(Numeric(15, 4), nullable=False)
    current_volume: Mapped[Optional[int]] = mapped_column(nullable=True)

    # Prediction results
    direction: Mapped[PredictionDirection] = mapped_column(
        Enum(PredictionDirection),
        nullable=False,
    )
    bullish_probability: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    bearish_probability: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    sideways_probability: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    confidence: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)

    # Price targets
    target_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    stop_loss: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    entry_zone_low: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    entry_zone_high: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)

    # Model info
    model_type: Mapped[ModelType] = mapped_column(Enum(ModelType), nullable=False)
    model_version: Mapped[str] = mapped_column(String(50), nullable=False)
    contributing_factors: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # Feature importance

    # Expiration
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    is_expired: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Outcome tracking (filled after expiration)
    actual_direction: Mapped[Optional[PredictionDirection]] = mapped_column(
        Enum(PredictionDirection),
        nullable=True,
    )
    actual_price_at_expiry: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 4), nullable=True)
    outcome_correct: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    profit_loss_pct: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)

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

    instrument: Mapped["Instrument"] = relationship("Instrument", back_populates="predictions")

    __table_args__ = (
        Index("ix_predictions_instrument_horizon_timestamp", "instrument_id", "horizon", desc("prediction_timestamp")),
        Index("ix_predictions_expires_at", "expires_at"),
        Index("ix_predictions_direction_confidence", "direction", "confidence"),
    )


class ModelPerformance(Base):
    """Track model performance metrics over time."""

    __tablename__ = "model_performance"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    model_type: Mapped[ModelType] = mapped_column(Enum(ModelType), nullable=False, index=True)
    model_version: Mapped[str] = mapped_column(String(50), nullable=False)
    horizon: Mapped[PredictionHorizon] = mapped_column(Enum(PredictionHorizon), nullable=False, index=True)

    # Evaluation period
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    # Metrics
    total_predictions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct_predictions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    accuracy: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)

    # Per-class metrics
    bullish_precision: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    bullish_recall: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    bullish_f1: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)

    bearish_precision: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    bearish_recall: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    bearish_f1: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)

    sideways_precision: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    sideways_recall: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    sideways_f1: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)

    # Calibration
    brier_score: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 6), nullable=True)
    calibration_error: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 6), nullable=True)

    # Directional accuracy
    directional_accuracy: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)

    # Profit metrics (if traded)
    avg_return: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    sharpe_ratio: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)
    max_drawdown: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)

    # Metadata
    metadata_json: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint(
            "model_type",
            "model_version",
            "horizon",
            "period_start",
            "period_end",
            name="uq_model_performance_unique",
        ),
        Index("ix_model_performance_model_horizon_period", "model_type", "horizon", "period_start"),
    )


class ModelTrainingLog(Base):
    """Log of model training runs."""

    __tablename__ = "model_training_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    model_type: Mapped[ModelType] = mapped_column(Enum(ModelType), nullable=False, index=True)
    model_version: Mapped[str] = mapped_column(String(50), nullable=False)
    horizon: Mapped[PredictionHorizon] = mapped_column(Enum(PredictionHorizon), nullable=False)

    # Training config
    training_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    training_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    training_duration_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    # Data
    train_samples: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    val_samples: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    test_samples: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    features_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Metrics
    train_loss: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 6), nullable=True)
    val_loss: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 6), nullable=True)
    train_accuracy: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    val_accuracy: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)

    # Hyperparameters
    hyperparameters: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)

    # Status
    status: Mapped[str] = mapped_column(String(20), default="running", nullable=False)  # running, completed, failed
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    __table_args__ = (
        Index("ix_model_training_logs_type_horizon_status", "model_type", "horizon", "status"),
    )