"""
Prediction endpoints.
"""
from datetime import datetime, UTC
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import get_current_active_user, get_optional_current_user
from app.models.market import Instrument
from app.models.prediction import Prediction, PredictionHorizon, PredictionDirection, ModelType, ModelPerformance
from app.models.user import User
from app.schemas.prediction import (
    PredictionResponse,
    PredictionRequest,
    LatestPredictionResponse,
    ModelPerformanceResponse,
    ModelPerformanceSummary,
    PredictionExplanation,
    FeatureImportance,
)

router = APIRouter()


@router.get("/{symbol}/latest", response_model=LatestPredictionResponse)
async def get_latest_predictions(
    symbol: str,
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get latest predictions for an instrument across all horizons."""
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    # Get latest prediction for each horizon
    predictions = []
    for horizon in PredictionHorizon:
        result = await session.execute(
            select(Prediction)
            .where(
                Prediction.instrument_id == instrument.id,
                Prediction.horizon == horizon,
                Prediction.is_expired == False,
            )
            .order_by(desc(Prediction.prediction_timestamp))
            .limit(1)
        )
        pred = result.scalar_one_or_none()
        if pred:
            predictions.append(pred)

    if not predictions:
        raise HTTPException(status_code=404, detail="No active predictions available")

    # Get current price from latest market data
    result = await session.execute(
        select(Prediction.current_price)
        .where(Prediction.instrument_id == instrument.id)
        .order_by(desc(Prediction.prediction_timestamp))
        .limit(1)
    )
    current_price = result.scalar() or 0

    return LatestPredictionResponse(
        instrument_id=instrument.id,
        instrument_symbol=instrument.symbol,
        instrument_name=instrument.name,
        current_price=current_price,
        predictions=predictions,
        generated_at=datetime.now(UTC),
    )


@router.get("/{symbol}/history", response_model=List[PredictionResponse])
async def get_prediction_history(
    symbol: str,
    horizon: Optional[PredictionHorizon] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get prediction history for an instrument."""
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    query = select(Prediction).where(Prediction.instrument_id == instrument.id)

    if horizon:
        query = query.where(Prediction.horizon == horizon)

    query = query.order_by(desc(Prediction.prediction_timestamp)).limit(limit)
    result = await session.execute(query)
    return result.scalars().all()


@router.get("/{symbol}/explanation/{prediction_id}", response_model=PredictionExplanation)
async def get_prediction_explanation(
    symbol: str,
    prediction_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get detailed explanation for a specific prediction."""
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    result = await session.execute(
        select(Prediction).where(
            Prediction.id == prediction_id,
            Prediction.instrument_id == instrument.id,
        )
    )
    prediction = result.scalar_one_or_none()
    if not prediction:
        raise HTTPException(status_code=404, detail="Prediction not found")

    # Parse contributing factors
    factors = []
    if prediction.contributing_factors:
        for feature, importance in prediction.contributing_factors.items():
            factors.append(FeatureImportance(
                feature=feature,
                importance=float(importance),
            ))

    # Generate explanation text (simplified)
    tech_summary = f"RSI: {prediction.contributing_factors.get('rsi', 'N/A') if prediction.contributing_factors else 'N/A'}, "
    tech_summary += f"MACD: {prediction.contributing_factors.get('macd', 'N/A') if prediction.contributing_factors else 'N/A'}"
    tech_summary += f", Trend: {'Bullish' if prediction.direction == PredictionDirection.BULLISH else 'Bearish' if prediction.direction == PredictionDirection.BEARISH else 'Neutral'}"

    return PredictionExplanation(
        prediction_id=prediction.id,
        instrument_symbol=instrument.symbol,
        horizon=prediction.horizon.value,
        direction=prediction.direction.value,
        confidence=float(prediction.confidence),
        key_factors=factors[:10],  # Top 10 factors
        technical_summary=tech_summary,
        volume_analysis="Volume analysis not available in this version",
        news_impact="News impact analysis not available in this version",
        risk_factors=["Market volatility", "Liquidity risk", "Model uncertainty"],
    )


@router.post("/generate", response_model=List[PredictionResponse])
async def generate_predictions(
    request: PredictionRequest,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Trigger prediction generation for an instrument (premium/admin only)."""
    from app.api.deps import require_premium
    # Check premium access
    if current_user.role not in ["premium", "admin", "super_admin"]:
        raise HTTPException(status_code=403, detail="Premium subscription required")

    result = await session.execute(
        select(Instrument).where(Instrument.id == request.instrument_id)
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    # This would trigger the prediction engine
    # For now, return existing predictions
    horizons = request.horizons or [h.value for h in PredictionHorizon]
    predictions = []

    for horizon_str in horizons:
        try:
            horizon = PredictionHorizon(horizon_str)
        except ValueError:
            continue

        result = await session.execute(
            select(Prediction)
            .where(
                Prediction.instrument_id == instrument.id,
                Prediction.horizon == horizon,
                Prediction.is_expired == False,
            )
            .order_by(desc(Prediction.prediction_timestamp))
            .limit(1)
        )
        pred = result.scalar_one_or_none()
        if pred:
            predictions.append(pred)

    return predictions


@router.get("/performance/summary", response_model=List[ModelPerformanceSummary])
async def get_model_performance_summary(
    horizon: Optional[PredictionHorizon] = Query(None),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get model performance summary across all models and horizons."""
    query = select(ModelPerformance)

    if horizon:
        query = query.where(ModelPerformance.horizon == horizon)

    query = query.order_by(ModelPerformance.model_type, ModelPerformance.horizon, desc(ModelPerformance.period_end))
    result = await session.execute(query)
    performances = result.scalars().all()

    # Group by model_type and horizon, take latest
    summary_map = {}
    for perf in performances:
        key = (perf.model_type, perf.horizon)
        if key not in summary_map:
            summary_map[key] = perf

    return [
        ModelPerformanceSummary(
            model_type=perf.model_type.value,
            horizon=perf.horizon.value,
            total_predictions=perf.total_predictions,
            accuracy=perf.accuracy,
            directional_accuracy=perf.directional_accuracy,
            avg_return=perf.avg_return,
            sharpe_ratio=perf.sharpe_ratio,
            last_updated=perf.created_at,
        )
        for perf in summary_map.values()
    ]


@router.get("/performance/{model_type}/{horizon}", response_model=List[ModelPerformanceResponse])
async def get_model_performance_detail(
    model_type: ModelType,
    horizon: PredictionHorizon,
    limit: int = Query(30, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get detailed model performance history."""
    result = await session.execute(
        select(ModelPerformance)
        .where(
            ModelPerformance.model_type == model_type,
            ModelPerformance.horizon == horizon,
        )
        .order_by(desc(ModelPerformance.period_end))
        .limit(limit)
    )
    return result.scalars().all()