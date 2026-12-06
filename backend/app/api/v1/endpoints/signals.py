"""
Signal endpoints.
"""
from datetime import datetime, UTC
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_, or_
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import get_current_active_user, get_optional_current_user, require_premium
from app.models.market import Instrument
from app.models.signal import Signal, SignalType, SignalStatus, SignalSubscription
from app.models.user import User
from app.schemas.signal import (
    SignalResponse,
    SignalCreate,
    SignalSubscriptionCreate,
    SignalSubscriptionResponse,
    SignalSummary,
)

router = APIRouter()


@router.get("", response_model=List[SignalResponse])
async def list_signals(
    symbol: Optional[str] = Query(None),
    signal_type: Optional[SignalType] = Query(None),
    status: Optional[SignalStatus] = Query(None),
    horizon: Optional[str] = Query(None),
    min_confidence: float = Query(0.0, ge=0, le=1),
    active_only: bool = Query(True),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """List signals with filters."""
    query = select(Signal).join(Instrument)

    if symbol:
        query = query.where(Instrument.symbol == symbol.upper())

    if signal_type:
        query = query.where(Signal.signal_type == signal_type)

    if status:
        query = query.where(Signal.status == status)
    elif active_only:
        query = query.where(Signal.status == SignalStatus.ACTIVE)

    if horizon:
        query = query.where(Signal.prediction_horizon == horizon)

    if min_confidence > 0:
        query = query.where(Signal.confidence >= min_confidence)

    # Check premium access for full history
    if current_user and current_user.role in ["premium", "admin", "super_admin"]:
        pass  # Full access
    else:
        # Free users only see active signals from last 24 hours
        cutoff = datetime.now(UTC) - timedelta(hours=24)
        query = query.where(Signal.generated_at >= cutoff)

    query = query.order_by(desc(Signal.generated_at))
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    return result.scalars().all()


@router.get("/active", response_model=List[SignalSummary])
async def get_active_signals(
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get summary of active signals for dashboard."""
    query = select(Signal).join(Instrument).where(
        Signal.status == SignalStatus.ACTIVE,
        Signal.expires_at > datetime.now(UTC),
    ).order_by(desc(Signal.confidence), desc(Signal.generated_at)).limit(50)

    result = await session.execute(query)
    signals = result.scalars().all()

    summaries = []
    for signal in signals:
        # Calculate time remaining
        time_remaining = int((signal.expires_at - datetime.now(UTC)).total_seconds() / 60)

        summaries.append(SignalSummary(
            instrument_symbol=signal.instrument.symbol,
            instrument_name=signal.instrument.name,
            signal_type=signal.signal_type.value,
            confidence=float(signal.confidence),
            current_price=float(signal.current_price),
            entry_zone=f"{signal.entry_zone_low:.2f}-{signal.entry_zone_high:.2f}",
            target_zone=f"{signal.target_zone_low:.2f}-{signal.target_zone_high:.2f}" if signal.target_zone_low else None,
            stop_loss=float(signal.stop_loss),
            risk_reward_ratio=float(signal.risk_reward_ratio) if signal.risk_reward_ratio else None,
            generated_at=signal.generated_at,
            expires_at=signal.expires_at,
            time_remaining_minutes=max(0, time_remaining),
        ))

    return summaries


@router.get("/{signal_id}", response_model=SignalResponse)
async def get_signal(
    signal_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get signal by ID."""
    result = await session.execute(
        select(Signal).where(Signal.id == signal_id)
    )
    signal = result.scalar_one_or_none()
    if not signal:
        raise HTTPException(status_code=404, detail="Signal not found")
    return signal


@router.post("", response_model=SignalResponse, status_code=status.HTTP_201_CREATED)
async def create_signal(
    signal_data: SignalCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_premium),
):
    """Create a new signal (premium/admin only)."""
    result = await session.execute(
        select(Instrument).where(Instrument.id == signal_data.instrument_id)
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    signal = Signal(
        instrument_id=signal_data.instrument_id,
        signal_type=signal_data.signal_type,
        current_price=instrument.current_price if hasattr(instrument, 'current_price') else signal_data.entry_zone_low,
        entry_zone_low=signal_data.entry_zone_low,
        entry_zone_high=signal_data.entry_zone_high,
        target_zone_low=signal_data.target_zone_low,
        target_zone_high=signal_data.target_zone_high,
        stop_loss=signal_data.stop_loss,
        risk_reward_ratio=signal_data.risk_reward_ratio,
        confidence=signal_data.confidence,
        prediction_horizon=signal_data.prediction_horizon,
        supporting_indicators=signal_data.supporting_indicators,
        news_impact=signal_data.news_impact,
        volume_confirmation=signal_data.volume_confirmation,
        expires_at=signal_data.expires_at,
        source=signal_data.source,
        metadata=signal_data.metadata,
    )
    session.add(signal)
    await session.commit()
    await session.refresh(signal)
    return signal


@router.post("/subscribe", response_model=SignalSubscriptionResponse, status_code=status.HTTP_201_CREATED)
async def create_signal_subscription(
    subscription: SignalSubscriptionCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Create signal subscription for notifications."""
    # Check if instrument exists if provided
    if subscription.instrument_id:
        result = await session.execute(
            select(Instrument).where(Instrument.id == subscription.instrument_id)
        )
        if not result.scalar_one_or_none():
            raise HTTPException(status_code=404, detail="Instrument not found")

    sub = SignalSubscription(
        user_id=current_user.id,
        instrument_id=subscription.instrument_id,
        signal_types=subscription.signal_types,
        min_confidence=subscription.min_confidence,
        horizons=subscription.horizons,
    )
    session.add(sub)
    await session.commit()
    await session.refresh(sub)

    return SignalSubscriptionResponse(
        id=sub.id,
        user_id=sub.user_id,
        instrument_id=sub.instrument_id,
        instrument_symbol=None,  # Would need to fetch
        signal_types=sub.signal_types,
        min_confidence=sub.min_confidence,
        horizons=sub.horizons,
        is_active=sub.is_active,
        created_at=sub.created_at,
        updated_at=sub.updated_at,
    )


@router.get("/subscriptions/me", response_model=List[SignalSubscriptionResponse])
async def get_my_subscriptions(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get current user's signal subscriptions."""
    result = await session.execute(
        select(SignalSubscription).where(SignalSubscription.user_id == current_user.id)
    )
    subs = result.scalars().all()

    # Enrich with instrument symbols
    response = []
    for sub in subs:
        symbol = None
        if sub.instrument_id:
            result = await session.execute(
                select(Instrument.symbol).where(Instrument.id == sub.instrument_id)
            )
            symbol = result.scalar()

        response.append(SignalSubscriptionResponse(
            id=sub.id,
            user_id=sub.user_id,
            instrument_id=sub.instrument_id,
            instrument_symbol=symbol,
            signal_types=sub.signal_types,
            min_confidence=sub.min_confidence,
            horizons=sub.horizons,
            is_active=sub.is_active,
            created_at=sub.created_at,
            updated_at=sub.updated_at,
        ))

    return response


@router.patch("/subscriptions/{subscription_id}", response_model=SignalSubscriptionResponse)
async def update_subscription(
    subscription_id: UUID,
    is_active: Optional[bool] = None,
    min_confidence: Optional[float] = None,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Update signal subscription."""
    result = await session.execute(
        select(SignalSubscription).where(
            SignalSubscription.id == subscription_id,
            SignalSubscription.user_id == current_user.id,
        )
    )
    sub = result.scalar_one_or_none()
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")

    if is_active is not None:
        sub.is_active = is_active
    if min_confidence is not None:
        sub.min_confidence = min_confidence

    sub.updated_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(sub)
    return sub


@router.delete("/subscriptions/{subscription_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_subscription(
    subscription_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Delete signal subscription."""
    result = await session.execute(
        select(SignalSubscription).where(
            SignalSubscription.id == subscription_id,
            SignalSubscription.user_id == current_user.id,
        )
    )
    sub = result.scalar_one_or_none()
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")

    await session.delete(sub)
    await session.commit()


from datetime import timedelta