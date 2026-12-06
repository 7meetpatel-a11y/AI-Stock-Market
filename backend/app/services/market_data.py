"""
Market data service with provider abstraction.
Supports multiple data providers: yfinance, Zerodha, Upstox, Dhan, Fyers.
"""
from abc import ABC, abstractmethod
from datetime import datetime, UTC, timedelta
from typing import Optional, List, Dict, Any
from decimal import Decimal
import asyncio
import logging

import yfinance as yf
import pandas as pd
import numpy as np

from app.core.config import settings
from app.core.logging import get_logger
from app.core.exceptions import DataProviderError

logger = get_logger(__name__)


class MarketDataProvider(ABC):
    """Abstract base class for market data providers."""

    @abstractmethod
    async def get_quote(self, symbol: str, exchange: str) -> Optional[Dict[str, Any]]:
        """Get real-time quote for a symbol."""
        pass

    @abstractmethod
    async def get_historical_data(
        self,
        symbol: str,
        exchange: str,
        interval: str,
        start_date: datetime,
        end_date: datetime,
    ) -> List[Dict[str, Any]]:
        """Get historical OHLCV data."""
        pass

    @abstractmethod
    async def search_instruments(self, query: str) -> List[Dict[str, Any]]:
        """Search for instruments."""
        pass

    @abstractmethod
    async def get_option_chain(self, symbol: str, expiry: datetime) -> Optional[Dict[str, Any]]:
        """Get option chain for F&O instruments."""
        pass

    @abstractmethod
    def get_provider_name(self) -> str:
        """Get provider name."""
        pass


class YFinanceProvider(MarketDataProvider):
    """Yahoo Finance data provider (free, delayed data)."""

    def get_provider_name(self) -> str:
        return "yfinance"

    async def get_quote(self, symbol: str, exchange: str) -> Optional[Dict[str, Any]]:
        """Get quote from Yahoo Finance."""
        try:
            # Format symbol for Yahoo Finance
            yf_symbol = self._format_symbol(symbol, exchange)
            ticker = yf.Ticker(yf_symbol)

            # Get fast info (no history call)
            info = ticker.fast_info

            # Get current price from history (1d)
            hist = ticker.history(period="1d", interval="1m")
            if hist.empty:
                hist = ticker.history(period="1d", interval="1d")
                if hist.empty:
                    return None

            latest = hist.iloc[-1]
            prev_close = info.get("previous_close", latest["Close"])

            return {
                "symbol": symbol,
                "last_price": Decimal(str(latest["Close"])),
                "open": Decimal(str(latest["Open"])),
                "high": Decimal(str(latest["High"])),
                "low": Decimal(str(latest["Low"])),
                "prev_close": Decimal(str(prev_close)),
                "volume": int(latest["Volume"]),
                "timestamp": datetime.now(UTC),
                "change": Decimal(str(latest["Close"] - prev_close)),
                "change_percent": Decimal(str((latest["Close"] - prev_close) / prev_close * 100)) if prev_close else Decimal("0"),
            }
        except Exception as e:
            logger.error("yfinance quote error", symbol=symbol, error=str(e))
            return None

    async def get_historical_data(
        self,
        symbol: str,
        exchange: str,
        interval: str,
        start_date: datetime,
        end_date: datetime,
    ) -> List[Dict[str, Any]]:
        """Get historical data from Yahoo Finance."""
        try:
            yf_symbol = self._format_symbol(symbol, exchange)
            ticker = yf.Ticker(yf_symbol)

            # Convert interval to yfinance format
            yf_interval = self._convert_interval(interval)

            hist = ticker.history(
                start=start_date,
                end=end_date,
                interval=yf_interval,
                auto_adjust=False,
            )

            if hist.empty:
                return []

            data = []
            for idx, row in hist.iterrows():
                data.append({
                    "timestamp": idx.to_pydatetime().replace(tzinfo=UTC),
                    "open": Decimal(str(row["Open"])),
                    "high": Decimal(str(row["High"])),
                    "low": Decimal(str(row["Low"])),
                    "close": Decimal(str(row["Close"])),
                    "volume": int(row["Volume"]),
                })

            return data
        except Exception as e:
            logger.error("yfinance historical error", symbol=symbol, error=str(e))
            return []

    async def search_instruments(self, query: str) -> List[Dict[str, Any]]:
        """Search instruments (limited in yfinance)."""
        # YFinance doesn't have a proper search API
        # This is a placeholder - in production, use a proper search service
        return []

    async def get_option_chain(self, symbol: str, expiry: datetime) -> Optional[Dict[str, Any]]:
        """Get option chain (not available in yfinance for Indian markets)."""
        return None

    def _format_symbol(self, symbol: str, exchange: str) -> str:
        """Format symbol for Yahoo Finance."""
        # Indian stocks on Yahoo Finance use .NS for NSE, .BO for BSE
        if exchange == "NSE":
            return f"{symbol}.NS"
        elif exchange == "BSE":
            return f"{symbol}.BO"
        return symbol

    def _convert_interval(self, interval: str) -> str:
        """Convert our interval to yfinance interval."""
        mapping = {
            "1m": "1m",
            "3m": "5m",  # yfinance doesn't have 3m
            "5m": "5m",
            "15m": "15m",
            "30m": "30m",
            "1h": "1h",
            "1d": "1d",
            "1w": "1wk",
        }
        return mapping.get(interval, "1d")


class ZerodhaProvider(MarketDataProvider):
    """Zerodha Kite Connect data provider."""

    def __init__(self):
        self.api_key = settings.ZERODHA_API_KEY
        self.access_token = settings.ZERODHA_ACCESS_TOKEN
        self._kite = None

    def get_provider_name(self) -> str:
        return "zerodha"

    def _get_kite(self):
        """Lazy initialize Kite Connect client."""
        if self._kite is None and self.api_key and self.access_token:
            try:
                from kiteconnect import KiteConnect
                self._kite = KiteConnect(api_key=self.api_key)
                self._kite.set_access_token(self.access_token)
            except ImportError:
                logger.warning("kiteconnect not installed")
        return self._kite

    async def get_quote(self, symbol: str, exchange: str) -> Optional[Dict[str, Any]]:
        kite = self._get_kite()
        if not kite:
            return None

        try:
            # Format instrument token
            instrument_token = self._get_instrument_token(symbol, exchange)
            if not instrument_token:
                return None

            quote = kite.quote([instrument_token])
            data = quote.get(str(instrument_token), {})

            return {
                "symbol": symbol,
                "last_price": Decimal(str(data.get("last_price", 0))),
                "open": Decimal(str(data.get("ohlc", {}).get("open", 0))),
                "high": Decimal(str(data.get("ohlc", {}).get("high", 0))),
                "low": Decimal(str(data.get("ohlc", {}).get("low", 0))),
                "prev_close": Decimal(str(data.get("ohlc", {}).get("close", 0))),
                "volume": data.get("volume", 0),
                "timestamp": datetime.now(UTC),
                "change": Decimal(str(data.get("net_change", 0))),
                "change_percent": Decimal(str(data.get("net_change", 0) / data.get("ohlc", {}).get("close", 1) * 100)),
            }
        except Exception as e:
            logger.error("zerodha quote error", symbol=symbol, error=str(e))
            return None

    async def get_historical_data(
        self,
        symbol: str,
        exchange: str,
        interval: str,
        start_date: datetime,
        end_date: datetime,
    ) -> List[Dict[str, Any]]:
        kite = self._get_kite()
        if not kite:
            return []

        try:
            instrument_token = self._get_instrument_token(symbol, exchange)
            if not instrument_token:
                return []

            kite_interval = self._convert_interval(interval)
            data = kite.historical_data(
                instrument_token,
                from_date=start_date,
                to_date=end_date,
                interval=kite_interval,
            )

            return [
                {
                    "timestamp": d["date"].replace(tzinfo=UTC) if d["date"].tzinfo is None else d["date"],
                    "open": Decimal(str(d["open"])),
                    "high": Decimal(str(d["high"])),
                    "low": Decimal(str(d["low"])),
                    "close": Decimal(str(d["close"])),
                    "volume": d["volume"],
                }
                for d in data
            ]
        except Exception as e:
            logger.error("zerodha historical error", symbol=symbol, error=str(e))
            return []

    async def search_instruments(self, query: str) -> List[Dict[str, Any]]:
        kite = self._get_kite()
        if not kite:
            return []

        try:
            instruments = kite.instruments("NSE")  # Get NSE instruments
            results = []
            for inst in instruments:
                if query.upper() in inst["tradingsymbol"].upper() or query.upper() in inst["name"].upper():
                    results.append({
                        "symbol": inst["tradingsymbol"],
                        "name": inst["name"],
                        "exchange": "NSE",
                        "instrument_type": inst["instrument_type"].lower(),
                        "isin": inst.get("isin"),
                        "lot_size": inst.get("lot_size", 1),
                        "tick_size": inst.get("tick_size", 0.01),
                    })
            return results[:50]
        except Exception as e:
            logger.error("zerodha search error", error=str(e))
            return []

    async def get_option_chain(self, symbol: str, expiry: datetime) -> Optional[Dict[str, Any]]:
        kite = self._get_kite()
        if not kite:
            return None
        # Implementation would fetch option chain
        return None

    def _get_instrument_token(self, symbol: str, exchange: str) -> Optional[int]:
        """Get instrument token from symbol (would need instrument master)."""
        # In production, cache instrument master and lookup
        return None

    def _convert_interval(self, interval: str) -> str:
        mapping = {
            "1m": "minute",
            "3m": "3minute",
            "5m": "5minute",
            "15m": "15minute",
            "30m": "30minute",
            "1h": "60minute",
            "1d": "day",
        }
        return mapping.get(interval, "day")


class MarketDataService:
    """Main market data service with provider abstraction."""

    def __init__(self):
        self.providers: Dict[str, MarketDataProvider] = {
            "yfinance": YFinanceProvider(),
        }

        # Add Zerodha if configured
        if settings.ZERODHA_API_KEY and settings.ZERODHA_ACCESS_TOKEN:
            self.providers["zerodha"] = ZerodhaProvider()

        self.active_provider = settings.DATA_PROVIDER
        if self.active_provider not in self.providers:
            logger.warning(
                "Configured provider not available, falling back to yfinance",
                provider=self.active_provider,
            )
            self.active_provider = "yfinance"

        self._cache: Dict[str, Any] = {}
        self._cache_ttl = settings.MARKET_DATA_CACHE_TTL_SECONDS

    def get_provider(self) -> MarketDataProvider:
        """Get active data provider."""
        return self.providers[self.active_provider]

    async def get_quote(self, symbol: str, exchange: str) -> Optional[Dict[str, Any]]:
        """Get quote with caching."""
        cache_key = f"quote:{exchange}:{symbol}"
        cached = self._cache.get(cache_key)
        if cached and (datetime.now(UTC) - cached["timestamp"]).seconds < self._cache_ttl:
            return cached["data"]

        provider = self.get_provider()
        data = await provider.get_quote(symbol, exchange)

        if data:
            self._cache[cache_key] = {"data": data, "timestamp": datetime.now(UTC)}

        return data

    async def get_historical_data(
        self,
        symbol: str,
        exchange: str,
        interval: str,
        start_date: datetime,
        end_date: datetime,
    ) -> List[Dict[str, Any]]:
        """Get historical data."""
        provider = self.get_provider()
        return await provider.get_historical_data(symbol, exchange, interval, start_date, end_date)

    async def search_instruments(self, query: str) -> List[Dict[str, Any]]:
        """Search instruments."""
        provider = self.get_provider()
        return await provider.search_instruments(query)

    async def get_option_chain(self, symbol: str, expiry: datetime) -> Optional[Dict[str, Any]]:
        """Get option chain."""
        provider = self.get_provider()
        return await provider.get_option_chain(symbol, expiry)

    def clear_cache(self):
        """Clear data cache."""
        self._cache.clear()


# Global service instance
market_data_service = MarketDataService()