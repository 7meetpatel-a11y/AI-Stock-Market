"""
Health check endpoints.
"""
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text

from app.core.config import settings
from app.core.database import get_async_session, async_engine
from app.schemas.common import HealthCheckResponse

router = APIRouter()


@router.get("", response_model=HealthCheckResponse)
async def health_check():
    """Basic health check."""
    from datetime import datetime

    return HealthCheckResponse(
        status="healthy",
        version=settings.APP_VERSION,
        environment=settings.ENVIRONMENT,
        checks={},
    )


@router.get("/detailed", response_model=HealthCheckResponse)
async def detailed_health_check(
    session: AsyncSession = Depends(get_async_session),
):
    """Detailed health check with dependency verification."""
    from datetime import datetime

    checks = {}

    # Database check
    try:
        await session.execute(text("SELECT 1"))
        checks["database"] = "healthy"
    except Exception as e:
        checks["database"] = f"unhealthy: {str(e)}"

    # Redis check
    try:
        import redis.asyncio as redis
        r = redis.from_url(settings.REDIS_URL)
        await r.ping()
        await r.close()
        checks["redis"] = "healthy"
    except Exception as e:
        checks["redis"] = f"unhealthy: {str(e)}"

    # Celery check (optional)
    try:
        from app.workers.celery_app import celery_app
        inspect = celery_app.control.inspect()
        stats = inspect.stats()
        checks["celery"] = "healthy" if stats else "no_workers"
    except Exception as e:
        checks["celery"] = f"unavailable: {str(e)}"

    # Determine overall status
    unhealthy_count = sum(1 for v in checks.values() if v.startswith("unhealthy"))
    if unhealthy_count == 0:
        overall = "healthy"
    elif unhealthy_count == 1:
        overall = "degraded"
    else:
        overall = "unhealthy"

    return HealthCheckResponse(
        status=overall,
        version=settings.APP_VERSION,
        environment=settings.ENVIRONMENT,
        checks=checks,
    )


@router.get("/ready")
async def readiness_check():
    """Kubernetes readiness probe."""
    return {"status": "ready"}


@router.get("/live")
async def liveness_check():
    """Kubernetes liveness probe."""
    return {"status": "alive"}