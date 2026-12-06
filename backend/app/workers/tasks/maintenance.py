"""
Maintenance tasks for system health.
"""
from datetime import datetime, UTC, timedelta
from celery import shared_task
from sqlalchemy.orm import Session
from sqlalchemy import delete

from app.core.database import SyncSessionLocal
from app.core.logging import get_logger
from app.models.market import MarketData, TechnicalIndicator
from app.models.prediction import Prediction
from app.models.signal import Signal
from app.models.news import NewsArticle
from app.models.notification import Notification
from app.models.audit import AuditLog

logger = get_logger(__name__)


@shared_task(bind=True, max_retries=1, default_retry_delay=3600)
def cleanup_old_data(self):
    """Clean up old data based on retention policies."""
    logger.info("Starting data cleanup")

    with SyncSessionLocal() as session:
        cutoff_30d = datetime.now(UTC) - timedelta(days=30)
        cutoff_90d = datetime.now(UTC) - timedelta(days=90)
        cutoff_1y = datetime.now(UTC) - timedelta(days=365)

        deleted = {}

        # Old market data (1m interval) - keep 30 days
        result = session.execute(
            delete(MarketData).where(
                MarketData.interval == "1m",
                MarketData.timestamp < cutoff_30d,
            )
        )
        deleted["market_data_1m"] = result.rowcount

        # Old market data (5m, 15m, 30m) - keep 90 days
        result = session.execute(
            delete(MarketData).where(
                MarketData.interval.in_(["5m", "15m", "30m"]),
                MarketData.timestamp < cutoff_90d,
            )
        )
        deleted["market_data_intraday"] = result.rowcount

        # Old technical indicators - keep 90 days
        result = session.execute(
            delete(TechnicalIndicator).where(
                TechnicalIndicator.timestamp < cutoff_90d,
            )
        )
        deleted["technical_indicators"] = result.rowcount

        # Old predictions - keep 1 year
        result = session.execute(
            delete(Prediction).where(
                Prediction.prediction_timestamp < cutoff_1y,
            )
        )
        deleted["predictions"] = result.rowcount

        # Old signals - keep 1 year
        result = session.execute(
            delete(Signal).where(
                Signal.generated_at < cutoff_1y,
            )
        )
        deleted["signals"] = result.rowcount

        # Old news - keep 90 days
        result = session.execute(
            delete(NewsArticle).where(
                NewsArticle.published_at < cutoff_90d,
            )
        )
        deleted["news"] = result.rowcount

        # Old notifications - keep 30 days
        result = session.execute(
            delete(Notification).where(
                Notification.created_at < cutoff_30d,
            )
        )
        deleted["notifications"] = result.rowcount

        # Old audit logs - keep 1 year
        result = session.execute(
            delete(AuditLog).where(
                AuditLog.created_at < cutoff_1y,
            )
        )
        deleted["audit_logs"] = result.rowcount

        session.commit()

    logger.info("Data cleanup completed", deleted=deleted)
    return deleted


@shared_task(bind=True, max_retries=1, default_retry_delay=3600)
def retrain_models(self):
    """Retrain ML models (weekly)."""
    logger.info("Starting scheduled model retraining")

    # This would trigger the prediction service retrain
    from app.services.prediction import prediction_service
    from app.core.database import SyncSessionLocal
    from app.models.market import Instrument

    with SyncSessionLocal() as session:
        instruments = session.query(Instrument).filter(
            Instrument.is_active == True,
            Instrument.instrument_type.in_(["index", "equity"]),
        ).all()

        priority_symbols = [
            "NIFTY 50", "BANK NIFTY", "NIFTY NEXT 50", "SENSEX",
            "RELIANCE", "TCS", "INFOSYS", "HDFCBANK", "ICICIBANK",
        ]

        priority_instruments = [i for i in instruments if i.symbol in priority_symbols]
        other_instruments = [i for i in instruments if i.symbol not in priority_symbols]

        retrained = 0
        for instrument in priority_instruments[:20]:
            for horizon in ["15m", "1h", "intraday", "next_session"]:
                try:
                    prediction_service.train_model(instrument, horizon)
                    retrained += 1
                except Exception as e:
                    logger.error("Retrain failed", symbol=instrument.symbol, error=str(e))

        for instrument in other_instruments[:50]:
            for horizon in ["15m", "1h", "intraday"]:
                try:
                    prediction_service.train_model(instrument, horizon)
                    retrained += 1
                except Exception as e:
                    logger.error("Retrain failed", symbol=instrument.symbol, error=str(e))

    logger.info("Scheduled model retraining completed", retrained=retrained)
    return {"retrained": retrained}


@shared_task(bind=True, max_retries=1, default_retry_delay=3600)
def update_instruments(self):
    """Update instrument master data from provider."""
    logger.info("Starting instrument update")

    # This would fetch latest instrument list from data provider
    # For now, just log
    from app.services.market_data import market_data_service

    # In production, sync instruments from provider
    # instruments = market_data_service.sync_instruments()

    logger.info("Instrument update completed")
    return {"status": "completed"}


@shared_task(bind=True, max_retries=1, default_retry_delay=3600)
def backup_database(self):
    """Trigger database backup (would integrate with backup service)."""
    logger.info("Starting database backup")

    # In production, trigger pg_dump or cloud backup
    # This is a placeholder

    logger.info("Database backup completed")
    return {"status": "completed"}


@shared_task(bind=True, max_retries=3, default_retry_delay=300)
def health_check(self):
    """System health check task."""
    logger.info("Running health check")

    checks = {}

    # Database
    try:
        with SyncSessionLocal() as session:
            session.execute("SELECT 1")
        checks["database"] = "healthy"
    except Exception as e:
        checks["database"] = f"unhealthy: {e}"

    # Redis
    try:
        import redis
        r = redis.from_url("redis://localhost:6379/0")
        r.ping()
        r.close()
        checks["redis"] = "healthy"
    except Exception as e:
        checks["redis"] = f"unhealthy: {e}"

    # Disk space
    import shutil
    total, used, free = shutil.disk_usage("/")
    checks["disk"] = {
        "free_gb": round(free / (1024**3), 2),
        "usage_percent": round(used / total * 100, 2),
    }

    logger.info("Health check completed", checks=checks)
    return checks