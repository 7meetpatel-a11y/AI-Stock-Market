"""
Prediction generation tasks.
"""
from datetime import datetime, UTC
from typing import List, Optional
from celery import shared_task
from sqlalchemy.orm import Session

from app.core.database import SyncSessionLocal
from app.core.logging import get_logger
from app.models.market import Instrument
from app.models.prediction import Prediction, PredictionHorizon, PredictionDirection, ModelType
from app.services.prediction import prediction_service

logger = get_logger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def generate_predictions(self, horizon: str = "15m"):
    """Generate predictions for all active instruments for a given horizon."""
    logger.info("Starting prediction generation", horizon=horizon)

    try:
        horizon_enum = PredictionHorizon(horizon)
    except ValueError:
        logger.error("Invalid horizon", horizon=horizon)
        return {"error": "Invalid horizon"}

    with SyncSessionLocal() as session:
        instruments = session.query(Instrument).filter(
            Instrument.is_active == True
        ).all()

        generated_count = 0
        error_count = 0

        for instrument in instruments:
            try:
                # Check if we already have a recent prediction
                existing = session.query(Prediction).filter(
                    Prediction.instrument_id == instrument.id,
                    Prediction.horizon == horizon_enum,
                    Prediction.is_expired == False,
                ).order_by(Prediction.prediction_timestamp.desc()).first()

                # Skip if prediction is less than 1 minute old
                if existing and (datetime.now(UTC) - existing.prediction_timestamp).seconds < 60:
                    continue

                # Generate prediction
                pred_result = prediction_service.predict(instrument, horizon_enum)

                if not pred_result:
                    continue

                # Calculate expiration
                horizon_minutes = {
                    PredictionHorizon.MIN_5: 5,
                    PredictionHorizon.MIN_15: 15,
                    PredictionHorizon.MIN_30: 30,
                    PredictionHorizon.HOUR_1: 60,
                    PredictionHorizon.INTRADAY: 390,
                    PredictionHorizon.NEXT_SESSION: 450,
                }
                expires_at = datetime.now(UTC) + timedelta(minutes=horizon_minutes.get(horizon_enum, 15))

                # Create prediction record
                prediction = Prediction(
                    instrument_id=instrument.id,
                    horizon=horizon_enum,
                    prediction_timestamp=datetime.now(UTC),
                    current_price=instrument.current_price if hasattr(instrument, 'current_price') else Decimal("0"),
                    direction=pred_result["direction"],
                    bullish_probability=pred_result["bullish_probability"],
                    bearish_probability=pred_result["bearish_probability"],
                    sideways_probability=pred_result["sideways_probability"],
                    confidence=pred_result["confidence"],
                    model_type=pred_result["model_type"],
                    model_version=pred_result["model_version"],
                    expires_at=expires_at,
                )
                session.add(prediction)
                generated_count += 1

            except Exception as e:
                logger.error("Prediction failed", symbol=instrument.symbol, error=str(e))
                error_count += 1

        session.commit()

    logger.info("Prediction generation completed", horizon=horizon, generated=generated_count, errors=error_count)
    return {"generated": generated_count, "errors": error_count}


@shared_task(bind=True, max_retries=1, default_retry_delay=3600)
def retrain_models(self):
    """Retrain all models (run weekly)."""
    logger.info("Starting model retraining")

    with SyncSessionLocal() as session:
        instruments = session.query(Instrument).filter(
            Instrument.is_active == True,
            Instrument.instrument_type.in_(["index", "equity"]),
        ).all()

        # Focus on major instruments for retraining
        priority_symbols = [
            "NIFTY 50", "BANK NIFTY", "NIFTY NEXT 50", "SENSEX",
            "RELIANCE", "TCS", "INFOSYS", "HDFCBANK", "ICICIBANK",
        ]

        priority_instruments = [i for i in instruments if i.symbol in priority_symbols]
        other_instruments = [i for i in instruments if i.symbol not in priority_symbols]

        # Retrain priority instruments first
        for instrument in priority_instruments[:20]:
            for horizon in PredictionHorizon:
                try:
                    prediction_service.train_model(instrument, horizon)
                except Exception as e:
                    logger.error("Retrain failed", symbol=instrument.symbol, horizon=horizon.value, error=str(e))

        # Retrain others
        for instrument in other_instruments[:50]:
            for horizon in [PredictionHorizon.MIN_15, PredictionHorizon.HOUR_1, PredictionHorizon.INTRADAY]:
                try:
                    prediction_service.train_model(instrument, horizon)
                except Exception as e:
                    logger.error("Retrain failed", symbol=instrument.symbol, horizon=horizon.value, error=str(e))

    logger.info("Model retraining completed")
    return {"status": "completed"}


@shared_task(bind=True, max_retries=3, default_retry_delay=300)
def evaluate_predictions(self):
    """Evaluate expired predictions and update outcomes."""
    logger.info("Starting prediction evaluation")

    with SyncSessionLocal() as session:
        # Get expired predictions without outcomes
        expired = session.query(Prediction).filter(
            Prediction.is_expired == True,
            Prediction.outcome_correct.is_(None),
        ).all()

        evaluated_count = 0

        for pred in expired:
            try:
                # Get actual price at expiration
                from app.services.market_data import market_data_service
                market_data = market_data_service.get_historical_data(
                    pred.instrument.symbol,
                    pred.instrument.exchange.value,
                    "1m",
                    pred.expires_at - timedelta(minutes=5),
                    pred.expires_at + timedelta(minutes=5),
                )

                if not market_data:
                    continue

                actual_price = Decimal(str(market_data[-1]["close"]))
                pred.actual_price_at_expiry = actual_price

                # Determine actual direction
                price_change = (actual_price - pred.current_price) / pred.current_price
                threshold = Decimal("0.005")  # 0.5%

                if price_change > threshold:
                    actual_direction = PredictionDirection.BULLISH
                elif price_change < -threshold:
                    actual_direction = PredictionDirection.BEARISH
                else:
                    actual_direction = PredictionDirection.SIDEWAYS

                pred.actual_direction = actual_direction
                pred.outcome_correct = (pred.direction == actual_direction)
                pred.profit_loss_pct = price_change * 100

                evaluated_count += 1

            except Exception as e:
                logger.error("Evaluation failed", prediction_id=pred.id, error=str(e))

        session.commit()

    logger.info("Prediction evaluation completed", evaluated=evaluated_count)
    return {"evaluated": evaluated_count}


# Need timedelta
from datetime import timedelta
from decimal import Decimal