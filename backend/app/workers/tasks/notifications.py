"""
Notification delivery tasks.
"""
from datetime import datetime, UTC
from celery import shared_task
from sqlalchemy.orm import Session

from app.core.database import SyncSessionLocal
from app.core.logging import get_logger
from app.services.notification import notification_service

logger = get_logger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def deliver_pending_notifications(self):
    """Deliver all pending notifications."""
    logger.info("Delivering pending notifications")

    with SyncSessionLocal() as session:
        from app.models.notification import Notification
        from sqlalchemy import select

        # Get undelivered notifications
        result = session.execute(
            select(Notification).where(
                Notification.delivered_channels.is_(None),
                (Notification.scheduled_for.is_(None)) | (Notification.scheduled_for <= datetime.now(UTC)),
                (Notification.expires_at.is_(None)) | (Notification.expires_at > datetime.now(UTC)),
            ).order_by(Notification.created_at).limit(100)
        )
        notifications = result.scalars().all()

        delivered_count = 0
        for notification in notifications:
            try:
                notification_service.deliver_notification(notification)
                delivered_count += 1
            except Exception as e:
                logger.error("Notification delivery failed", notification_id=notification.id, error=str(e))

    logger.info("Pending notifications delivered", count=delivered_count)
    return {"delivered": delivered_count}


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def deliver_scheduled_notifications(self):
    """Deliver scheduled notifications."""
    logger.info("Delivering scheduled notifications")

    count = notification_service.process_scheduled_notifications()

    logger.info("Scheduled notifications delivered", count=count)
    return {"delivered": count}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_price_alert(self, user_id: str, symbol: str, price: float, change_pct: float):
    """Send price alert notification."""
    logger.info("Sending price alert", user_id=user_id, symbol=symbol)

    from app.services.notification import notification_service
    from app.models.notification import NotificationType, NotificationPriority

    title, message = notification_service.render_template("price_alert", {
        "symbol": symbol,
        "price": price,
        "change": f"{change_pct:+.2f}",
    })

    notification_service.create_notification(
        user_id=user_id,
        notification_type=NotificationType.PRICE_ALERT,
        title=title,
        message=message,
        data={"symbol": symbol, "price": price, "change_pct": change_pct},
        priority=NotificationPriority.MEDIUM,
    )

    return {"sent": True}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_volume_alert(self, user_id: str, symbol: str, volume: int, rel_volume: float):
    """Send volume spike alert."""
    logger.info("Sending volume alert", user_id=user_id, symbol=symbol)

    from app.services.notification import notification_service
    from app.models.notification import NotificationType, NotificationPriority

    title, message = notification_service.render_template("volume_spike", {
        "symbol": symbol,
        "volume": f"{volume:,}",
        "rel_volume": f"{rel_volume:.1f}",
    })

    notification_service.create_notification(
        user_id=user_id,
        notification_type=NotificationType.VOLUME_SPIKE,
        title=title,
        message=message,
        data={"symbol": symbol, "volume": volume, "rel_volume": rel_volume},
        priority=NotificationPriority.HIGH,
    )

    return {"sent": True}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_technical_alert(
    self,
    user_id: str,
    symbol: str,
    alert_type: str,
    value: float,
):
    """Send technical indicator alert (RSI, MACD, etc.)."""
    logger.info("Sending technical alert", user_id=user_id, symbol=symbol, type=alert_type)

    from app.services.notification import notification_service
    from app.models.notification import NotificationType, NotificationPriority

    type_map = {
        "rsi_overbought": ("rsi_overbought", "RSI Overbought", NotificationType.RSI_OVERBOUGHT),
        "rsi_oversold": ("rsi_oversold", "RSI Oversold", NotificationType.RSI_OVERSOLD),
        "macd_bullish": ("macd_crossover", "MACD Bullish Crossover", NotificationType.MACD_CROSSOVER),
        "macd_bearish": ("macd_crossover", "MACD Bearish Crossover", NotificationType.MACD_CROSSOVER),
    }

    template_name, title_prefix, notif_type = type_map.get(alert_type, ("price_alert", "Alert", NotificationType.PRICE_ALERT))

    title, message = notification_service.render_template(template_name, {
        "symbol": symbol,
        "rsi": value,
        "signal_type": title_prefix,
    })

    notification_service.create_notification(
        user_id=user_id,
        notification_type=notif_type,
        title=title,
        message=message,
        data={"symbol": symbol, "value": value, "alert_type": alert_type},
        priority=NotificationPriority.MEDIUM,
    )

    return {"sent": True}