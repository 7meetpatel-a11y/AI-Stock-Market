"""
API v1 router with all endpoints.
"""
from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth,
    users,
    market,
    predictions,
    signals,
    news,
    watchlists,
    paper_trading,
    notifications,
    admin,
    health,
)

api_router = APIRouter()

# Public endpoints (no auth required)
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(health.router, prefix="/health", tags=["Health"])

# Protected endpoints (auth required)
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(market.router, prefix="/market", tags=["Market Data"])
api_router.include_router(predictions.router, prefix="/predictions", tags=["Predictions"])
api_router.include_router(signals.router, prefix="/signals", tags=["Signals"])
api_router.include_router(news.router, prefix="/news", tags=["News & Sentiment"])
api_router.include_router(watchlists.router, prefix="/watchlists", tags=["Watchlists"])
api_router.include_router(paper_trading.router, prefix="/paper-trading", tags=["Paper Trading"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["Notifications"])

# Admin endpoints
api_router.include_router(admin.router, prefix="/admin", tags=["Admin"])