"""
News fetching and processing tasks.
"""
from datetime import datetime, UTC
from celery import shared_task
from sqlalchemy.orm import Session

from app.core.database import SyncSessionLocal
from app.core.logging import get_logger
from app.services.news import news_service

logger = get_logger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def fetch_news(self):
    """Fetch news from all configured sources."""
    logger.info("Starting news fetch")

    try:
        articles = news_service.fetch_all_news()
        logger.info("Fetched articles", count=len(articles))

        if articles:
            with SyncSessionLocal() as session:
                processed = news_service.process_articles(articles, session)
                logger.info("Processed articles", count=len(processed))

        return {"fetched": len(articles)}

    except Exception as e:
        logger.error("News fetch failed", error=str(e))
        raise


@shared_task(bind=True, max_retries=1, default_retry_delay=3600)
def update_sentiment_analysis(self):
    """Update aggregated sentiment analysis for all instruments."""
    logger.info("Starting sentiment analysis update")

    with SyncSessionLocal() as session:
        news_service.update_sentiment_analysis(session)

    logger.info("Sentiment analysis update completed")
    return {"status": "completed"}


@shared_task(bind=True, max_retries=3, default_retry_delay=300)
def process_breaking_news(self):
    """Process high-impact breaking news and generate alerts."""
    logger.info("Processing breaking news")

    with SyncSessionLocal() as session:
        from app.models.news import NewsArticle, NewsImpact, NewsCategory
        from sqlalchemy import select

        # Get recent high-impact news
        cutoff = datetime.now(UTC) - timedelta(minutes=30)
        result = session.execute(
            select(NewsArticle).where(
                NewsArticle.published_at >= cutoff,
                NewsArticle.impact.in_([NewsImpact.HIGH, NewsImpact.CRITICAL]),
                NewsArticle.is_duplicate == False,
            ).order_by(NewsArticle.published_at.desc())
        )
        articles = result.scalars().all()

        alert_count = 0
        for article in articles:
            if article.primary_symbol:
                # Create news alert notification
                from app.services.notification import notification_service
                from app.models.notification import NotificationType, NotificationPriority

                title = f"Breaking: {article.title[:80]}"
                message = f"{article.summary[:200]}... Impact: {article.impact.value}"

                notification_service.create_notification(
                    user_id=None,  # Would broadcast to relevant subscribers
                    notification_type=NotificationType.NEWS_ALERT,
                    title=title,
                    message=message,
                    data={"news_id": str(article.id), "symbol": article.primary_symbol},
                    instrument_id=None,  # Would lookup instrument
                    news_id=str(article.id),
                    priority=NotificationPriority.HIGH,
                )
                alert_count += 1

    logger.info("Breaking news processing completed", alerts=alert_count)
    return {"alerts": alert_count}


from datetime import timedelta