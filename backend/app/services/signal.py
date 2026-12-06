"""
Signal generation service.
Creates trading signals based on predictions, technical analysis, and news sentiment.
"""
from datetime import datetime, UTC, timedelta
from typing: List, Dict, Optional, Any
from decimal import Decimal
import numpy as np

from app.core.config import settings
from app.core.logging import get_logger
from app.models.signal import Signal, SignalType, SignalStatus, SignalSubscription
from app.models.prediction import Prediction, PredictionHorizon, PredictionDirection
from app.models.market import Instrument
from app.models.news import NewsArticle, NewsSentiment, NewsImpact
from app.services.prediction import prediction_service
from app.services.technical_indicators import technical_indicators_service

logger = get_logger(__name__)


class SignalService:
    """Service for generating and managing trading signals."""

    def __init__(self):
        self.min_confidence = settings.PREDICTION_CONFIDENCE_THRESHOLD

    def generate_signals_from_predictions(
        self,
        instrument: Instrument,
        predictions: List[Prediction],
    ) -> List[Signal]:
        """Generate signals from model predictions."""
        signals = []

        for pred in predictions:
            if float(pred.confidence) < self.min_confidence:
                continue

            # Map prediction direction to signal type
            direction_map = {
                PredictionDirection.BULLISH: SignalType.BULLISH,
                PredictionDirection.BEARISH: SignalType.BEARISH,
                PredictionDirection.SIDEWAYS: SignalType.NEUTRAL,
            }
            signal_type = direction_map.get(pred.direction, SignalType.NEUTRAL)

            if signal_type == SignalType.NEUTRAL:
                continue  # Don't generate neutral signals

            # Calculate entry zone (around current price)
            current_price = pred.current_price
            atr = Decimal("0")  # Would get from technical indicators

            # Entry zone: current price +/- 0.2%
            entry_buffer = current_price * Decimal("0.002")
            entry_low = current_price - entry_buffer
            entry_high = current_price + entry_buffer

            # Target and stop loss based on ATR or fixed percentages
            if signal_type == SignalType.BULLISH:
                stop_loss = current_price * Decimal("0.99")  # 1% stop loss
                target = current_price * Decimal("1.02")  # 2% target (1:2 R:R)
            else:
                stop_loss = current_price * Decimal("1.01")
                target = current_price * Decimal("0.98")

            risk_reward = abs((target - current_price) / (current_price - stop_loss)) if current_price != stop_loss else Decimal("0")

            # Get supporting indicators
            supporting = self._get_supporting_indicators(instrument, pred.horizon)

            # Check volume confirmation
            volume_confirmed = self._check_volume_confirmation(instrument)

            # Get news impact
            news_impact = self._get_news_impact(instrument)

            # Determine expiration
            expires_at = self._calculate_expiration(pred.horizon)

            signal = Signal(
                instrument_id=instrument.id,
                signal_type=signal_type,
                status=SignalStatus.ACTIVE,
                current_price=current_price,
                entry_zone_low=entry_low,
                entry_zone_high=entry_high,
                target_zone_low=target * Decimal("0.99"),
                target_zone_high=target * Decimal("1.01"),
                stop_loss=stop_loss,
                risk_reward_ratio=risk_reward,
                confidence=pred.confidence,
                prediction_horizon=pred.horizon.value,
                supporting_indicators=supporting,
                news_impact=news_impact,
                volume_confirmation=volume_confirmed,
                generated_at=datetime.now(UTC),
                expires_at=expires_at,
                source="ai_engine",
                metadata={
                    "prediction_id": str(pred.id),
                    "model_type": pred.model_type.value,
                },
            )
            signals.append(signal)

        return signals

    def _get_supporting_indicators(
        self,
        instrument: Instrument,
        horizon: PredictionHorizon,
    ) -> List[str]:
        """Get list of supporting technical indicators."""
        # This would fetch latest technical indicators
        # For now, return common indicators
        return ["RSI", "MACD", "EMA_20", "Volume", "Supertrend"]

    def _check_volume_confirmation(self, instrument: Instrument) -> bool:
        """Check if volume confirms the price move."""
        # Would compare current volume to average
        return True  # Placeholder

    def _get_news_impact(self, instrument: Instrument) -> Optional[Dict[str, Any]]:
        """Get recent news impact for the instrument."""
        # Would fetch recent news sentiment
        return None  # Placeholder

    def _calculate_expiration(self, horizon: PredictionHorizon) -> datetime:
        """Calculate signal expiration based on horizon."""
        horizon_minutes = {
            PredictionHorizon.MIN_5: 5,
            PredictionHorizon.MIN_15: 15,
            PredictionHorizon.MIN_30: 30,
            PredictionHorizon.HOUR_1: 60,
            PredictionHorizon.INTRADAY: 390,  # End of day
            PredictionHorizon.NEXT_SESSION: 390 + 60,  # Next day open
        }
        minutes = horizon_minutes.get(horizon, 15)
        return datetime.now(UTC) + timedelta(minutes=minutes)

    def generate_technical_signals(
        self,
        instrument: Instrument,
        indicators: Dict[str, Any],
    ) -> List[Signal]:
        """Generate signals from technical analysis patterns."""
        signals = []

        # RSI signals
        rsi = indicators.get("rsi")
        if rsi is not None:
            if rsi < 30:
                signals.append(self._create_signal(
                    instrument, SignalType.BULLISH, "RSI Oversold",
                    confidence=Decimal("0.65"),
                    horizon=PredictionHorizon.MIN_15,
                ))
            elif rsi > 70:
                signals.append(self._create_signal(
                    instrument, SignalType.BEARISH, "RSI Overbought",
                    confidence=Decimal("0.65"),
                    horizon=PredictionHorizon.MIN_15,
                ))

        # MACD signals
        macd = indicators.get("macd")
        macd_signal = indicators.get("macd_signal")
        if macd is not None and macd_signal is not None:
            if macd > macd_signal:
                signals.append(self._create_signal(
                    instrument, SignalType.BULLISH, "MACD Bullish",
                    confidence=Decimal("0.6"),
                    horizon=PredictionHorizon.MIN_30,
                ))
            elif macd < macd_signal:
                signals.append(self._create_signal(
                    instrument, SignalType.BEARISH, "MACD Bearish",
                    confidence=Decimal("0.6"),
                    horizon=PredictionHorizon.MIN_30,
                ))

        # EMA crossover
        close = indicators.get("close")
        ema_9 = indicators.get("ema_9")
        ema_20 = indicators.get("ema_20")
        if all(v is not None for v in [close, ema_9, ema_20]):
            if close > ema_9 > ema_20:
                signals.append(self._create_signal(
                    instrument, SignalType.BULLISH, "EMA Bullish Alignment",
                    confidence=Decimal("0.55"),
                    horizon=PredictionHorizon.HOUR_1,
                ))
            elif close < ema_9 < ema_20:
                signals.append(self._create_signal(
                    instrument, SignalType.BEARISH, "EMA Bearish Alignment",
                    confidence=Decimal("0.55"),
                    horizon=PredictionHorizon.HOUR_1,
                ))

        # Bollinger Bands
        bb_upper = indicators.get("bb_upper")
        bb_lower = indicators.get("bb_lower")
        if all(v is not None for v in [close, bb_upper, bb_lower]):
            if close <= bb_lower:
                signals.append(self._create_signal(
                    instrument, SignalType.BULLISH, "BB Lower Band Touch",
                    confidence=Decimal("0.5"),
                    horizon=PredictionHorizon.MIN_15,
                ))
            elif close >= bb_upper:
                signals.append(self._create_signal(
                    instrument, SignalType.BEARISH, "BB Upper Band Touch",
                    confidence=Decimal("0.5"),
                    horizon=PredictionHorizon.MIN_15,
                ))

        return signals

    def _create_signal(
        self,
        instrument: Instrument,
        signal_type: SignalType,
        reason: str,
        confidence: Decimal,
        horizon: PredictionHorizon,
    ) -> Signal:
        """Helper to create a signal."""
        current_price = instrument.current_price if hasattr(instrument, 'current_price') else Decimal("0")

        if signal_type == SignalType.BULLISH:
            entry_low = current_price * Decimal("0.998")
            entry_high = current_price * Decimal("1.002")
            stop_loss = current_price * Decimal("0.99")
            target = current_price * Decimal("1.02")
        else:
            entry_low = current_price * Decimal("0.998")
            entry_high = current_price * Decimal("1.002")
            stop_loss = current_price * Decimal("1.01")
            target = current_price * Decimal("0.98")

        return Signal(
            instrument_id=instrument.id,
            signal_type=signal_type,
            status=SignalStatus.ACTIVE,
            current_price=current_price,
            entry_zone_low=entry_low,
            entry_zone_high=entry_high,
            target_zone_low=target * Decimal("0.99"),
            target_zone_high=target * Decimal("1.01"),
            stop_loss=stop_loss,
            risk_reward_ratio=abs((target - current_price) / (current_price - stop_loss)) if current_price != stop_loss else Decimal("0"),
            confidence=confidence,
            prediction_horizon=horizon.value,
            supporting_indicators=[reason],
            generated_at=datetime.now(UTC),
            expires_at=datetime.now(UTC) + timedelta(minutes=self._horizon_to_minutes(horizon)),
            source="technical_analysis",
            metadata={"reason": reason},
        )

    def _horizon_to_minutes(self, horizon: PredictionHorizon) -> int:
        mapping = {
            PredictionHorizon.MIN_5: 5,
            PredictionHorizon.MIN_15: 15,
            PredictionHorizon.MIN_30: 30,
            PredictionHorizon.HOUR_1: 60,
            PredictionHorizon.INTRADAY: 390,
            PredictionHorizon.NEXT_SESSION: 450,
        }
        return mapping.get(horizon, 15)

    def check_signal_expirations(self) -> int:
        """Check and expire old signals."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        with SyncSessionLocal() as session:
            expired = session.query(Signal).filter(
                Signal.status == SignalStatus.ACTIVE,
                Signal.expires_at < datetime.now(UTC),
            ).all()

            count = 0
            for signal in expired:
                signal.status = SignalStatus.EXPIRED
                signal.closed_at = datetime.now(UTC)
                count += 1

            session.commit()
            return count

    def check_signal_outcomes(self) -> int:
        """Check outcomes for expired signals."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal
        from app.services.market_data import market_data_service

        with SyncSessionLocal() as session:
            signals = session.query(Signal).filter(
                Signal.status.in_([SignalStatus.EXPIRED, SignalStatus.ACTIVE]),
                Signal.expires_at <= datetime.now(UTC),
                Signal.outcome.is_(None),
            ).all()

            count = 0
            for signal in signals:
                # Get price at expiration
                market_data = market_data_service.get_historical_data(
                    signal.instrument.symbol,
                    signal.instrument.exchange.value,
                    "1m",
                    signal.expires_at - timedelta(minutes=5),
                    signal.expires_at + timedelta(minutes=5),
                )

                if market_data:
                    exit_price = Decimal(str(market_data[-1]["close"]))
                    signal.exit_price = exit_price

                    # Calculate P&L
                    if signal.signal_type == SignalType.BULLISH:
                        pnl_pct = (exit_price - signal.current_price) / signal.current_price * 100
                    elif signal.signal_type == SignalType.BEARISH:
                        pnl_pct = (signal.current_price - exit_price) / signal.current_price * 100
                    else:
                        pnl_pct = Decimal("0")

                    signal.profit_loss_pct = pnl_pct

                    # Determine outcome
                    if signal.signal_type == SignalType.BULLISH and pnl_pct > 0.5:
                        signal.outcome = "success"
                    elif signal.signal_type == SignalType.BEARISH and pnl_pct > 0.5:
                        signal.outcome = "success"
                    elif signal.signal_type == SignalType.BULLISH and pnl_pct < -0.5:
                        signal.outcome = "failure"
                    elif signal.signal_type == SignalType.BEARISH and pnl_pct < -0.5:
                        signal.outcome = "failure"
                    else:
                        signal.outcome = "partial"

                    signal.status = SignalStatus.EXPIRED
                    signal.closed_at = datetime.now(UTC)
                    count += 1

            session.commit()
            return count

    def get_subscription_matches(self, signal: Signal) -> List[SignalSubscription]:
        """Get user subscriptions matching a signal."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        with SyncSessionLocal() as session:
            query = session.query(SignalSubscription).filter(
                SignalSubscription.is_active == True,
                SignalSubscription.min_confidence <= float(signal.confidence),
            )

            if signal.instrument_id:
                query = query.filter(
                    (SignalSubscription.instrument_id == signal.instrument_id) |
                    (SignalSubscription.instrument_id.is_(None))
                )

            if signal.signal_type.value in ["bullish", "bearish"]:
                query = query.filter(
                    (SignalSubscription.signal_types.is_(None)) |
                    (SignalSubscription.signal_types.contains([signal.signal_type.value]))
                )

            return query.all()


# Global instance
signal_service = SignalService()