"""
Signal Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List, Dict, Any
from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID


class SignalBase(BaseModel):
    """Base signal schema."""

    model_config = ConfigDict(from_attributes=True)

    signal_type: str
    confidence: Decimal
    prediction_horizon: str
    entry_zone_low: Decimal
    entry_zone_high: Decimal
    target_zone_low: Optional[Decimal] = None
    target_zone_high: Optional[Decimal] = None
    stop_loss: Decimal
    risk_reward_ratio: Optional[Decimal] = None


class SignalResponse(SignalBase):
    """Signal response schema."""

    id: UUID
    instrument_id: UUID
    instrument_symbol: str
    instrument_name: str
    status: str
    current_price: Decimal

    supporting_indicators: Optional[List[str]] = None
    news_impact: Optional[Dict[str, Any]] = None
    volume_confirmation: Optional[bool] = None

    generated_at: datetime
    expires_at: datetime
    closed_at: Optional[datetime] = None

    outcome: Optional[str] = None
    exit_price: Optional[Decimal] = None
    profit_loss_pct: Optional[Decimal] = None
    max_favorable_pct: Optional[Decimal] = None
    max_adverse_pct: Optional[Decimal] = None

    source: str
    metadata: Optional[Dict[str, Any]] = None


class SignalCreate(BaseModel):
    """Signal creation schema (for manual/admin signals)."""

    instrument_id: UUID
    signal_type: str = Field(..., pattern="^(bullish|bearish|neutral)$")
    confidence: Decimal = Field(..., ge=0, le=1)
    prediction_horizon: str = Field(..., pattern="^(5m|15m|30m|1h|intraday|next_session)$")
    entry_zone_low: Decimal
    entry_zone_high: Decimal
    target_zone_low: Optional[Decimal] = None
    target_zone_high: Optional[Decimal] = None
    stop_loss: Decimal
    supporting_indicators: Optional[List[str]] = None
    news_impact: Optional[Dict[str, Any]] = None
    volume_confirmation: Optional[bool] = None
    expires_at: datetime
    source: str = "manual"
    metadata: Optional[Dict[str, Any]] = None


class SignalSubscriptionCreate(BaseModel):
    """Signal subscription creation."""

    instrument_id: Optional[UUID] = None
    signal_types: Optional[List[str]] = None
    min_confidence: Decimal = Field(default=Decimal("0.6"), ge=0, le=1)
    horizons: Optional[List[str]] = None


class SignalSubscriptionResponse(BaseModel):
    """Signal subscription response."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    instrument_id: Optional[UUID] = None
    instrument_symbol: Optional[str] = None
    signal_types: Optional[List[str]] = None
    min_confidence: Decimal
    horizons: Optional[List[str]] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class SignalSummary(BaseModel):
    """Signal summary for dashboard."""

    model_config = ConfigDict(from_attributes=True)

    instrument_symbol: str
    instrument_name: str
    signal_type: str
    confidence: Decimal
    current_price: Decimal
    entry_zone: str  # Formatted "low-high"
    target_zone: Optional[str] = None
    stop_loss: Decimal
    risk_reward_ratio: Optional[Decimal] = None
    generated_at: datetime
    expires_at: datetime
    time_remaining_minutes: int