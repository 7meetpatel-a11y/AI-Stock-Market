"""
Signal generation and management tasks.
"""
from datetime import datetime, UTC, timedelta
from celery import shared_task
from sqlalchemy.orm import Session

from app.core.database import SyncSessionLocal
from app.core.logging import get_logger
from app.models.signal import Signal, SignalStatus, SignalSubscription
from app.models.prediction import Prediction, PredictionHorizon, PredictionDirection
from app.models.market import Instrument
from app.services.signal import signal_service
from app.services.notification import notification_service

logger = get_logger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def generate_signals(self):
    """Generate trading signals from predictions and technical analysis."""
    logger.info("Starting signal generation")

    with SyncSessionLocal() as session:
        # Get active predictions from last 5 minutes
        cutoff = datetime.now(UTC) - timedelta(minutes=5)
        predictions = session.query(Prediction).filter(
            Prediction.prediction_timestamp >= cutoff,
            Prediction.is_expired == False,
            Prediction.confidence >= 0.55,
        ).all()

        generated_count = 0
        notified_count = 0

        for pred in predictions:
            try:
                # Check if signal already exists for this prediction
                existing = session.query(Signal).filter(
                    Signal.metadata.contains({"prediction_id": str(pred.id)})
                ).first()

                if existing:
                    continue

                # Generate signal from prediction
                signals = signal_service.generate_signals_from_predictions(
                    pred.instrument,
                    [pred],
                )

                for signal in signals:
                    session.add(signal)
                    generated_count += 1

                    # Send notifications to subscribers
                    notified = send_signal_notifications.delay(str(signal.id))
                    notified_count += 1

            except Exception as e:
                logger.error("Signal generation failed", prediction_id=pred.id, error=str(e))

        # Also generate technical signals for active instruments
        instruments = session.query(Instrument).filter(
            Instrument.is_active == True
        ).all()

        for instrument in instruments[:100]:  # Limit to avoid overload
            try:
                # Get latest technical indicators
                from app.models.market import TechnicalIndicator
                latest_indicators = session.query(TechnicalIndicator).filter(
                    TechnicalIndicator.instrument_id == instrument.id,
                    TechnicalIndicator.interval == "5m",
                ).order_by(TechnicalIndicator.timestamp.desc()).first()

                if latest_indicators:
                    indicators = {
                        "rsi": latest_indicators.rsi,
                        "macd": latest_indicators.macd,
                        "macd_signal": latest_indicators.macd_signal,
                        "close": latest_indicators.close if hasattr(latest_indicators, 'close') else None,
                        "ema_9": latest_indicators.ema_9,
                        "ema_20": latest_indicators.ema_20,
                        "bb_upper": latest_indicators.bb_upper,
                        "bb_lower": latest_indicators.bb_lower,
                    }

                    tech_signals = signal_service.generate_technical_signals(instrument, indicators)
                    for signal in tech_signals:
                        session.add(signal)
                        generated_count += 1

            except Exception as e:
                logger.error("Technical signal failed", symbol=instrument.symbol, error=str(e))

        session.commit()

    logger.info("Signal generation completed", generated=generated_count, notifications=notified_count)
    return {"generated": generated_count, "notifications_queued": notified_count}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def check_signal_expirations(self):
    """Check and expire old signals."""
    logger.info("Checking signal expirations")

    count = signal_service.check_signal_expirations()

    logger.info("Signal expiration check completed", expired=count)
    return {"expired": count}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def check_signal_outcomes(self):
    """Check outcomes for expired signals."""
    logger.info("Checking signal outcomes")

    count = signal_service.check_signal_outcomes()

    logger.info("Signal outcome check completed", evaluated=count)
    return {"evaluated": count}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_signal_notifications(self, signal_id: str):
    """Send notifications for a signal to subscribed users."""
    logger.info("Sending signal notifications", signal_id=signal_id)

    with SyncSessionLocal() as session:
        from app.models.signal import Signal
        signal = session.query(Signal).filter(Signal.id == signal_id).first()

        if not signal:
            logger.warning("Signal not found", signal_id=signal_id)
            return {"sent": 0}

        count = signal_service.get_subscription_matches(signal)

        # Create notifications for each subscriber
        notification_count = 0
        for sub in count:
            try:
                # Use notification service template
                title, message = notification_service.render_template("signal_generated", {
                    "signal_type": signal.signal_type.value.capitalize(),
                    "symbol": signal.instrument.symbol,
                    "price": signal.current_price,
                    "entry_zone": f"{signal.entry_zone_low}-{signal.entry_zone_high}",
                    "target": f"{signal.target_zone_low}-{signal.target_zone_high}" if signal.target_zone_low else "N/A",
                    "stop_loss": signal.stop_loss,
                    "confidence": int(float(signal.confidence) * 100),
                })

                notification_service.create_notification(
                    user_id=str(sub.user_id),
                    notification_type="signal_generated",
                    title=title,
                    message=message,
                    data={"signal_id": str(signal.id)},
                    instrument_id=str(signal.instrument_id),
                    signal_id=str(signal.id),
                    priority="high",
                )
                notification_count += 1

            except Exception as e:
                logger.error("Notification creation failed", user_id=sub.user_id, error=str(e))

    logger.info("Signal notifications sent", signal_id=signal_id, count=notification_count)
    return {"sent": notification_count}