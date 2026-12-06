"""
Pydantic schemas package for API request/response validation.
"""
from app.schemas.user import (
    UserCreate,
    UserUpdate,
    UserResponse,
    UserLogin,
    Token,
    TokenRefresh,
    EmailVerificationRequest,
    PasswordResetRequest,
    PasswordResetConfirm,
)
from app.schemas.market import (
    InstrumentResponse,
    InstrumentSearch,
    MarketDataResponse,
    TechnicalIndicatorResponse,
    MarketStatusResponse,
)
from app.schemas.prediction import (
    PredictionResponse,
    PredictionRequest,
    ModelPerformanceResponse,
)
from app.schemas.signal import (
    SignalResponse,
    SignalCreate,
    SignalSubscriptionCreate,
)
from app.schemas.news import (
    NewsArticleResponse,
    NewsSentimentResponse,
)
from app.schemas.watchlist import (
    WatchlistCreate,
    WatchlistUpdate,
    WatchlistResponse,
    WatchlistItemCreate,
    WatchlistItemResponse,
)
from app.schemas.paper_trading import (
    PaperPortfolioResponse,
    PaperTradeCreate,
    PaperTradeResponse,
    PaperPositionResponse,
)
from app.schemas.notification import (
    NotificationResponse,
    NotificationPreferenceUpdate,
    PushSubscriptionCreate,
)
from app.schemas.common import (
    PaginatedResponse,
    ErrorResponse,
    SuccessResponse,
    HealthCheckResponse,
)

__all__ = [
    # User schemas
    "UserCreate",
    "UserUpdate",
    "UserResponse",
    "UserLogin",
    "Token",
    "TokenRefresh",
    "EmailVerificationRequest",
    "PasswordResetRequest",
    "PasswordResetConfirm",
    # Market schemas
    "InstrumentResponse",
    "InstrumentSearch",
    "MarketDataResponse",
    "TechnicalIndicatorResponse",
    "MarketStatusResponse",
    # Prediction schemas
    "PredictionResponse",
    "PredictionRequest",
    "ModelPerformanceResponse",
    # Signal schemas
    "SignalResponse",
    "SignalCreate",
    "SignalSubscriptionCreate",
    # News schemas
    "NewsArticleResponse",
    "NewsSentimentResponse",
    # Watchlist schemas
    "WatchlistCreate",
    "WatchlistUpdate",
    "WatchlistResponse",
    "WatchlistItemCreate",
    "WatchlistItemResponse",
    # Paper trading schemas
    "PaperPortfolioResponse",
    "PaperTradeCreate",
    "PaperTradeResponse",
    "PaperPositionResponse",
    # Notification schemas
    "NotificationResponse",
    "NotificationPreferenceUpdate",
    "PushSubscriptionCreate",
    # Common schemas
    "PaginatedResponse",
    "ErrorResponse",
    "SuccessResponse",
    "HealthCheckResponse",
]