"""
Notification delivery service.
Handles in-app, email, push, and Telegram notifications.
"""
from datetime import datetime, UTC
from typing: List, Dict, Optional, Any
import asyncio
import json
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

import httpx
from pywebpush import webpush, WebPushException

from app.core.config import settings
from app.core.logging import get_logger
from app.models.notification import Notification, NotificationType, NotificationChannel, NotificationPriority, UserNotificationPreference
from app.models.user import User, PushSubscription
from app.models.signal import Signal, SignalSubscription

logger = get_logger(__name__)


class NotificationService:
    """Service for delivering notifications through multiple channels."""

    def __init__(self):
        self.http_client = httpx.AsyncClient(timeout=10.0)
        self.templates = self._load_templates()

    def _load_templates(self) -> Dict[str, Dict[str, str]]:
        """Load notification templates."""
        return {
            "signal_generated": {
                "title": "New {signal_type} Signal: {symbol}",
                "message": "{signal_type} signal for {symbol} at {price}. Entry: {entry_zone}, Target: {target}, SL: {stop_loss}. Confidence: {confidence}%",
                "priority": "high",
            },
            "signal_expired": {
                "title": "Signal Expired: {symbol}",
                "message": "Your {signal_type} signal for {symbol} has expired. Outcome: {outcome}.",
                "priority": "medium",
            },
            "stop_loss_hit": {
                "title": "Stop Loss Hit: {symbol}",
                "message": "Stop loss triggered for {symbol} at {price}. Current P&L: {pnl}%.",
                "priority": "critical",
            },
            "target_hit": {
                "title": "Target Hit: {symbol}",
                "message": "Target achieved for {symbol} at {price}. Profit: {pnl}%.",
                "priority": "high",
            },
            "price_alert": {
                "title": "Price Alert: {symbol}",
                "message": "{symbol} reached {price} ({change}%).",
                "priority": "medium",
            },
            "volume_spike": {
                "title": "Volume Spike: {symbol}",
                "message": "Unusual volume detected for {symbol}. Current volume: {volume} ({rel_volume}x avg).",
                "priority": "high",
            },
            "rsi_overbought": {
                "title": "RSI Overbought: {symbol}",
                "message": "{symbol} RSI at {rsi}. Consider caution.",
                "priority": "medium",
            },
            "rsi_oversold": {
                "title": "RSI Oversold: {symbol}",
                "message": "{symbol} RSI at {rsi}. Potential opportunity.",
                "priority": "medium",
            },
            "macd_crossover": {
                "title": "MACD Crossover: {symbol}",
                "message": "{signal_type} MACD crossover detected for {symbol}.",
                "priority": "high",
            },
            "news_alert": {
                "title": "Breaking News: {symbol}",
                "message": "{headline}. Impact: {impact}.",
                "priority": "high",
            },
            "prediction_change": {
                "title": "Prediction Update: {symbol}",
                "message": "Prediction changed to {direction} with {confidence}% confidence.",
                "priority": "medium",
            },
        }

    async def create_notification(
        self,
        user_id: str,
        notification_type: NotificationType,
        title: str,
        message: str,
        data: Optional[Dict] = None,
        instrument_id: Optional[str] = None,
        signal_id: Optional[str] = None,
        news_id: Optional[str] = None,
        priority: NotificationPriority = NotificationPriority.MEDIUM,
        channels: Optional[List[NotificationChannel]] = None,
        scheduled_for: Optional[datetime] = None,
        expires_at: Optional[datetime] = None,
    ) -> Notification:
        """Create a notification record."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        # Get user preferences for default channels
        with SyncSessionLocal() as session:
            prefs = session.query(UserNotificationPreference).filter(
                UserNotificationPreference.user_id == user_id
            ).first()

            if channels is None:
                channels = [NotificationChannel.IN_APP]
                if prefs:
                    if prefs.email_enabled:
                        channels.append(NotificationChannel.EMAIL)
                    if prefs.push_enabled:
                        channels.append(NotificationChannel.PUSH)
                    if prefs.telegram_enabled:
                        channels.append(NotificationChannel.TELEGRAM)

            notification = Notification(
                user_id=user_id,
                type=notification_type,
                priority=priority,
                title=title,
                message=message,
                data=data,
                instrument_id=instrument_id,
                signal_id=signal_id,
                news_id=news_id,
                channels=[c.value for c in channels],
                scheduled_for=scheduled_for,
                expires_at=expires_at,
            )
            session.add(notification)
            session.commit()
            session.refresh(notification)

        return notification

    async def deliver_notification(self, notification: Notification) -> Dict[NotificationChannel, bool]:
        """Deliver notification through all configured channels."""
        results = {}

        for channel_str in notification.channels:
            channel = NotificationChannel(channel_str)
            try:
                if channel == NotificationChannel.IN_APP:
                    results[channel] = True  # Already stored in DB
                elif channel == NotificationChannel.EMAIL:
                    results[channel] = await self._send_email(notification)
                elif channel == NotificationChannel.PUSH:
                    results[channel] = await self._send_push(notification)
                elif channel == NotificationChannel.TELEGRAM:
                    results[channel] = await self._send_telegram(notification)
                else:
                    results[channel] = False
            except Exception as e:
                logger.error("Notification delivery failed", channel=channel, error=str(e))
                results[channel] = False

        # Update notification record
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        with SyncSessionLocal() as session:
            notif = session.query(Notification).filter(Notification.id == notification.id).first()
            if notif:
                notif.delivered_channels = [c.value for c, r in results.items() if r]
                notif.failed_channels = [c.value for c, r in results.items() if not r]
                notif.delivery_attempts += 1
                notif.last_delivery_attempt = datetime.now(UTC)
                session.commit()

        return results

    async def _send_email(self, notification: Notification) -> bool:
        """Send email notification."""
        if not all([settings.SMTP_HOST, settings.SMTP_USER, settings.SMTP_PASSWORD]):
            logger.warning("Email not configured")
            return False

        try:
            # Get user email
            from sqlalchemy.orm import Session
            from app.core.database import SyncSessionLocal

            with SyncSessionLocal() as session:
                user = session.query(User).filter(User.id == notification.user_id).first()
                if not user or not user.email:
                    return False

            msg = MIMEMultipart()
            msg["From"] = settings.EMAIL_FROM
            msg["To"] = user.email
            msg["Subject"] = notification.title

            body = f"""
            <html>
            <body>
                <h2>{notification.title}</h2>
                <p>{notification.message}</p>
                <hr>
                <p><small>Sent at {datetime.now(UTC).strftime('%Y-%m-%d %H:%M:%S')} UTC</small></p>
                <p><small>This is an automated notification from Stock Market Intelligence Platform.</small></p>
            </body>
            </html>
            """
            msg.attach(MIMEText(body, "html"))

            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
                if settings.SMTP_TLS:
                    server.starttls()
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)

            return True
        except Exception as e:
            logger.error("Email send failed", error=str(e))
            return False

    async def _send_push(self, notification: Notification) -> bool:
        """Send web push notification."""
        if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
            logger.warning("VAPID keys not configured")
            return False

        try:
            from sqlalchemy.orm import Session
            from app.core.database import SyncSessionLocal

            with SyncSessionLocal() as session:
                subscriptions = session.query(PushSubscription).filter(
                    PushSubscription.user_id == notification.user_id
                ).all()

            if not subscriptions:
                return False

            payload = json.dumps({
                "title": notification.title,
                "body": notification.message,
                "data": notification.data or {},
                "icon": "/icons/icon-192.png",
                "badge": "/icons/badge-72.png",
            })

            vapid_claims = {
                "sub": f"mailto:{settings.VAPID_CLAIMS_EMAIL or settings.EMAIL_FROM}",
            }

            success = False
            for sub in subscriptions:
                try:
                    webpush(
                        subscription_info={
                            "endpoint": sub.endpoint,
                            "keys": {
                                "p256dh": sub.p256dh_key,
                                "auth": sub.auth_key,
                            },
                        },
                        data=payload,
                        vapid_private_key=settings.VAPID_PRIVATE_KEY,
                        vapid_claims=vapid_claims,
                    )
                    success = True
                except WebPushException as e:
                    logger.warning("Push failed for subscription", endpoint=sub.endpoint, error=str(e))
                    # Remove invalid subscriptions
                    if e.response and e.response.status_code in [404, 410]:
                        with SyncSessionLocal() as session:
                            sub_to_delete = session.query(PushSubscription).filter(
                                PushSubscription.id == sub.id
                            ).first()
                            if sub_to_delete:
                                session.delete(sub_to_delete)
                                session.commit()

            return success
        except Exception as e:
            logger.error("Push send failed", error=str(e))
            return False

    async def _send_telegram(self, notification: Notification) -> bool:
        """Send Telegram notification."""
        if not settings.TELEGRAM_BOT_TOKEN:
            return False

        try:
            from sqlalchemy.orm import Session
            from app.core.database import SyncSessionLocal

            with SyncSessionLocal() as session:
                user = session.query(User).filter(User.id == notification.user_id).first()
                # Would need to store telegram chat_id in user profile
                # For now, return False
                return False
        except Exception as e:
            logger.error("Telegram send failed", error=str(e))
            return False

    async def process_scheduled_notifications(self) -> int:
        """Process and deliver scheduled notifications."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        with SyncSessionLocal() as session:
            notifications = session.query(Notification).filter(
                Notification.scheduled_for.is_not(None),
                Notification.scheduled_for <= datetime.now(UTC),
                Notification.delivered_channels.is_(None),
            ).all()

            count = 0
            for notif in notifications:
                await self.deliver_notification(notif)
                count += 1

            return count

    async def send_signal_notifications(self, signal: Signal) -> int:
        """Send notifications for a new signal to subscribed users."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        with SyncSessionLocal() as session:
            subscriptions = session.query(SignalSubscription).filter(
                SignalSubscription.is_active == True,
                SignalSubscription.min_confidence <= float(signal.confidence),
            ).all()

            if signal.instrument_id:
                subscriptions = [
                    s for s in subscriptions
                    if s.instrument_id is None or s.instrument_id == signal.instrument_id
                ]

            count = 0
            for sub in subscriptions:
                template = self.templates.get("signal_generated", {})
                title = template["title"].format(
                    signal_type=signal.signal_type.value.capitalize(),
                    symbol=signal.instrument.symbol,
                )
                message = template["message"].format(
                    signal_type=signal.signal_type.value.capitalize(),
                    symbol=signal.instrument.symbol,
                    price=signal.current_price,
                    entry_zone=f"{signal.entry_zone_low}-{signal.entry_zone_high}",
                    target=f"{signal.target_zone_low}-{signal.target_zone_high}" if signal.target_zone_low else "N/A",
                    stop_loss=signal.stop_loss,
                    confidence=int(float(signal.confidence) * 100),
                )

                await self.create_notification(
                    user_id=str(sub.user_id),
                    notification_type=NotificationType.SIGNAL_GENERATED,
                    title=title,
                    message=message,
                    data={"signal_id": str(signal.id)},
                    instrument_id=str(signal.instrument_id),
                    signal_id=str(signal.id),
                    priority=NotificationPriority.HIGH,
                )
                count += 1

            return count

    def render_template(
        self,
        template_name: str,
        data: Dict[str, Any],
    ) -> tuple[str, str]:
        """Render notification template."""
        template = self.templates.get(template_name, {})
        title = template.get("title", "Notification").format(**data)
        message = template.get("message", "").format(**data)
        return title, message


# Global instance
notification_service = NotificationService()