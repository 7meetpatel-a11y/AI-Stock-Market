"""
Main FastAPI application entry point.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.openapi.docs import get_swagger_ui_html, get_redoc_html
from fastapi.openapi.utils import get_openapi
import structlog

from app.core.config import settings
from app.core.database import init_db_async, close_db_connections
from app.core.logging import get_logger
from app.core.exceptions import (
    AppException,
    http_exception_handler,
)
from app.api.v1.router import api_router

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager."""
    # Startup
    logger.info("Starting application", version=settings.APP_VERSION, environment=settings.ENVIRONMENT)

    try:
        await init_db_async()
        logger.info("Database initialized")
    except Exception as e:
        logger.error("Failed to initialize database", error=str(e))
        raise

    # Initialize other services here (Redis, Celery, etc.)

    yield

    # Shutdown
    logger.info("Shutting down application")
    await close_db_connections()
    logger.info("Database connections closed")


def create_app() -> FastAPI:
    """Create and configure FastAPI application."""
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="AI-Powered Indian Stock Market Prediction & Intelligence Platform API",
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        openapi_url=None if settings.is_production else "/openapi.json",
        lifespan=lifespan,
    )

    # Middleware
    app.add_middleware(GZipMiddleware, minimum_size=1000)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=settings.CORS_ALLOW_CREDENTIALS,
        allow_methods=settings.CORS_ALLOW_METHODS,
        allow_headers=settings.CORS_ALLOW_HEADERS,
        expose_headers=["X-Total-Count", "X-Page-Count"],
    )

    # Custom middleware for request logging
    @app.middleware("http")
    async def log_requests(request: Request, call_next):
        start_time = datetime.utcnow()
        response = await call_next(request)
        duration = (datetime.utcnow() - start_time).total_seconds()

        logger.info(
            "HTTP request",
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=round(duration * 1000, 2),
            client_ip=request.client.host if request.client else None,
        )
        return response

    # Exception handlers
    @app.exception_handler(AppException)
    async def app_exception_handler(request: Request, exc: AppException):
        return JSONResponse(
            status_code=exc.status_code,
            content=http_exception_handler(exc).detail,
        )

    # Health check endpoint (always available)
    @app.get("/health", tags=["Health"])
    async def health_check():
        from app.schemas.common import HealthCheckResponse
        from datetime import datetime

        # Check database connectivity
        db_status = "unknown"
        try:
            from app.core.database import async_engine
            from sqlalchemy import text
            async with async_engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            db_status = "healthy"
        except Exception:
            db_status = "unhealthy"

        # Check Redis connectivity
        redis_status = "unknown"
        try:
            import redis.asyncio as redis
            r = redis.from_url(settings.REDIS_URL)
            await r.ping()
            await r.close()
            redis_status = "healthy"
        except Exception:
            redis_status = "unhealthy"

        overall_status = "healthy"
        if db_status == "unhealthy" or redis_status == "unhealthy":
            overall_status = "degraded" if db_status == "healthy" else "unhealthy"

        return HealthCheckResponse(
            status=overall_status,
            version=settings.APP_VERSION,
            environment=settings.ENVIRONMENT,
            checks={
                "database": db_status,
                "redis": redis_status,
            },
        )

    # API routes
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    # Custom docs endpoints (if disabled in production)
    if settings.is_production:
        @app.get("/docs", include_in_schema=False)
        async def custom_swagger_ui():
            return get_swagger_ui_html(
                openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
                title=f"{settings.APP_NAME} - API Documentation",
            )

        @app.get("/redoc", include_in_schema=False)
        async def custom_redoc():
            return get_redoc_html(
                openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
                title=f"{settings.APP_NAME} - API Documentation",
            )

    return app


# Create app instance
app = create_app()


if __name__ == "__main__":
    import uvicorn
    from datetime import datetime

    uvicorn.run(
        "app.main:app",
        host=settings.HOST,
        port=settings.PORT,
        workers=settings.WORKERS if not settings.DEBUG else 1,
        reload=settings.DEBUG,
        log_config=None,  # Use structlog instead
    )


# Import at the end to avoid circular imports
from datetime import datetime