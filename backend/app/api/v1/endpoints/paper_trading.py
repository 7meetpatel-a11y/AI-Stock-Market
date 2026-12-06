"""
Paper trading endpoints.
"""
from datetime import datetime, UTC, timedelta
from typing import Optional, List
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from sqlalchemy.orm import selectinload
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import get_current_active_user
from app.models.paper_trading import PaperPortfolio, PaperTrade, PaperPosition, TradeType, TradeStatus
from app.models.market import Instrument
from app.models.user import User
from app.schemas.paper_trading import (
    PaperPortfolioResponse,
    PaperPortfolioCreate,
    PaperTradeCreate,
    PaperTradeUpdate,
    PaperTradeResponse,
    PaperTradeListResponse,
    PaperPositionResponse,
    PaperTradingStats,
)

router = APIRouter()


@router.get("/portfolios", response_model=List[PaperPortfolioResponse])
async def list_portfolios(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """List user's paper trading portfolios."""
    result = await session.execute(
        select(PaperPortfolio)
        .where(PaperPortfolio.user_id == current_user.id)
        .order_by(PaperPortfolio.created_at.desc())
    )
    return result.scalars().all()


@router.post("/portfolios", response_model=PaperPortfolioResponse, status_code=status.HTTP_201_CREATED)
async def create_portfolio(
    portfolio: PaperPortfolioCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new paper trading portfolio."""
    # Check if user already has a portfolio
    result = await session.execute(
        select(PaperPortfolio).where(PaperPortfolio.user_id == current_user.id)
    )
    existing = result.scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="User already has a portfolio")

    pf = PaperPortfolio(
        user_id=current_user.id,
        name=portfolio.name,
        initial_balance=portfolio.initial_balance,
        current_balance=portfolio.initial_balance,
        available_margin=portfolio.initial_balance,
    )
    session.add(pf)
    await session.commit()
    await session.refresh(pf)
    return pf


@router.get("/portfolios/{portfolio_id}", response_model=PaperPortfolioResponse)
async def get_portfolio(
    portfolio_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get portfolio details."""
    result = await session.execute(
        select(PaperPortfolio).where(
            PaperPortfolio.id == portfolio_id,
            PaperPortfolio.user_id == current_user.id,
        )
    )
    portfolio = result.scalar_one_or_none()
    if not portfolio:
        raise HTTPException(status_code=404, detail="Portfolio not found")
    return portfolio


@router.get("/portfolios/{portfolio_id}/summary", response_model=PaperPortfolioResponse)
async def get_portfolio_summary(
    portfolio_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get portfolio summary with current P&L."""
    result = await session.execute(
        select(PaperPortfolio).where(
            PaperPortfolio.id == portfolio_id,
            PaperPortfolio.user_id == current_user.id,
        )
    )
    portfolio = result.scalar_one_or_none()
    if not portfolio:
        raise HTTPException(status_code=404, detail="Portfolio not found")

    # Update unrealized P&L from positions
    result = await session.execute(
        select(PaperPosition).where(PaperPosition.portfolio_id == portfolio_id)
    )
    positions = result.scalars().all()

    unrealized_pnl = sum(p.unrealized_pnl for p in positions)
    portfolio.unrealized_pnl = unrealized_pnl
    portfolio.total_pnl = portfolio.realized_pnl + unrealized_pnl
    portfolio.current_balance = portfolio.initial_balance + portfolio.total_pnl
    portfolio.available_margin = portfolio.current_balance - portfolio.used_margin

    # Update win rate
    if portfolio.total_trades > 0:
        portfolio.win_rate = Decimal(portfolio.winning_trades) / Decimal(portfolio.total_trades)

    await session.commit()
    await session.refresh(portfolio)
    return portfolio


@router.post("/portfolios/{portfolio_id}/reset", response_model=PaperPortfolioResponse)
async def reset_portfolio(
    portfolio_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Reset portfolio to initial state."""
    result = await session.execute(
        select(PaperPortfolio).where(
            PaperPortfolio.id == portfolio_id,
            PaperPortfolio.user_id == current_user.id,
        )
    )
    portfolio = result.scalar_one_or_none()
    if not portfolio:
        raise HTTPException(status_code=404, detail="Portfolio not found")

    # Delete all trades and positions
    await session.execute(
        select(PaperTrade).where(PaperTrade.portfolio_id == portfolio_id).delete()
    )
    await session.execute(
        select(PaperPosition).where(PaperPosition.portfolio_id == portfolio_id).delete()
    )

    # Reset portfolio
    portfolio.current_balance = portfolio.initial_balance
    portfolio.available_margin = portfolio.initial_balance
    portfolio.used_margin = Decimal("0")
    portfolio.total_pnl = Decimal("0")
    portfolio.realized_pnl = Decimal("0")
    portfolio.unrealized_pnl = Decimal("0")
    portfolio.total_trades = 0
    portfolio.winning_trades = 0
    portfolio.losing_trades = 0
    portfolio.max_drawdown = Decimal("0")
    portfolio.sharpe_ratio = None
    portfolio.win_rate = None
    portfolio.updated_at = datetime.now(UTC)

    await session.commit()
    await session.refresh(portfolio)
    return portfolio


@router.get("/portfolios/{portfolio_id}/trades", response_model=PaperTradeListResponse)
async def list_trades(
    portfolio_id: UUID,
    status: Optional[TradeStatus] = Query(None),
    instrument_id: Optional[UUID] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """List trades for a portfolio."""
    # Verify portfolio ownership
    result = await session.execute(
        select(PaperPortfolio).where(
            PaperPortfolio.id == portfolio_id,
            PaperPortfolio.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Portfolio not found")

    query = select(PaperTrade).options(selectinload(PaperTrade.instrument)).where(
        PaperTrade.portfolio_id == portfolio_id
    )

    if status:
        query = query.where(PaperTrade.status == status)
    if instrument_id:
        query = query.where(PaperTrade.instrument_id == instrument_id)

    count_query = select(func.count()).select_from(query.subquery())
    total = await session.scalar(count_query) or 0

    query = query.order_by(desc(PaperTrade.ordered_at))
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    trades = result.scalars().all()

    return PaperTradeListResponse(
        trades=trades,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.post("/portfolios/{portfolio_id}/trades", response_model=PaperTradeResponse, status_code=status.HTTP_201_CREATED)
async def create_trade(
    portfolio_id: UUID,
    trade: PaperTradeCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Place a paper trade order."""
    # Verify portfolio
    result = await session.execute(
        select(PaperPortfolio).where(
            PaperPortfolio.id == portfolio_id,
            PaperPortfolio.user_id == current_user.id,
        )
    )
    portfolio = result.scalar_one_or_none()
    if not portfolio:
        raise HTTPException(status_code=404, detail="Portfolio not found")

    # Verify instrument
    result = await session.execute(
        select(Instrument).where(Instrument.id == trade.instrument_id)
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    # Check margin
    order_value = trade.order_price * trade.quantity
    required_margin = order_value  # Simplified: full cash required
    if portfolio.available_margin < required_margin:
        raise HTTPException(status_code=400, detail="Insufficient margin")

    # Create trade
    new_trade = PaperTrade(
        portfolio_id=portfolio_id,
        instrument_id=trade.instrument_id,
        trade_type=trade.trade_type,
        status=TradeStatus.PENDING,
        quantity=trade.quantity,
        order_price=trade.order_price,
        stop_loss=trade.stop_loss,
        target=trade.target,
        trailing_stop=trade.trailing_stop,
    )
    session.add(new_trade)

    # Reserve margin
    portfolio.used_margin += required_margin
    portfolio.available_margin -= required_margin

    await session.commit()
    await session.refresh(new_trade)

    # Simulate immediate fill (in production, this would be async)
    # For now, we'll fill at order price
    new_trade.status = TradeStatus.OPEN
    new_trade.filled_price = trade.order_price
    new_trade.filled_quantity = trade.quantity
    new_trade.filled_at = datetime.now(UTC)

    # Create/update position
    result = await session.execute(
        select(PaperPosition).where(
            PaperPosition.portfolio_id == portfolio_id,
            PaperPosition.instrument_id == trade.instrument_id,
            PaperPosition.trade_type == trade.trade_type,
        )
    )
    position = result.scalar_one_or_none()

    if position:
        # Update existing position
        total_qty = position.quantity + trade.quantity
        position.avg_entry_price = (
            (position.avg_entry_price * position.quantity + trade.order_price * trade.quantity)
            / total_qty
        )
        position.quantity = total_qty
        position.current_price = trade.order_price
        if trade.stop_loss:
            position.stop_loss = trade.stop_loss
        if trade.target:
            position.target = trade.target
        if trade.trailing_stop:
            position.trailing_stop = trade.trailing_stop
    else:
        # Create new position
        position = PaperPosition(
            portfolio_id=portfolio_id,
            instrument_id=trade.instrument_id,
            trade_type=trade.trade_type,
            quantity=trade.quantity,
            avg_entry_price=trade.order_price,
            current_price=trade.order_price,
            stop_loss=trade.stop_loss,
            target=trade.target,
            trailing_stop=trade.trailing_stop,
        )
        session.add(position)

    # Update portfolio stats
    portfolio.total_trades += 1
    portfolio.updated_at = datetime.now(UTC)

    await session.commit()
    await session.refresh(new_trade)
    return new_trade


@router.patch("/portfolios/{portfolio_id}/trades/{trade_id}", response_model=PaperTradeResponse)
async def update_trade(
    portfolio_id: UUID,
    trade_id: UUID,
    trade_update: PaperTradeUpdate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Update trade (stop loss, target, or cancel)."""
    result = await session.execute(
        select(PaperTrade).where(
            PaperTrade.id == trade_id,
            PaperTrade.portfolio_id == portfolio_id,
        )
    )
    trade = result.scalar_one_or_none()
    if not trade:
        raise HTTPException(status_code=404, detail="Trade not found")

    if trade.status not in [TradeStatus.PENDING, TradeStatus.OPEN]:
        raise HTTPException(status_code=400, detail="Cannot modify closed trade")

    update_data = trade_update.model_dump(exclude_unset=True)

    if "status" in update_data and update_data["status"] == TradeStatus.CANCELLED:
        if trade.status == TradeStatus.OPEN:
            # Release margin
            result = await session.execute(
                select(PaperPortfolio).where(PaperPortfolio.id == portfolio_id)
            )
            portfolio = result.scalar_one()
            order_value = trade.order_price * trade.quantity
            portfolio.used_margin -= order_value
            portfolio.available_margin += order_value

        trade.status = TradeStatus.CANCELLED
        trade.closed_at = datetime.now(UTC)

    if "stop_loss" in update_data:
        trade.stop_loss = update_data["stop_loss"]
    if "target" in update_data:
        trade.target = update_data["target"]
    if "trailing_stop" in update_data:
        trade.trailing_stop = update_data["trailing_stop"]

    # Update position if exists
    if trade.status == TradeStatus.OPEN:
        result = await session.execute(
            select(PaperPosition).where(
                PaperPosition.portfolio_id == portfolio_id,
                PaperPosition.instrument_id == trade.instrument_id,
                PaperPosition.trade_type == trade.trade_type,
            )
        )
        position = result.scalar_one_or_none()
        if position:
            if "stop_loss" in update_data:
                position.stop_loss = update_data["stop_loss"]
            if "target" in update_data:
                position.target = update_data["target"]
            if "trailing_stop" in update_data:
                position.trailing_stop = update_data["trailing_stop"]

    trade.updated_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(trade)
    return trade


@router.post("/portfolios/{portfolio_id}/trades/{trade_id}/close", response_model=PaperTradeResponse)
async def close_trade(
    portfolio_id: UUID,
    trade_id: UUID,
    exit_price: Decimal = Query(..., gt=0),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Close a paper trade at specified price."""
    result = await session.execute(
        select(PaperTrade).where(
            PaperTrade.id == trade_id,
            PaperTrade.portfolio_id == portfolio_id,
            PaperTrade.status == TradeStatus.OPEN,
        )
    )
    trade = result.scalar_one_or_none()
    if not trade:
        raise HTTPException(status_code=404, detail="Open trade not found")

    # Calculate P&L
    if trade.trade_type == TradeType.BUY:
        gross_pnl = (exit_price - trade.filled_price) * trade.quantity
    else:
        gross_pnl = (trade.filled_price - exit_price) * trade.quantity

    # Simple commission: 0.03% of turnover
    commission = (exit_price * trade.quantity) * Decimal("0.0003")
    taxes = commission * Decimal("0.18")  # 18% GST on commission
    net_pnl = gross_pnl - commission - taxes

    trade.status = TradeStatus.CLOSED
    trade.closed_at = datetime.now(UTC)
    trade.gross_pnl = gross_pnl
    trade.net_pnl = net_pnl
    trade.commission = commission
    trade.taxes = taxes

    # Update portfolio
    result = await session.execute(
        select(PaperPortfolio).where(PaperPortfolio.id == portfolio_id)
    )
    portfolio = result.scalar_one()
    portfolio.realized_pnl += net_pnl
    portfolio.total_pnl = portfolio.realized_pnl + portfolio.unrealized_pnl
    portfolio.current_balance = portfolio.initial_balance + portfolio.total_pnl
    portfolio.available_margin += (trade.filled_price * trade.quantity) + net_pnl
    portfolio.used_margin -= (trade.filled_price * trade.quantity)

    if net_pnl > 0:
        portfolio.winning_trades += 1
    else:
        portfolio.losing_trades += 1

    portfolio.updated_at = datetime.now(UTC)

    # Update position
    result = await session.execute(
        select(PaperPosition).where(
            PaperPosition.portfolio_id == portfolio_id,
            PaperPosition.instrument_id == trade.instrument_id,
            PaperPosition.trade_type == trade.trade_type,
        )
    )
    position = result.scalar_one_or_none()
    if position:
        position.quantity -= trade.quantity
        position.realized_pnl += net_pnl
        if position.quantity <= 0:
            await session.delete(position)

    await session.commit()
    await session.refresh(trade)
    return trade


@router.get("/portfolios/{portfolio_id}/positions", response_model=List[PaperPositionResponse])
async def get_positions(
    portfolio_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get open positions for a portfolio."""
    result = await session.execute(
        select(PaperPortfolio).where(
            PaperPortfolio.id == portfolio_id,
            PaperPortfolio.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Portfolio not found")

    result = await session.execute(
        select(PaperPosition)
        .options(selectinload(PaperPosition.instrument))
        .where(PaperPosition.portfolio_id == portfolio_id)
    )
    positions = result.scalars().all()

    # Update current prices and unrealized P&L
    for position in positions:
        # Get latest market price
        result = await session.execute(
            select(Instrument).where(Instrument.id == position.instrument_id)
        )
        instrument = result.scalar_one()
        position.current_price = instrument.current_price if hasattr(instrument, 'current_price') else position.avg_entry_price

        # Calculate unrealized P&L
        if position.trade_type == TradeType.BUY:
            position.unrealized_pnl = (position.current_price - position.avg_entry_price) * position.quantity
        else:
            position.unrealized_pnl = (position.avg_entry_price - position.current_price) * position.quantity

    await session.commit()

    return [
        PaperPositionResponse(
            id=p.id,
            portfolio_id=p.portfolio_id,
            instrument_id=p.instrument_id,
            trade_type=p.trade_type,
            quantity=p.quantity,
            avg_entry_price=p.avg_entry_price,
            current_price=p.current_price,
            stop_loss=p.stop_loss,
            target=p.target,
            trailing_stop=p.trailing_stop,
            unrealized_pnl=p.unrealized_pnl,
            realized_pnl=p.realized_pnl,
            unrealized_pnl_pct=(p.unrealized_pnl / (p.avg_entry_price * p.quantity) * 100) if p.avg_entry_price and p.quantity else Decimal("0"),
            opened_at=p.opened_at,
            updated_at=p.updated_at,
            instrument=p.instrument,
        )
        for p in positions
    ]


@router.get("/portfolios/{portfolio_id}/stats", response_model=PaperTradingStats)
async def get_trading_stats(
    portfolio_id: UUID,
    days: int = Query(30, ge=1, le=365),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get paper trading performance statistics."""
    result = await session.execute(
        select(PaperPortfolio).where(
            PaperPortfolio.id == portfolio_id,
            PaperPortfolio.user_id == current_user.id,
        )
    )
    portfolio = result.scalar_one_or_none()
    if not portfolio:
        raise HTTPException(status_code=404, detail="Portfolio not found")

    from_date = datetime.now(UTC) - timedelta(days=days)

    result = await session.execute(
        select(PaperTrade)
        .where(
            PaperTrade.portfolio_id == portfolio_id,
            PaperTrade.status == TradeStatus.CLOSED,
            PaperTrade.closed_at >= from_date,
        )
        .order_by(PaperTrade.closed_at)
    )
    trades = result.scalars().all()

    if not trades:
        return PaperTradingStats(
            portfolio_id=portfolio_id,
            period_start=from_date,
            period_end=datetime.now(UTC),
            total_trades=0,
            winning_trades=0,
            losing_trades=0,
            win_rate=Decimal("0"),
            total_pnl=Decimal("0"),
            total_pnl_pct=Decimal("0"),
            avg_win=Decimal("0"),
            avg_loss=Decimal("0"),
            profit_factor=Decimal("0"),
            sharpe_ratio=None,
            max_drawdown=Decimal("0"),
            max_drawdown_pct=Decimal("0"),
            monthly_returns=[],
        )

    winning = [t for t in trades if (t.net_pnl or 0) > 0]
    losing = [t for t in trades if (t.net_pnl or 0) <= 0]

    total_pnl = sum(t.net_pnl or 0 for t in trades)
    total_pnl_pct = (total_pnl / portfolio.initial_balance) * 100

    avg_win = sum(t.net_pnl for t in winning) / len(winning) if winning else Decimal("0")
    avg_loss = sum(t.net_pnl for t in losing) / len(losing) if losing else Decimal("0")

    gross_profit = sum(t.net_pnl for t in winning)
    gross_loss = abs(sum(t.net_pnl for t in losing))
    profit_factor = gross_profit / gross_loss if gross_loss > 0 else Decimal("0")

    # Monthly returns
    monthly = {}
    for t in trades:
        if t.closed_at:
            month_key = t.closed_at.strftime("%Y-%m")
            monthly[month_key] = monthly.get(month_key, Decimal("0")) + (t.net_pnl or 0)

    monthly_returns = [
        {"month": k, "return": float(v / portfolio.initial_balance * 100)}
        for k, v in sorted(monthly.items())
    ]

    return PaperTradingStats(
        portfolio_id=portfolio_id,
        period_start=from_date,
        period_end=datetime.now(UTC),
        total_trades=len(trades),
        winning_trades=len(winning),
        losing_trades=len(losing),
        win_rate=Decimal(len(winning)) / Decimal(len(trades)) if trades else Decimal("0"),
        total_pnl=total_pnl,
        total_pnl_pct=total_pnl_pct,
        avg_win=avg_win,
        avg_loss=avg_loss,
        profit_factor=profit_factor,
        sharpe_ratio=portfolio.sharpe_ratio,
        max_drawdown=portfolio.max_drawdown,
        max_drawdown_pct=(portfolio.max_drawdown / portfolio.initial_balance * 100) if portfolio.initial_balance else Decimal("0"),
        best_trade=max(trades, key=lambda t: t.net_pnl or 0) if trades else None,
        worst_trade=min(trades, key=lambda t: t.net_pnl or 0) if trades else None,
        monthly_returns=monthly_returns,
    )