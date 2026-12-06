"""
News Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List, Dict, Any
from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID


class NewsSourceResponse(BaseModel):
    """News source response."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    display_name: str
    base_url: str
    is_active: bool
    priority: int
    categories: Optional[List[str]] = None


class NewsArticleBase(BaseModel):
    """Base news article schema."""

    model_config = ConfigDict(from_attributes=True)

    title: str
    summary: Optional[str] = None
    url: str
    source_name: str
    published_at: datetime
    category: str
    sentiment: str
    sentiment_score: Optional[Decimal] = None
    impact: str
    impact_score: Optional[Decimal] = None
    primary_symbol: Optional[str] = None
    related_symbols: Optional[List[str]] = None


class NewsArticleResponse(NewsArticleBase):
    """News article response schema."""

    id: UUID
    content: Optional[str] = None
    author: Optional[str] = None
    fetched_at: datetime
    tags: Optional[List[str]] = None
    explanation: Optional[str] = None
    key_points: Optional[List[str]] = None
    entities: Optional[List[str]] = None
    language: str
    is_duplicate: bool
    is_processed: bool
    created_at: datetime


class NewsArticleListResponse(BaseModel):
    """Paginated news article list."""

    model_config = ConfigDict(from_attributes=True)

    articles: List[NewsArticleResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class NewsSentimentResponse(BaseModel):
    """News sentiment analysis response."""

    model_config = ConfigDict(from_attributes=True)

    instrument_id: Optional[UUID] = None
    instrument_symbol: Optional[str] = None
    period_start: datetime
    period_end: datetime
    interval: str

    total_articles: int
    positive_count: int
    negative_count: int
    neutral_count: int

    avg_sentiment_score: Optional[Decimal] = None
    weighted_sentiment_score: Optional[Decimal] = None

    high_impact_count: int
    avg_impact_score: Optional[Decimal] = None

    top_categories: Optional[List[Dict[str, Any]]] = None
    top_articles: Optional[List[NewsArticleResponse]] = None


class NewsFilter(BaseModel):
    """News filter parameters."""

    category: Optional[str] = None
    sentiment: Optional[str] = None
    impact: Optional[str] = None
    symbol: Optional[str] = None
    source_id: Optional[UUID] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class NewsImpactAlert(BaseModel):
    """High-impact news alert."""

    model_config = ConfigDict(from_attributes=True)

    article: NewsArticleResponse
    affected_symbols: List[str]
    estimated_impact: str
    alert_type: str  # breaking, earnings, policy, etc.