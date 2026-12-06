"""
News and sentiment endpoints.
"""
from datetime import datetime, UTC, timedelta
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_, or_
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import get_optional_current_user, get_current_active_user
from app.models.news import NewsArticle, NewsCategory, NewsSentiment, NewsImpact, NewsSource, NewsSentimentAnalysis
from app.models.market import Instrument
from app.models.user import User
from app.schemas.news import (
    NewsArticleResponse,
    NewsArticleListResponse,
    NewsSentimentResponse,
    NewsFilter,
    NewsSourceResponse,
)

router = APIRouter()


@router.get("", response_model=NewsArticleListResponse)
async def list_news(
    category: Optional[NewsCategory] = Query(None),
    sentiment: Optional[NewsSentiment] = Query(None),
    impact: Optional[NewsImpact] = Query(None),
    symbol: Optional[str] = Query(None),
    source_id: Optional[UUID] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """List news articles with filters."""
    query = select(NewsArticle).where(NewsArticle.is_duplicate == False)

    if category:
        query = query.where(NewsArticle.category == category)
    if sentiment:
        query = query.where(NewsArticle.sentiment == sentiment)
    if impact:
        query = query.where(NewsArticle.impact == impact)
    if symbol:
        query = query.where(NewsArticle.primary_symbol == symbol.upper())
    if source_id:
        query = query.where(NewsArticle.source_id == source_id)
    if start_date:
        query = query.where(NewsArticle.published_at >= start_date)
    if end_date:
        query = query.where(NewsArticle.published_at <= end_date)

    # Free users see last 7 days only
    if current_user and current_user.role in ["premium", "admin", "super_admin"]:
        pass
    else:
        cutoff = datetime.now(UTC) - timedelta(days=7)
        query = query.where(NewsArticle.published_at >= cutoff)

    # Count total
    count_query = select(func.count()).select_from(query.subquery())
    total = await session.scalar(count_query) or 0

    # Paginate
    query = query.order_by(desc(NewsArticle.published_at))
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    articles = result.scalars().all()

    return NewsArticleListResponse(
        articles=articles,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.get("/latest", response_model=List[NewsArticleResponse])
async def get_latest_news(
    limit: int = Query(10, ge=1, le=50),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get latest news articles."""
    query = select(NewsArticle).where(NewsArticle.is_duplicate == False)

    if current_user and current_user.role in ["premium", "admin", "super_admin"]:
        pass
    else:
        cutoff = datetime.now(UTC) - timedelta(days=1)
        query = query.where(NewsArticle.published_at >= cutoff)

    query = query.order_by(desc(NewsArticle.published_at)).limit(limit)
    result = await session.execute(query)
    return result.scalars().all()


@router.get("/breaking", response_model=List[NewsArticleResponse])
async def get_breaking_news(
    limit: int = Query(5, ge=1, le=20),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get breaking/high-impact news."""
    query = select(NewsArticle).where(
        NewsArticle.is_duplicate == False,
        NewsArticle.impact.in_([NewsImpact.HIGH, NewsImpact.CRITICAL]),
    )

    if current_user and current_user.role in ["premium", "admin", "super_admin"]:
        pass
    else:
        cutoff = datetime.now(UTC) - timedelta(hours=6)
        query = query.where(NewsArticle.published_at >= cutoff)

    query = query.order_by(desc(NewsArticle.published_at)).limit(limit)
    result = await session.execute(query)
    return result.scalars().all()


@router.get("/{article_id}", response_model=NewsArticleResponse)
async def get_news_article(
    article_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get news article by ID."""
    result = await session.execute(
        select(NewsArticle).where(NewsArticle.id == article_id)
    )
    article = result.scalar_one_or_none()
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    return article


@router.get("/symbol/{symbol}", response_model=NewsArticleListResponse)
async def get_news_for_symbol(
    symbol: str,
    days: int = Query(7, ge=1, le=90),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get news for a specific symbol."""
    start_date = datetime.now(UTC) - timedelta(days=days)

    query = select(NewsArticle).where(
        NewsArticle.is_duplicate == False,
        NewsArticle.primary_symbol == symbol.upper(),
        NewsArticle.published_at >= start_date,
    )

    count_query = select(func.count()).select_from(query.subquery())
    total = await session.scalar(count_query) or 0

    query = query.order_by(desc(NewsArticle.published_at))
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    articles = result.scalars().all()

    return NewsArticleListResponse(
        articles=articles,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.get("/sentiment/{symbol}", response_model=NewsSentimentResponse)
async def get_news_sentiment(
    symbol: str,
    interval: str = Query("1d", pattern="^(1h|4h|1d|1w)$"),
    days: int = Query(7, ge=1, le=90),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Get aggregated news sentiment for a symbol."""
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    period_end = datetime.now(UTC)
    period_start = period_end - timedelta(days=days)

    result = await session.execute(
        select(NewsSentimentAnalysis).where(
            NewsSentimentAnalysis.instrument_id == instrument.id,
            NewsSentimentAnalysis.interval == interval,
            NewsSentimentAnalysis.period_start >= period_start,
            NewsSentimentAnalysis.period_end <= period_end,
        ).order_by(NewsSentimentAnalysis.period_start)
    )
    analyses = result.scalars().all()

    if not analyses:
        # Compute on-the-fly from articles
        result = await session.execute(
            select(NewsArticle).where(
                NewsArticle.primary_symbol == symbol.upper(),
                NewsArticle.published_at >= period_start,
                NewsArticle.published_at <= period_end,
                NewsArticle.is_duplicate == False,
            )
        )
        articles = result.scalars().all()

        if not articles:
            raise HTTPException(status_code=404, detail="No news data available")

        total = len(articles)
        positive = sum(1 for a in articles if a.sentiment == NewsSentiment.POSITIVE)
        negative = sum(1 for a in articles if a.sentiment == NewsSentiment.NEGATIVE)
        neutral = sum(1 for a in articles if a.sentiment == NewsSentiment.NEUTRAL)

        avg_sentiment = sum(
            float(a.sentiment_score or 0) for a in articles
        ) / total if total > 0 else 0

        high_impact = sum(1 for a in articles if a.impact in [NewsImpact.HIGH, NewsImpact.CRITICAL])
        avg_impact = sum(
            float(a.impact_score or 0) for a in articles
        ) / total if total > 0 else 0

        # Top categories
        cat_counts = {}
        for a in articles:
            cat_counts[a.category.value] = cat_counts.get(a.category.value, 0) + 1
        top_cats = sorted(cat_counts.items(), key=lambda x: x[1], reverse=True)[:5]

        return NewsSentimentResponse(
            instrument_id=instrument.id,
            instrument_symbol=instrument.symbol,
            period_start=period_start,
            period_end=period_end,
            interval=interval,
            total_articles=total,
            positive_count=positive,
            negative_count=negative,
            neutral_count=neutral,
            avg_sentiment_score=avg_sentiment,
            weighted_sentiment_score=avg_sentiment,
            high_impact_count=high_impact,
            avg_impact_score=avg_impact,
            top_categories=[{"category": c, "count": n} for c, n in top_cats],
            top_articles=sorted(articles, key=lambda a: float(a.impact_score or 0), reverse=True)[:5],
        )

    # Use latest analysis
    latest = analyses[-1]
    return NewsSentimentResponse(
        instrument_id=instrument.id,
        instrument_symbol=instrument.symbol,
        period_start=latest.period_start,
        period_end=latest.period_end,
        interval=latest.interval,
        total_articles=latest.total_articles,
        positive_count=latest.positive_count,
        negative_count=latest.negative_count,
        neutral_count=latest.neutral_count,
        avg_sentiment_score=latest.avg_sentiment_score,
        weighted_sentiment_score=latest.weighted_sentiment_score,
        high_impact_count=latest.high_impact_count,
        avg_impact_score=latest.avg_impact_score,
        top_categories=latest.top_categories,
    )


@router.get("/sources", response_model=List[NewsSourceResponse])
async def list_news_sources(
    session: AsyncSession = Depends(get_async_session),
):
    """List configured news sources."""
    result = await session.execute(
        select(NewsSource).where(NewsSource.is_active == True).order_by(NewsSource.priority.desc())
    )
    return result.scalars().all()


@router.get("/categories/stats")
async def get_category_stats(
    days: int = Query(7, ge=1, le=90),
    session: AsyncSession = Depends(get_async_session),
):
    """Get article count by category."""
    start_date = datetime.now(UTC) - timedelta(days=days)

    result = await session.execute(
        select(NewsArticle.category, func.count(NewsArticle.id))
        .where(
            NewsArticle.published_at >= start_date,
            NewsArticle.is_duplicate == False,
        )
        .group_by(NewsArticle.category)
    )
    stats = {cat.value: count for cat, count in result.all()}

    return {"period_days": days, "categories": stats}