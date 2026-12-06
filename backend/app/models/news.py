"""
News and sentiment analysis models.
"""
import enum
from datetime import datetime, UTC
from typing import Optional, List
from decimal import Decimal
from sqlalchemy import (
    String,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    UniqueConstraint,
    Text,
    Integer,
    Numeric,
    JSON,
    desc,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import uuid

from app.core.database import Base
from app.models.market import Instrument


class NewsSentiment(str, enum.Enum):
    """News sentiment classification."""
    POSITIVE = "positive"
    NEGATIVE = "negative"
    NEUTRAL = "neutral"


class NewsImpact(str, enum.Enum):
    """Estimated market impact."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class NewsCategory(str, enum.Enum):
    """News categories."""
    RBI = "rbi"
    SEBI = "sebi"
    BUDGET = "budget"
    INFLATION = "inflation"
    GDP = "gdp"
    INTEREST_RATES = "interest_rates"
    GOVERNMENT_POLICY = "government_policy"
    CORPORATE_EARNINGS = "corporate_earnings"
    COMPANY_ANNOUNCEMENT = "company_announcement"
    MERGERS_ACQUISITIONS = "mergers_acquisitions"
    FII_DII_ACTIVITY = "fii_dii_activity"
    CRUDE_OIL = "crude_oil"
    GOLD = "gold"
    US_FED = "us_fed"
    GLOBAL_MARKETS = "global_markets"
    GEOPOLITICAL = "geopolitical"
    BANKING = "banking"
    IT = "it"
    AUTOMOBILE = "automobile"
    PHARMA = "pharma"
    GENERAL = "general"


class NewsSource(Base):
    """News source configuration."""

    __tablename__ = "news_sources"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    base_url: Mapped[str] = mapped_column(String(500), nullable=False)
    api_endpoint: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    api_key_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    rate_limit_per_minute: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    priority: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # Higher = more priority
    categories: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # List of categories this source covers
    metadata_json: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )


class NewsArticle(Base):
    """News article with sentiment analysis."""

    __tablename__ = "news_articles"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("news_sources.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    external_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)  # Source's article ID
    url: Mapped[str] = mapped_column(String(1000), nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    author: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Categorization
    category: Mapped[NewsCategory] = mapped_column(
        Enum(NewsCategory),
        default=NewsCategory.GENERAL,
        nullable=False,
        index=True,
    )
    tags: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # List of tags

    # Related instruments
    related_symbols: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # List of symbols
    primary_symbol: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)

    # Sentiment analysis
    sentiment: Mapped[NewsSentiment] = mapped_column(
        Enum(NewsSentiment),
        default=NewsSentiment.NEUTRAL,
        nullable=False,
        index=True,
    )
    sentiment_score: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)  # -1 to 1
    impact: Mapped[NewsImpact] = mapped_column(
        Enum(NewsImpact),
        default=NewsImpact.LOW,
        nullable=False,
        index=True,
    )
    impact_score: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)  # 0 to 1

    # Analysis
    explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    key_points: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # List of key points
    entities: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)  # Named entities

    # Metadata
    language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    is_duplicate: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    duplicate_of_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("news_articles.id"),
        nullable=True,
    )
    is_processed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    source: Mapped[Optional["NewsSource"]] = relationship("NewsSource")

    __table_args__ = (
        UniqueConstraint("source_id", "external_id", name="uq_news_article_source_external"),
        UniqueConstraint("url", name="uq_news_article_url"),
        Index("ix_news_articles_published_sentiment", desc("published_at"), "sentiment"),
        Index("ix_news_articles_symbol_published", "primary_symbol", desc("published_at")),
        Index("ix_news_articles_category_published", "category", desc("published_at")),
        Index("ix_news_articles_impact_published", "impact", desc("published_at")),
    )


class NewsSentimentAnalysis(Base):
    """Aggregated sentiment analysis for instruments."""

    __tablename__ = "news_sentiment_analysis"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    instrument_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("instruments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    interval: Mapped[str] = mapped_column(String(20), nullable=False)  # 1h, 4h, 1d, 1w

    # Article counts
    total_articles: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    positive_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    negative_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    neutral_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Sentiment scores
    avg_sentiment_score: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)
    weighted_sentiment_score: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)  # Weighted by impact

    # Impact
    high_impact_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avg_impact_score: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4), nullable=True)

    # Top categories
    top_categories: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint(
            "instrument_id",
            "period_start",
            "period_end",
            "interval",
            name="uq_news_sentiment_analysis_unique",
        ),
        Index("ix_news_sentiment_analysis_instrument_period", "instrument_id", "period_start"),
    )