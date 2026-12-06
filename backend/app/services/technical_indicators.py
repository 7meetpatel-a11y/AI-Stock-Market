"""
Technical indicators computation service.
Calculates various technical indicators from OHLCV data.
"""
from datetime import datetime, UTC
from typing import List, Dict, Optional, Tuple, Any
from decimal import Decimal
import numpy as np
import pandas as pd
import talib

from app.core.logging import get_logger

logger = get_logger(__name__)


class TechnicalIndicatorsService:
    """Service for computing technical indicators."""

    @staticmethod
    def calculate_all_indicators(
        df: pd.DataFrame,
    ) -> pd.DataFrame:
        """
        Calculate all technical indicators for a DataFrame with OHLCV data.
        Expected columns: open, high, low, close, volume
        """
        if df.empty or len(df) < 200:
            logger.warning("Insufficient data for indicator calculation", rows=len(df))
            return df

        # Make a copy to avoid modifying original
        df = df.copy()

        # Ensure required columns
        required = ["open", "high", "low", "close", "volume"]
        for col in required:
            if col not in df.columns:
                raise ValueError(f"Missing required column: {col}")

        # Convert to float for talib
        open_ = df["open"].astype(float).values
        high = df["high"].astype(float).values
        low = df["low"].astype(float).values
        close = df["close"].astype(float).values
        volume = df["volume"].astype(float).values

        # Trend Indicators
        df["ema_9"] = talib.EMA(close, timeperiod=9)
        df["ema_20"] = talib.EMA(close, timeperiod=20)
        df["ema_50"] = talib.EMA(close, timeperiod=50)
        df["sma_50"] = talib.SMA(close, timeperiod=50)
        df["sma_200"] = talib.SMA(close, timeperiod=200)

        # Supertrend
        supertrend = TechnicalIndicatorsService._supertrend(high, low, close)
        df["supertrend"] = supertrend[0]
        df["supertrend_direction"] = supertrend[1]

        # ADX
        df["adx"] = talib.ADX(high, low, close, timeperiod=14)
        df["di_plus"] = talib.PLUS_DI(high, low, close, timeperiod=14)
        df["di_minus"] = talib.MINUS_DI(high, low, close, timeperiod=14)

        # Momentum Indicators
        df["rsi"] = talib.RSI(close, timeperiod=14)

        # Stochastic RSI
        stoch_rsi = TechnicalIndicatorsService._stoch_rsi(close)
        df["stoch_rsi_k"] = stoch_rsi[0]
        df["stoch_rsi_d"] = stoch_rsi[1]

        # MACD
        macd, macd_signal, macd_hist = talib.MACD(close, fastperiod=12, slowperiod=26, signalperiod=9)
        df["macd"] = macd
        df["macd_signal"] = macd_signal
        df["macd_histogram"] = macd_hist

        # Bollinger Bands
        bb_upper, bb_middle, bb_lower = talib.BBANDS(close, timeperiod=20, nbdevup=2, nbdevdn=2)
        df["bb_upper"] = bb_upper
        df["bb_middle"] = bb_middle
        df["bb_lower"] = bb_lower
        df["bb_width"] = (bb_upper - bb_lower) / bb_middle * 100

        # ATR
        df["atr"] = talib.ATR(high, low, close, timeperiod=14)

        # Volume Indicators
        df["obv"] = talib.OBV(close, volume)
        df["vwap"] = TechnicalIndicatorsService._vwap(df)
        df["volume_sma_20"] = talib.SMA(volume, timeperiod=20)
        df["relative_volume"] = volume / df["volume_sma_20"]

        # Pivot Points
        pivot = TechnicalIndicatorsService._pivot_points(high, low, close)
        df["pivot_point"] = pivot[0]
        df["resistance_1"] = pivot[1]
        df["resistance_2"] = pivot[2]
        df["support_1"] = pivot[3]
        df["support_2"] = pivot[4]

        # Fibonacci Retracements (using recent high/low)
        fib = TechnicalIndicatorsService._fibonacci_retracements(high, low, close)
        df["fib_236"] = fib[0]
        df["fib_382"] = fib[1]
        df["fib_500"] = fib[2]
        df["fib_618"] = fib[3]
        df["fib_786"] = fib[4]

        return df

    @staticmethod
    def _supertrend(
        high: np.ndarray,
        low: np.ndarray,
        close: np.ndarray,
        period: int = 10,
        multiplier: float = 3.0,
    ) -> Tuple[np.ndarray, np.ndarray]:
        """Calculate Supertrend indicator."""
        atr = talib.ATR(high, low, close, timeperiod=period)

        hl2 = (high + low) / 2
        upper_band = hl2 + multiplier * atr
        lower_band = hl2 - multiplier * atr

        supertrend = np.full_like(close, np.nan)
        direction = np.full_like(close, np.nan)

        for i in range(period, len(close)):
            if i == period:
                supertrend[i] = lower_band[i]
                direction[i] = 1
            else:
                if close[i - 1] > supertrend[i - 1]:
                    supertrend[i] = max(lower_band[i], supertrend[i - 1])
                    direction[i] = 1
                else:
                    supertrend[i] = min(upper_band[i], supertrend[i - 1])
                    direction[i] = -1

        return supertrend, direction

    @staticmethod
    def _stoch_rsi(
        close: np.ndarray,
        period: int = 14,
        smooth_k: int = 3,
        smooth_d: int = 3,
    ) -> Tuple[np.ndarray, np.ndarray]:
        """Calculate Stochastic RSI."""
        rsi = talib.RSI(close, timeperiod=period)
        stoch_rsi = (rsi - np.nanmin(rsi)) / (np.nanmax(rsi) - np.nanmin(rsi)) * 100
        k = talib.SMA(stoch_rsi, timeperiod=smooth_k)
        d = talib.SMA(k, timeperiod=smooth_d)
        return k, d

    @staticmethod
    def _vwap(df: pd.DataFrame) -> np.ndarray:
        """Calculate VWAP."""
        typical_price = (df["high"] + df["low"] + df["close"]) / 3
        vwap = (typical_price * df["volume"]).cumsum() / df["volume"].cumsum()
        return vwap.values

    @staticmethod
    def _pivot_points(
        high: np.ndarray,
        low: np.ndarray,
        close: np.ndarray,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Calculate Pivot Points (using previous day's data)."""
        # Shift by 1 to use previous period
        prev_high = np.roll(high, 1)
        prev_low = np.roll(low, 1)
        prev_close = np.roll(close, 1)

        pivot = (prev_high + prev_low + prev_close) / 3
        r1 = 2 * pivot - prev_low
        r2 = pivot + (prev_high - prev_low)
        s1 = 2 * pivot - prev_high
        s2 = pivot - (prev_high - prev_low)

        return pivot, r1, r2, s1, s2

    @staticmethod
    def _fibonacci_retracements(
        high: np.ndarray,
        low: np.ndarray,
        close: np.ndarray,
        lookback: int = 50,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Calculate Fibonacci retracement levels."""
        # Use rolling high/low over lookback period
        rolling_high = pd.Series(high).rolling(lookback).max().values
        rolling_low = pd.Series(low).rolling(lookback).min().values

        diff = rolling_high - rolling_low
        fib_236 = rolling_high - 0.236 * diff
        fib_382 = rolling_high - 0.382 * diff
        fib_500 = rolling_high - 0.500 * diff
        fib_618 = rolling_high - 0.618 * diff
        fib_786 = rolling_high - 0.786 * diff

        return fib_236, fib_382, fib_500, fib_618, fib_786

    @staticmethod
    def get_latest_indicators(df: pd.DataFrame) -> Dict[str, Optional[float]]:
        """Get latest indicator values as a dictionary."""
        if df.empty:
            return {}

        last_row = df.iloc[-1]
        indicators = {}

        indicator_columns = [
            "ema_9", "ema_20", "ema_50", "sma_50", "sma_200",
            "supertrend", "supertrend_direction", "adx", "di_plus", "di_minus",
            "rsi", "stoch_rsi_k", "stoch_rsi_d",
            "macd", "macd_signal", "macd_histogram",
            "bb_upper", "bb_middle", "bb_lower", "bb_width", "atr",
            "obv", "vwap", "volume_sma_20", "relative_volume",
            "pivot_point", "resistance_1", "resistance_2", "support_1", "support_2",
            "fib_236", "fib_382", "fib_500", "fib_618", "fib_786",
        ]

        for col in indicator_columns:
            if col in last_row.index:
                val = last_row[col]
                indicators[col] = float(val) if not pd.isna(val) else None

        return indicators

    @staticmethod
    def detect_patterns(df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Detect candlestick and chart patterns."""
        patterns = []

        if len(df) < 20:
            return patterns

        # Get last few rows
        recent = df.tail(5)

        # MACD Crossover
        if "macd" in df.columns and "macd_signal" in df.columns:
            last_macd = df["macd"].iloc[-1]
            last_signal = df["macd_signal"].iloc[-1]
            prev_macd = df["macd"].iloc[-2]
            prev_signal = df["macd_signal"].iloc[-2]

            if prev_macd < prev_signal and last_macd > last_signal:
                patterns.append({
                    "name": "MACD Bullish Crossover",
                    "type": "bullish",
                    "confidence": 0.7,
                })
            elif prev_macd > prev_signal and last_macd < last_signal:
                patterns.append({
                    "name": "MACD Bearish Crossover",
                    "type": "bearish",
                    "confidence": 0.7,
                })

        # RSI Levels
        if "rsi" in df.columns:
            last_rsi = df["rsi"].iloc[-1]
            if last_rsi > 70:
                patterns.append({
                    "name": "RSI Overbought",
                    "type": "bearish",
                    "confidence": 0.6,
                })
            elif last_rsi < 30:
                patterns.append({
                    "name": "RSI Oversold",
                    "type": "bullish",
                    "confidence": 0.6,
                })

        # Price vs EMA
        if "close" in df.columns and "ema_20" in df.columns:
            last_close = df["close"].iloc[-1]
            last_ema = df["ema_20"].iloc[-1]
            prev_close = df["close"].iloc[-2]
            prev_ema = df["ema_20"].iloc[-2]

            if prev_close < prev_ema and last_close > last_ema:
                patterns.append({
                    "name": "Price Crossed Above EMA 20",
                    "type": "bullish",
                    "confidence": 0.65,
                })
            elif prev_close > prev_ema and last_close < last_ema:
                patterns.append({
                    "name": "Price Crossed Below EMA 20",
                    "type": "bearish",
                    "confidence": 0.65,
                })

        # Bollinger Band Squeeze
        if "bb_width" in df.columns:
            last_width = df["bb_width"].iloc[-1]
            avg_width = df["bb_width"].tail(20).mean()
            if last_width < avg_width * 0.5:
                patterns.append({
                    "name": "Bollinger Band Squeeze",
                    "type": "neutral",
                    "confidence": 0.5,
                })

        # Volume Spike
        if "relative_volume" in df.columns:
            last_rel_vol = df["relative_volume"].iloc[-1]
            if last_rel_vol > 2.0:
                patterns.append({
                    "name": "Volume Spike",
                    "type": "neutral",
                    "confidence": 0.6,
                })

        return patterns


# Global instance
technical_indicators_service = TechnicalIndicatorsService()