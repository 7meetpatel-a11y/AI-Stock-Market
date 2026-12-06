"""
Market data endpoints.
"""
from datetime import datetime, timedelta, UTC
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, desc
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import get_optional_current_user, get_current_active_user
from app.models.market import Instrument, InstrumentType, Exchange, MarketData, TechnicalIndicator, MarketStatus
from app.models.user import User
from app.schemas.market import (
    InstrumentResponse,
    InstrumentSearch,
    MarketDataResponse,
    TechnicalIndicatorResponse,
    MarketStatusResponse,
    QuoteResponse,
    MarketOverviewResponse,
)

router = APIRouter()


@router.get("/instruments/search", response_model=List[InstrumentResponse])
async def search_instruments(
    q: Optional[str] = Query(None, description="Search query (symbol or name)"),
    exchange: Optional[Exchange] = Query(None),
    instrument_type: Optional[InstrumentType] = Query(None),
    sector: Optional[str] = Query(None),
    is_fno: Optional[bool] = Query(None),
    is_active: bool = Query(True),
    limit: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Search instruments by symbol, name, or filters."""
    query = select(Instrument).where(Instrument.is_active == is_active)

    if q:
        search_term = f"%{q.upper()}%"
        query = query.where(
            (Instrument.symbol.ilike(search_term)) |
            (Instrument.name.ilike(search_term))
        )

    if exchange:
        query = query.where(Instrument.exchange == exchange)

    if instrument_type:
        query = query.where(Instrument.instrument_type == instrument_type)

    if sector:
        query = query.where(Instrument.sector == sector)

    if is_fno is not None:
        query = query.where(Instrument.is_fno == is_fno)

    query = query.order_by(Instrument.symbol).limit(limit)
    result = await session.execute(query)
    return result.scalars().all()


@router.get("/instruments/{symbol}", response_model=InstrumentResponse)
async def get_instrument(
    symbol: str,
    session: AsyncSession = Depends(get_async_session),
):
    """Get instrument details by symbol."""
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")
    return instrument


@router.get("/instruments", response_model=List[InstrumentResponse])
async def list_instruments(
    exchange: Optional[Exchange] = Query(None),
    instrument_type: Optional[InstrumentType] = Query(None),
    sector: Optional[str] = Query(None),
    is_fno: Optional[bool] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
):
    """List instruments with pagination."""
    query = select(Instrument).where(Instrument.is_active == True)

    if exchange:
        query = query.where(Instrument.exchange == exchange)
    if instrument_type:
        query = query.where(Instrument.instrument_type == instrument_type)
    if sector:
        query = query.where(Instrument.sector == sector)
    if is_fno is not None:
        query = query.where(Instrument.is_fno == is_fno)

    offset = (page - 1) * page_size
    query = query.order_by(Instrument.symbol).offset(offset).limit(page_size)
    result = await session.execute(query)
    return result.scalars().all()


@router.get("/quote/{symbol}", response_model=QuoteResponse)
async def get_quote(
    symbol: str,
    session: AsyncSession = Depends(get_async_session),
):
    """Get real-time quote for an instrument."""
    # Get instrument
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    # Get latest market data (1m interval for real-time)
    result = await session.execute(
        select(MarketData)
        .where(
            MarketData.instrument_id == instrument.id,
            MarketData.interval == "1m",
        )
        .order_by(desc(MarketData.timestamp))
        .limit(1)
    )
    latest = result.scalar_one_or_none()

    if not latest:
        # Fallback to daily data
        result = await session.execute(
            select(MarketData)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        latest = result.scalar_one_or_none()

    if not latest:
        raise HTTPException(status_code=404, detail="No market data available")

    # Get previous close
    prev_result = await session.execute(
        select(MarketData.close)
        .where(
            MarketData.instrument_id == instrument.id,
            MarketData.interval == "1d",
            MarketData.timestamp < latest.timestamp,
        )
        .order_by(desc(MarketData.timestamp))
        .limit(1)
    )
    prev_close = prev_result.scalar() or latest.close

    # Check market status
    market_status_result = await session.execute(
        select(MarketStatus).where(MarketStatus.exchange == instrument.exchange)
    )
    market_status = market_status_result.scalar_one_or_none()
    is_market_open = market_status.is_open if market_status else False

    return QuoteResponse(
        symbol=instrument.symbol,
        name=instrument.name,
        exchange=instrument.exchange.value,
        last_price=latest.close,
        change=latest.close - prev_close,
        change_percent=((latest.close - prev_close) / prev_close * 100) if prev_close else 0,
        open=latest.open,
        high=latest.high,
        low=latest.low,
        prev_close=prev_close,
        volume=latest.volume,
        vwap=latest.vwap,
        timestamp=latest.timestamp,
        is_market_open=is_market_open,
    )


@router.get("/quotes", response_model=List[QuoteResponse])
async def get_multiple_quotes(
    symbols: str = Query(..., description="Comma-separated symbols"),
    session: AsyncSession = Depends(get_async_session),
):
    """Get quotes for multiple symbols."""
    symbol_list = [s.strip().upper() for s in symbols.split(",") if s.strip()]
    if not symbol_list:
        return []

    result = await session.execute(
        select(Instrument).where(Instrument.symbol.in_(symbol_list))
    )
    instruments = {i.symbol: i for i in result.scalars().all()}

    quotes = []
    for symbol in symbol_list:
        if symbol not in instruments:
            continue

        instrument = instruments[symbol]
        result = await session.execute(
            select(MarketData)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1m",
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        latest = result.scalar_one_or_none()

        if not latest:
            result = await session.execute(
                select(MarketData)
                .where(
                    MarketData.instrument_id == instrument.id,
                    MarketData.interval == "1d",
                )
                .order_by(desc(MarketData.timestamp))
                .limit(1)
            )
            latest = result.scalar_one_or_none()

        if not latest:
            continue

        prev_result = await session.execute(
            select(MarketData.close)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
                MarketData.timestamp < latest.timestamp,
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        prev_close = prev_result.scalar() or latest.close

        market_status_result = await session.execute(
            select(MarketStatus).where(MarketStatus.exchange == instrument.exchange)
        )
        market_status = market_status_result.scalar_one_or_none()

        quotes.append(QuoteResponse(
            symbol=instrument.symbol,
            name=instrument.name,
            exchange=instrument.exchange.value,
            last_price=latest.close,
            change=latest.close - prev_close,
            change_percent=((latest.close - prev_close) / prev_close * 100) if prev_close else 0,
            open=latest.open,
            high=latest.high,
            low=latest.low,
            prev_close=prev_close,
            volume=latest.volume,
            vwap=latest.vwap,
            timestamp=latest.timestamp,
            is_market_open=market_status.is_open if market_status else False,
        ))

    return quotes


@router.get("/market-data/{symbol}", response_model=MarketDataResponse)
async def get_market_data(
    symbol: str,
    interval: str = Query("5m", pattern="^(1m|3m|5m|15m|30m|1h|1d|1w)$"),
    limit: int = Query(100, ge=1, le=5000),
    from_date: Optional[datetime] = Query(None),
    to_date: Optional[datetime] = Query(None),
    session: AsyncSession = Depends(get_async_session),
):
    """Get historical market data (OHLCV) for an instrument."""
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    query = select(MarketData).where(
        MarketData.instrument_id == instrument.id,
        MarketData.interval == interval,
    )

    if from_date:
        query = query.where(MarketData.timestamp >= from_date)
    if to_date:
        query = query.where(MarketData.timestamp <= to_date)

    query = query.order_by(desc(MarketData.timestamp)).limit(limit)
    result = await session.execute(query)
    data = list(reversed(result.scalars().all()))  # Reverse to chronological order

    return MarketDataResponse(
        instrument_id=instrument.id,
        instrument_symbol=instrument.symbol,
        interval=interval,
        data=data,
        count=len(data),
        latest_timestamp=data[-1].timestamp if data else None,
    )


@router.get("/technical-indicators/{symbol}", response_model=TechnicalIndicatorResponse)
async def get_technical_indicators(
    symbol: str,
    interval: str = Query("5m", pattern="^(1m|3m|5m|15m|30m|1h|1d|1w)$"),
    limit: int = Query(100, ge=1, le=5000),
    session: AsyncSession = Depends(get_async_session),
):
    """Get technical indicators for an instrument."""
    result = await session.execute(
        select(Instrument).where(Instrument.symbol == symbol.upper())
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    query = select(TechnicalIndicator).where(
        TechnicalIndicator.instrument_id == instrument.id,
        TechnicalIndicator.interval == interval,
    ).order_by(desc(TechnicalIndicator.timestamp)).limit(limit)

    result = await session.execute(query)
    data = list(reversed(result.scalars().all()))

    return TechnicalIndicatorResponse(
        instrument_id=instrument.id,
        instrument_symbol=instrument.symbol,
        interval=interval,
        data=data,
        count=len(data),
        latest_timestamp=data[-1].timestamp if data else None,
    )


@router.get("/status", response_model=List[MarketStatusResponse])
async def get_market_status(
    session: AsyncSession = Depends(get_async_session),
):
    """Get market status for all exchanges."""
    result = await session.execute(select(MarketStatus))
    return result.scalars().all()


@router.get("/status/{exchange}", response_model=MarketStatusResponse)
async def get_exchange_status(
    exchange: Exchange,
    session: AsyncSession = Depends(get_async_session),
):
    """Get market status for a specific exchange."""
    result = await session.execute(
        select(MarketStatus).where(MarketStatus.exchange == exchange)
    )
    status = result.scalar_one_or_none()
    if not status:
        raise HTTPException(status_code=404, detail="Exchange status not found")
    return status


@router.get("/overview", response_model=MarketOverviewResponse)
async def get_market_overview(
    session: AsyncSession = Depends(get_async_session),
):
    """Get market overview with major indices."""
    # Major indices symbols
    index_symbols = [
        "NIFTY 50", "BANK NIFTY", "NIFTY NEXT 50", "NIFTY MIDCAP 50",
        "NIFTY IT", "NIFTY AUTO", "NIFTY PHARMA", "NIFTY FINANCIAL SERVICES",
        "SENSEX", "BANKEX", "GIFT NIFTY"
    ]

    result = await session.execute(
        select(Instrument).where(Instrument.symbol.in_(index_symbols))
    )
    instruments = {i.symbol: i for i in result.scalars().all()}

    quotes = []
    for symbol in index_symbols:
        if symbol not in instruments:
            continue

        instrument = instruments[symbol]
        result = await session.execute(
            select(MarketData)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1m",
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        latest = result.scalar_one_or_none()

        if not latest:
            result = await session.execute(
                select(MarketData)
                .where(
                    MarketData.instrument_id == instrument.id,
                    MarketData.interval == "1d",
                )
                .order_by(desc(MarketData.timestamp))
                .limit(1)
            )
            latest = result.scalar_one_or_none()

        if not latest:
            continue

        prev_result = await session.execute(
            select(MarketData.close)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
                MarketData.timestamp < latest.timestamp,
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        prev_close = prev_result.scalar() or latest.close

        market_status_result = await session.execute(
            select(MarketStatus).where(MarketStatus.exchange == instrument.exchange)
        )
        market_status = market_status_result.scalar_one_or_none()

        quotes.append(QuoteResponse(
            symbol=instrument.symbol,
            name=instrument.name,
            exchange=instrument.exchange.value,
            last_price=latest.close,
            change=latest.close - prev_close,
            change_percent=((latest.close - prev_close) / prev_close * 100) if prev_close else 0,
            open=latest.open,
            high=latest.high,
            low=latest.low,
            prev_close=prev_close,
            volume=latest.volume,
            vwap=latest.vwap,
            timestamp=latest.timestamp,
            is_market_open=market_status.is_open if market_status else False,
        ))

    # Get overall market status (NSE)
    market_status_result = await session.execute(
        select(MarketStatus).where(MarketStatus.exchange == Exchange.NSE)
    )
    market_status = market_status_result.scalar_one_or_none()

    return MarketOverviewResponse(
        indices=quotes,
        market_status=market_status or MarketStatusResponse(
            exchange="NSE",
            is_open=False,
            last_updated=datetime.now(UTC),
        ),
        timestamp=datetime.now(UTC),
    )


@router.get("/gainers", response_model=List[QuoteResponse])
async def get_top_gainers(
    exchange: Exchange = Query(Exchange.NSE),
    limit: int = Query(10, ge=1, le=50),
    session: AsyncSession = Depends(get_async_session),
):
    """Get top gainers."""
    # Get all active equity instruments for the exchange
    result = await session.execute(
        select(Instrument).where(
            Instrument.exchange == exchange,
            Instrument.instrument_type == InstrumentType.EQUITY,
            Instrument.is_active == True,
        )
    )
    instruments = result.scalars().all()

    gainers = []
    for instrument in instruments:
        result = await session.execute(
            select(MarketData)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
            )
            .order_by(desc(MarketData.timestamp))
            .limit(2)
        )
        data = list(result.scalars().all())
        if len(data) >= 2:
            latest, prev = data[0], data[1]
            change_pct = ((latest.close - prev.close) / prev.close * 100) if prev.close else 0
            if change_pct > 0:
                gainers.append((instrument, latest, change_pct))

    gainers.sort(key=lambda x: x[2], reverse=True)
    top_gainers = gainers[:limit]

    quotes = []
    for instrument, latest, change_pct in top_gainers:
        prev_result = await session.execute(
            select(MarketData.close)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
                MarketData.timestamp < latest.timestamp,
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        prev_close = prev_result.scalar() or latest.close

        market_status_result = await session.execute(
            select(MarketStatus).where(MarketStatus.exchange == instrument.exchange)
        )
        market_status = market_status_result.scalar_one_or_none()

        quotes.append(QuoteResponse(
            symbol=instrument.symbol,
            name=instrument.name,
            exchange=instrument.exchange.value,
            last_price=latest.close,
            change=latest.close - prev_close,
            change_percent=change_pct,
            open=latest.open,
            high=latest.high,
            low=latest.low,
            prev_close=prev_close,
            volume=latest.volume,
            vwap=latest.vwap,
            timestamp=latest.timestamp,
            is_market_open=market_status.is_open if market_status else False,
        ))

    return quotes


@router.get("/losers", response_model=List[QuoteResponse])
async def get_top_losers(
    exchange: Exchange = Query(Exchange.NSE),
    limit: int = Query(10, ge=1, le=50),
    session: AsyncSession = Depends(get_async_session),
):
    """Get top losers."""
    result = await session.execute(
        select(Instrument).where(
            Instrument.exchange == exchange,
            Instrument.instrument_type == InstrumentType.EQUITY,
            Instrument.is_active == True,
        )
    )
    instruments = result.scalars().all()

    losers = []
    for instrument in instruments:
        result = await session.execute(
            select(MarketData)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
            )
            .order_by(desc(MarketData.timestamp))
            .limit(2)
        )
        data = list(result.scalars().all())
        if len(data) >= 2:
            latest, prev = data[0], data[1]
            change_pct = ((latest.close - prev.close) / prev.close * 100) if prev.close else 0
            if change_pct < 0:
                losers.append((instrument, latest, change_pct))

    losers.sort(key=lambda x: x[2])
    top_losers = losers[:limit]

    quotes = []
    for instrument, latest, change_pct in top_losers:
        prev_result = await session.execute(
            select(MarketData.close)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
                MarketData.timestamp < latest.timestamp,
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        prev_close = prev_result.scalar() or latest.close

        market_status_result = await session.execute(
            select(MarketStatus).where(MarketStatus.exchange == instrument.exchange)
        )
        market_status = market_status_result.scalar_one_or_none()

        quotes.append(QuoteResponse(
            symbol=instrument.symbol,
            name=instrument.name,
            exchange=instrument.exchange.value,
            last_price=latest.close,
            change=latest.close - prev_close,
            change_percent=change_pct,
            open=latest.open,
            high=latest.high,
            low=latest.low,
            prev_close=prev_close,
            volume=latest.volume,
            vwap=latest.vwap,
            timestamp=latest.timestamp,
            is_market_open=market_status.is_open if market_status else False,
        ))

    return quotes


@router.get("/volume-shockers", response_model=List[QuoteResponse])
async def get_volume_shockers(
    exchange: Exchange = Query(Exchange.NSE),
    limit: int = Query(10, ge=1, le=50),
    session: AsyncSession = Depends(get_async_session),
):
    """Get stocks with unusual volume (volume shockers)."""
    result = await session.execute(
        select(Instrument).where(
            Instrument.exchange == exchange,
            Instrument.instrument_type == InstrumentType.EQUITY,
            Instrument.is_active == True,
        )
    )
    instruments = result.scalars().all()

    shockers = []
    for instrument in instruments:
        result = await session.execute(
            select(MarketData)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
            )
            .order_by(desc(MarketData.timestamp))
            .limit(21)  # 20 days for average + latest
        )
        data = list(result.scalars().all())
        if len(data) >= 2:
            latest = data[0]
            avg_volume = sum(d.volume for d in data[1:]) / len(data[1:]) if data[1:] else 0
            if avg_volume > 0 and latest.volume > avg_volume * 2:  # 2x average volume
                rel_volume = latest.volume / avg_volume
                shockers.append((instrument, latest, rel_volume))

    shockers.sort(key=lambda x: x[2], reverse=True)
    top_shockers = shockers[:limit]

    quotes = []
    for instrument, latest, rel_volume in top_shockers:
        prev_result = await session.execute(
            select(MarketData.close)
            .where(
                MarketData.instrument_id == instrument.id,
                MarketData.interval == "1d",
                MarketData.timestamp < latest.timestamp,
            )
            .order_by(desc(MarketData.timestamp))
            .limit(1)
        )
        prev_close = prev_result.scalar() or latest.close

        market_status_result = await session.execute(
            select(MarketStatus).where(MarketStatus.exchange == instrument.exchange)
        )
        market_status = market_status_result.scalar_one_or_none()

        quotes.append(QuoteResponse(
            symbol=instrument.symbol,
            name=instrument.name,
            exchange=instrument.exchange.value,
            last_price=latest.close,
            change=latest.close - prev_close,
            change_percent=((latest.close - prev_close) / prev_close * 100) if prev_close else 0,
            open=latest.open,
            high=latest.high,
            low=latest.low,
            prev_close=prev_close,
            volume=latest.volume,
            vwap=latest.vwap,
            timestamp=latest.timestamp,
            is_market_open=market_status.is_open if market_status else False,
        ))

    return quotes