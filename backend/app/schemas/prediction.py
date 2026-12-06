"""
Prediction Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List, Dict, Any
from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID


class PredictionBase(BaseModel):
    """Base prediction schema."""

    model_config = ConfigDict(from_attributes=True)

    horizon: str
    direction: str
    bullish_probability: Decimal
    bearish_probability: Decimal
    sideways_probability: Decimal
    confidence: Decimal


class PredictionResponse(PredictionBase):
    """Prediction response schema."""

    id: UUID
    instrument_id: UUID
    instrument_symbol: str
    instrument_name: str
    prediction_timestamp: datetime
    current_price: Decimal
    current_volume: Optional[int] = None

    target_price: Optional[Decimal] = None
    stop_loss: Optional[Decimal] = None
    entry_zone_low: Optional[Decimal] = None
    entry_zone_high: Optional[Decimal] = None

    model_type: str
    model_version: str
    contributing_factors: Optional[Dict[str, Any]] = None

    expires_at: datetime
    is_expired: bool

    # Outcome (filled after expiration)
    actual_direction: Optional[str] = None
    actual_price_at_expiry: Optional[Decimal] = None
    outcome_correct: Optional[bool] = None
    profit_loss_pct: Optional[Decimal] = None

    created_at: datetime
    updated_at: datetime


class PredictionRequest(BaseModel):
    """Prediction request parameters."""

    instrument_id: UUID
    horizons: Optional[List[str]] = None  # If None, use all configured horizons


class LatestPredictionResponse(BaseModel):
    """Latest prediction for an instrument across all horizons."""

    model_config = ConfigDict(from_attributes=True)

    instrument_id: UUID
    instrument_symbol: str
    instrument_name: str
    current_price: Decimal
    predictions: List[PredictionResponse]
    generated_at: datetime


class ModelPerformanceResponse(BaseModel):
    """Model performance metrics response."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    model_type: str
    model_version: str
    horizon: str
    period_start: datetime
    period_end: datetime

    total_predictions: int
    correct_predictions: int
    accuracy: Decimal

    bullish_precision: Optional[Decimal] = None
    bullish_recall: Optional[Decimal] = None
    bullish_f1: Optional[Decimal] = None

    bearish_precision: Optional[Decimal] = None
    bearish_recall: Optional[Decimal] = None
    bearish_f1: Optional[Decimal] = None

    sideways_precision: Optional[Decimal] = None
    sideways_recall: Optional[Decimal] = None
    sideways_f1: Optional[Decimal] = None

    brier_score: Optional[Decimal] = None
    calibration_error: Optional[Decimal] = None
    directional_accuracy: Optional[Decimal] = None

    avg_return: Optional[Decimal] = None
    sharpe_ratio: Optional[Decimal] = None
    max_drawdown: Optional[Decimal] = None

    created_at: datetime


class ModelPerformanceSummary(BaseModel):
    """Aggregated model performance summary."""

    model_config = ConfigDict(from_attributes=True)

    model_type: str
    horizon: str
    total_predictions: int
    accuracy: Decimal
    directional_accuracy: Optional[Decimal] = None
    avg_return: Optional[Decimal] = None
    sharpe_ratio: Optional[Decimal] = None
    last_updated: datetime


class FeatureImportance(BaseModel):
    """Feature importance for model interpretability."""

    feature: str
    importance: float
    description: Optional[str] = None


class PredictionExplanation(BaseModel):
    """Detailed explanation of a prediction."""

    model_config = ConfigDict(from_attributes=True)

    prediction_id: UUID
    instrument_symbol: str
    horizon: str
    direction: str
    confidence: Decimal
    key_factors: List[FeatureImportance]
    technical_summary: str
    volume_analysis: str
    news_impact: Optional[str] = None
    risk_factors: List[str] = Field(default_factory=list)