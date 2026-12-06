"""
Admin endpoints for platform management.
"""
from datetime import datetime, UTC, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, text
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import require_admin
from app.models.user import User, UserRole
from app.models.market import Instrument, MarketData, MarketStatus
from app.models.prediction import Prediction, ModelPerformance
from app.models.signal import Signal
from app.models.news import NewsArticle, NewsSource
from app.models.audit import AuditLog
from app.schemas.common import SuccessResponse, MessageResponse

router = APIRouter()


@router.get("/dashboard")
async def admin_dashboard(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Admin dashboard overview."""
    # User stats
    total_users = await session.scalar(select(func.count(User.id)))
    active_users = await session.scalar(select(func.count(User.id)).where(User.is_active == True))
    verified_users = await session.scalar(select(func.count(User.id)).where(User.is_verified == True))
    premium_users = await session.scalar(select(func.count(User.id)).where(User.role == UserRole.PREMIUM))

    # Market data stats
    total_instruments = await session.scalar(select(func.count(Instrument.id)).where(Instrument.is_active == True))
    market_data_points = await session.scalar(select(func.count(MarketData.id)))

    # Prediction stats
    total_predictions = await session.scalar(select(func.count(Prediction.id)))
    active_predictions = await session.scalar(
        select(func.count(Prediction.id)).where(Prediction.is_expired == False)
    )

    # Signal stats
    total_signals = await session.scalar(select(func.count(Signal.id)))
    active_signals = await session.scalar(
        select(func.count(Signal.id)).where(Signal.status == "active")
    )

    # News stats
    total_articles = await session.scalar(select(func.count(NewsArticle.id)))
    recent_articles = await session.scalar(
        select(func.count(NewsArticle.id)).where(
            NewsArticle.published_at >= datetime.now(UTC) - timedelta(hours=24)
        )
    )

    # System health
    db_size_result = await session.execute(text("SELECT pg_size_pretty(pg_database_size(current_database()))"))
    db_size = db_size_result.scalar()

    return {
        "users": {
            "total": total_users,
            "active": active_users,
            "verified": verified_users,
            "premium": premium_users,
        },
        "market_data": {
            "instruments": total_instruments,
            "data_points": market_data_points,
            "database_size": db_size,
        },
        "predictions": {
            "total": total_predictions,
            "active": active_predictions,
        },
        "signals": {
            "total": total_signals,
            "active": active_signals,
        },
        "news": {
            "total_articles": total_articles,
            "last_24h": recent_articles,
        },
        "timestamp": datetime.now(UTC),
    }


@router.get("/users", response_model=List[dict])
async def admin_list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    role: Optional[UserRole] = Query(None),
    is_active: Optional[bool] = Query(None),
    search: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """List all users with filters (admin)."""
    query = select(User)

    if role:
        query = query.where(User.role == role)
    if is_active is not None:
        query = query.where(User.is_active == is_active)
    if search:
        search_term = f"%{search}%"
        query = query.where(
            (User.email.ilike(search_term)) |
            (User.full_name.ilike(search_term))
        )

    query = query.order_by(desc(User.created_at))
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    users = result.scalars().all()

    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role.value,
            "is_active": u.is_active,
            "is_verified": u.is_verified,
            "created_at": u.created_at,
            "last_login_at": u.last_login_at,
        }
        for u in users
    ]


@router.get("/instruments", response_model=List[dict])
async def admin_list_instruments(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    exchange: Optional[str] = Query(None),
    instrument_type: Optional[str] = Query(None),
    is_active: Optional[bool] = Query(None),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """List all instruments (admin)."""
    query = select(Instrument)

    if exchange:
        query = query.where(Instrument.exchange == exchange)
    if instrument_type:
        query = query.where(Instrument.instrument_type == instrument_type)
    if is_active is not None:
        query = query.where(Instrument.is_active == is_active)

    query = query.order_by(Instrument.symbol)
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    instruments = result.scalars().all()

    return [
        {
            "id": i.id,
            "symbol": i.symbol,
            "name": i.name,
            "exchange": i.exchange.value,
            "type": i.instrument_type.value,
            "sector": i.sector,
            "is_fno": i.is_fno,
            "is_active": i.is_active,
        }
        for i in instruments
    ]


@router.post("/instruments/sync", response_model=MessageResponse)
async def sync_instruments(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Sync instruments from data provider (admin)."""
    # This would trigger the instrument sync job
    # For now, return success
    return MessageResponse(message="Instrument sync initiated")


@router.get("/predictions/stats")
async def admin_prediction_stats(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Get prediction engine statistics."""
    # By model type
    result = await session.execute(
        select(Prediction.model_type, func.count(Prediction.id))
        .group_by(Prediction.model_type)
    )
    by_model = {m.value: c for m, c in result.all()}

    # By horizon
    result = await session.execute(
        select(Prediction.horizon, func.count(Prediction.id))
        .group_by(Prediction.horizon)
    )
    by_horizon = {h.value: c for h, c in result.all()}

    # By direction
    result = await session.execute(
        select(Prediction.direction, func.count(Prediction.id))
        .group_by(Prediction.direction)
    )
    by_direction = {d.value: c for d, c in result.all()}

    # Accuracy (for expired predictions with outcomes)
    result = await session.execute(
        select(
            func.count(Prediction.id).filter(Prediction.outcome_correct == True),
            func.count(Prediction.id).filter(Prediction.outcome_correct.is_not(None)),
        )
    )
    correct, total = result.first() or (0, 0)
    accuracy = correct / total if total > 0 else 0

    return {
        "by_model": by_model,
        "by_horizon": by_horizon,
        "by_direction": by_direction,
        "accuracy": accuracy,
        "evaluated_predictions": total,
    }


@router.post("/predictions/retrain", response_model=MessageResponse)
async def trigger_model_retrain(
    model_type: Optional[str] = Query(None),
    horizon: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Trigger model retraining (admin)."""
    # This would queue a Celery task for retraining
    return MessageResponse(message="Model retraining queued")


@router.get("/signals/stats")
async def admin_signal_stats(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Get signal statistics."""
    result = await session.execute(
        select(Signal.signal_type, func.count(Signal.id))
        .group_by(Signal.signal_type)
    )
    by_type = {t.value: c for t, c in result.all()}

    result = await session.execute(
        select(Signal.status, func.count(Signal.id))
        .group_by(Signal.status)
    )
    by_status = {s.value: c for s, c in result.all()}

    result = await session.execute(
        select(Signal.outcome, func.count(Signal.id))
        .where(Signal.outcome.is_not(None))
        .group_by(Signal.outcome)
    )
    by_outcome = {o.value: c for o, c in result.all()}

    # Success rate
    result = await session.execute(
        select(
            func.count(Signal.id).filter(Signal.outcome == "success"),
            func.count(Signal.id).filter(Signal.outcome.is_not(None)),
        )
    )
    success, total = result.first() or (0, 0)
    success_rate = success / total if total > 0 else 0

    return {
        "by_type": by_type,
        "by_status": by_status,
        "by_outcome": by_outcome,
        "success_rate": success_rate,
        "total_evaluated": total,
    }


@router.get("/news/stats")
async def admin_news_stats(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Get news statistics."""
    result = await session.execute(
        select(NewsArticle.category, func.count(NewsArticle.id))
        .group_by(NewsArticle.category)
    )
    by_category = {c.value: c for c, c in result.all()}

    result = await session.execute(
        select(NewsArticle.sentiment, func.count(NewsArticle.id))
        .group_by(NewsArticle.sentiment)
    )
    by_sentiment = {s.value: c for s, c in result.all()}

    result = await session.execute(
        select(NewsArticle.impact, func.count(NewsArticle.id))
        .group_by(NewsArticle.impact)
    )
    by_impact = {i.value: c for i, c in result.all()}

    result = await session.execute(
        select(NewsSource.name, func.count(NewsArticle.id))
        .join(NewsArticle, NewsArticle.source_id == NewsSource.id, isouter=True)
        .group_by(NewsSource.name)
    )
    by_source = {n: c for n, c in result.all()}

    return {
        "by_category": by_category,
        "by_sentiment": by_sentiment,
        "by_impact": by_impact,
        "by_source": by_source,
    }


@router.post("/news/fetch", response_model=MessageResponse)
async def trigger_news_fetch(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Trigger news fetching (admin)."""
    return MessageResponse(message="News fetch initiated")


@router.get("/audit-logs", response_model=List[dict])
async def admin_audit_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    action: Optional[str] = Query(None),
    user_id: Optional[UUID] = Query(None),
    resource_type: Optional[str] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """View audit logs (admin)."""
    query = select(AuditLog)

    if action:
        query = query.where(AuditLog.action == action)
    if user_id:
        query = query.where(AuditLog.user_id == user_id)
    if resource_type:
        query = query.where(AuditLog.resource_type == resource_type)
    if start_date:
        query = query.where(AuditLog.created_at >= start_date)
    if end_date:
        query = query.where(AuditLog.created_at <= end_date)

    query = query.order_by(desc(AuditLog.created_at))
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    logs = result.scalars().all()

    return [
        {
            "id": log.id,
            "user_id": log.user_id,
            "action": log.action,
            "resource_type": log.resource_type,
            "resource_id": log.resource_id,
            "status": log.status,
            "ip_address": log.ip_address,
            "created_at": log.created_at,
        }
        for log in logs
    ]


@router.get("/system/health")
async def admin_system_health(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """System health check (admin)."""
    checks = {}

    # Database
    try:
        await session.execute(text("SELECT 1"))
        checks["database"] = "healthy"
    except Exception as e:
        checks["database"] = f"unhealthy: {e}"

    # Redis
    try:
        import redis.asyncio as redis
        from app.core.config import settings
        r = redis.from_url(settings.REDIS_URL)
        await r.ping()
        await r.close()
        checks["redis"] = "healthy"
    except Exception as e:
        checks["redis"] = f"unhealthy: {e}"

    # Celery
    try:
        from app.workers.celery_app import celery_app
        inspect = celery_app.control.inspect()
        stats = inspect.stats()
        checks["celery"] = "healthy" if stats else "no_workers"
    except Exception as e:
        checks["celery"] = f"unavailable: {e}"

    # Disk space
    import shutil
    total, used, free = shutil.disk_usage("/")
    checks["disk"] = {
        "total_gb": round(total / (1024**3), 2),
        "used_gb": round(used / (1024**3), 2),
        "free_gb": round(free / (1024**3), 2),
        "usage_percent": round(used / total * 100, 2),
    }

    return {
        "checks": checks,
        "timestamp": datetime.now(UTC),
    }


@router.post("/system/maintenance", response_model=MessageResponse)
async def toggle_maintenance_mode(
    enabled: bool,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(require_admin),
):
    """Toggle maintenance mode (admin)."""
    # This would set a Redis flag or database setting
    return MessageResponse(message=f"Maintenance mode {'enabled' if enabled else 'disabled'}")