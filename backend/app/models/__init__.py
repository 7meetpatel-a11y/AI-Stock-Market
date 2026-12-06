"""
Database models package.
"""
from app.models.user import User, UserRole, UserSession, EmailVerification, PasswordReset
from app.models.market import (
    Instrument,
    InstrumentType,
    MarketData,
    TechnicalIndicator,
    MarketStatus,
)
from app.models.prediction import (
    Prediction,
    PredictionHorizon,
    PredictionDirection,
    ModelPerformance,
)
from app.models.signal import (
    Signal,
    SignalType,
    SignalStatus,
    SignalOutcome,
)
from app.models.news import NewsArticle, NewsSentiment, NewsSource
from app.models.watchlist import Watchlist, WatchlistItem
from app.models.paper_trading import (
    PaperTrade,
    PaperPortfolio,
    TradeType,
    TradeStatus,
)
from app.models.notification import (
    Notification,
    NotificationType,
    NotificationChannel,
    UserNotificationPreference,
)
from app.models.audit import AuditLog

__all__ = [
    # User models
    "User",
    "UserRole",
    "UserSession",
    "EmailVerification",
    "PasswordReset",
    # Market models
    "Instrument",
    "InstrumentType",
    "MarketData",
    "TechnicalIndicator",
    "MarketStatus",
    # Prediction models
    "Prediction",
    "PredictionHorizon",
    "PredictionDirection",
    "ModelPerformance",
    # Signal models
    "Signal",
    "SignalType",
    "SignalStatus",
    "SignalOutcome",
    # News models
    "NewsArticle",
    "NewsSentiment",
    "NewsSource",
    # Watchlist models
    "Watchlist",
    "WatchlistItem",
    # Paper trading models
    "PaperTrade",
    "PaperPortfolio",
    "TradeType",
    "TradeStatus",
    # Notification models
    "Notification",
    "NotificationType",
    "NotificationChannel",
    "UserNotificationPreference",
    # Audit
    "AuditLog",
]