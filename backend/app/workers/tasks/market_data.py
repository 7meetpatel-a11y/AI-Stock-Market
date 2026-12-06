"""
Market data update tasks.
"""
from datetime import datetime, UTC, timedelta
from typing import List, Optional
from decimal import Decimal
from celery import shared_task
from sqlalchemy.orm import Session

from app.core.database import SyncSessionLocal
from app.core.logging import get_logger
from app.models.market import Instrument, MarketData, MarketStatus, Exchange, InstrumentType
from app.services.market_data import market_data_service
from app.services.technical_indicators import technical_indicators_service

logger = get_logger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def update_market_data(self, interval: str = "5m"):
    """Update market data for all active instruments."""
    logger.info("Starting market data update", interval=interval)

    with SyncSessionLocal() as session:
        # Get active instruments
        instruments = session.query(Instrument).filter(
            Instrument.is_active == True
        ).all()

        updated_count = 0
        error_count = 0

        for instrument in instruments:
            try:
                # Get latest data from provider
                end_date = datetime.now(UTC)
                start_date = end_date - timedelta(minutes=60)  # Last hour

                market_data = market_data_service.get_historical_data(
                    instrument.symbol,
                    instrument.exchange.value,
                    interval,
                    start_date,
                    end_date,
                )

                if not market_data:
                    continue

                # Save to database
                for data_point in market_data:
                    existing = session.query(MarketData).filter(
                        MarketData.instrument_id == instrument.id,
                        MarketData.interval == interval,
                        MarketData.timestamp == data_point["timestamp"],
                    ).first()

                    if existing:
                        # Update existing
                        existing.open = data_point["open"]
                        existing.high = data_point["high"]
                        existing.low = data_point["low"]
                        existing.close = data_point["close"]
                        existing.volume = data_point["volume"]
                        existing.vwap = data_point.get("vwap")
                    else:
                        # Create new
                        md = MarketData(
                            instrument_id=instrument.id,
                            interval=interval,
                            timestamp=data_point["timestamp"],
                            open=data_point["open"],
                            high=data_point["high"],
                            low=data_point["low"],
                            close=data_point["close"],
                            volume=data_point["volume"],
                            vwap=data_point.get("vwap"),
                            source=market_data_service.active_provider,
                        )
                        session.add(md)

                updated_count += 1

            except Exception as e:
                logger.error("Failed to update instrument", symbol=instrument.symbol, error=str(e))
                error_count += 1

        session.commit()

        # Update technical indicators
        update_technical_indicators.delay(interval)

    logger.info("Market data update completed", interval=interval, updated=updated_count, errors=error_count)
    return {"updated": updated_count, "errors": error_count}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def update_daily_data(self):
    """Update daily market data for all instruments (run after market close)."""
    logger.info("Starting daily market data update")

    with SyncSessionLocal() as session:
        instruments = session.query(Instrument).filter(
            Instrument.is_active == True
        ).all()

        updated_count = 0
        error_count = 0

        for instrument in instruments:
            try:
                end_date = datetime.now(UTC)
                start_date = end_date - timedelta(days=30)

                market_data = market_data_service.get_historical_data(
                    instrument.symbol,
                    instrument.exchange.value,
                    "1d",
                    start_date,
                    end_date,
                )

                if not market_data:
                    continue

                for data_point in market_data:
                    existing = session.query(MarketData).filter(
                        MarketData.instrument_id == instrument.id,
                        MarketData.interval == "1d",
                        MarketData.timestamp == data_point["timestamp"],
                    ).first()

                    if existing:
                        existing.open = data_point["open"]
                        existing.high = data_point["high"]
                        existing.low = data_point["low"]
                        existing.close = data_point["close"]
                        existing.volume = data_point["volume"]
                        existing.vwap = data_point.get("vwap")
                    else:
                        md = MarketData(
                            instrument_id=instrument.id,
                            interval="1d",
                            timestamp=data_point["timestamp"],
                            open=data_point["open"],
                            high=data_point["high"],
                            low=data_point["low"],
                            close=data_point["close"],
                            volume=data_point["volume"],
                            vwap=data_point.get("vwap"),
                            source=market_data_service.active_provider,
                        )
                        session.add(md)

                updated_count += 1

            except Exception as e:
                logger.error("Failed to update daily data", symbol=instrument.symbol, error=str(e))
                error_count += 1

        session.commit()

    logger.info("Daily market data update completed", updated=updated_count, errors=error_count)
    return {"updated": updated_count, "errors": error_count}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def update_technical_indicators(self, interval: str = "5m"):
    """Calculate and update technical indicators for all instruments."""
    logger.info("Starting technical indicators update", interval=interval)

    with SyncSessionLocal() as session:
        instruments = session.query(Instrument).filter(
            Instrument.is_active == True
        ).all()

        updated_count = 0
        error_count = 0

        for instrument in instruments:
            try:
                # Get market data for indicator calculation
                end_date = datetime.now(UTC)
                start_date = end_date - timedelta(days=200)  # Need enough data for SMA 200

                market_data = market_data_service.get_historical_data(
                    instrument.symbol,
                    instrument.exchange.value,
                    interval,
                    start_date,
                    end_date,
                )

                if not market_data or len(market_data) < 200:
                    continue

                # Convert to DataFrame
                import pandas as pd
                df = pd.DataFrame(market_data)
                df["timestamp"] = pd.to_datetime(df["timestamp"])
                df = df.set_index("timestamp").sort_index()

                # Calculate indicators
                df = technical_indicators_service.calculate_all_indicators(df)

                # Save latest indicators
                latest = df.iloc[-1]
                indicators = technical_indicators_service.get_latest_indicators(df)

                from app.models.market import TechnicalIndicator
                existing = session.query(TechnicalIndicator).filter(
                    TechnicalIndicator.instrument_id == instrument.id,
                    TechnicalIndicator.interval == interval,
                    TechnicalIndicator.timestamp == latest.name,
                ).first()

                if existing:
                    # Update all fields
                    for key, value in indicators.items():
                        if value is not None:
                            setattr(existing, key, Decimal(str(value)))
                else:
                    ti = TechnicalIndicator(
                        instrument_id=instrument.id,
                        interval=interval,
                        timestamp=latest.name.to_pydatetime().replace(tzinfo=UTC),
                        **{k: Decimal(str(v)) for k, v in indicators.items() if v is not None},
                    )
                    session.add(ti)

                updated_count += 1

            except Exception as e:
                logger.error("Failed to update indicators", symbol=instrument.symbol, error=str(e))
                error_count += 1

        session.commit()

    logger.info("Technical indicators update completed", interval=interval, updated=updated_count, errors=error_count)
    return {"updated": updated_count, "errors": error_count}


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def update_market_status(self):
    """Update market open/close status."""
    logger.info("Updating market status")

    with SyncSessionLocal() as session:
        now = datetime.now(UTC)
        ist_now = now.astimezone(pytz.timezone("Asia/Kolkata")) if 'pytz' in globals() else now

        # Simple market hours check (9:15 AM - 3:30 PM IST, Mon-Fri)
        # In production, use proper holiday calendar
        is_weekday = ist_now.weekday() < 5
        market_open_time = ist_now.replace(hour=9, minute=15, second=0, microsecond=0)
        market_close_time = ist_now.replace(hour=15, minute=30, second=0, microsecond=0)

        is_open = is_weekday and market_open_time <= ist_now <= market_close_time

        for exchange in Exchange:
            status = session.query(MarketStatus).filter(
                MarketStatus.exchange == exchange
            ).first()

            if status:
                status.is_open = is_open
                status.current_session = "regular" if is_open else "closed"
                status.last_updated = now
            else:
                status = MarketStatus(
                    exchange=exchange,
                    is_open=is_open,
                    current_session="regular" if is_open else "closed",
                    last_updated=now,
                )
                session.add(status)

        session.commit()

    logger.info("Market status updated", is_open=is_open)
    return {"is_open": is_open}