"""
Watchlist endpoints.
"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import get_current_active_user
from app.models.watchlist import Watchlist, WatchlistItem
from app.models.market import Instrument
from app.models.user import User
from app.schemas.watchlist import (
    WatchlistCreate,
    WatchlistUpdate,
    WatchlistResponse,
    WatchlistWithItemsResponse,
    WatchlistItemCreate,
    WatchlistItemUpdate,
    WatchlistItemResponse,
    BulkWatchlistItemCreate,
    WatchlistReorder,
)

router = APIRouter()


@router.get("", response_model=List[WatchlistResponse])
async def list_watchlists(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """List user's watchlists."""
    result = await session.execute(
        select(Watchlist)
        .where(Watchlist.user_id == current_user.id)
        .order_by(Watchlist.is_default.desc(), Watchlist.sort_order)
    )
    watchlists = result.scalars().all()

    # Add item counts
    response = []
    for wl in watchlists:
        count_result = await session.execute(
            select(func.count(WatchlistItem.id)).where(WatchlistItem.watchlist_id == wl.id)
        )
        item_count = count_result.scalar() or 0
        response.append(WatchlistResponse(
            id=wl.id,
            user_id=wl.user_id,
            name=wl.name,
            description=wl.description,
            is_default=wl.is_default,
            is_public=wl.is_public,
            sort_order=wl.sort_order,
            item_count=item_count,
            created_at=wl.created_at,
            updated_at=wl.updated_at,
        ))

    return response


@router.post("", response_model=WatchlistResponse, status_code=status.HTTP_201_CREATED)
async def create_watchlist(
    watchlist: WatchlistCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Create a new watchlist."""
    # If this is the first watchlist, make it default
    count_result = await session.execute(
        select(func.count(Watchlist.id)).where(Watchlist.user_id == current_user.id)
    )
    is_first = count_result.scalar() == 0

    wl = Watchlist(
        user_id=current_user.id,
        name=watchlist.name,
        description=watchlist.description,
        is_default=is_first or watchlist.is_default,
        is_public=watchlist.is_public,
    )
    session.add(wl)
    await session.commit()
    await session.refresh(wl)

    return WatchlistResponse(
        id=wl.id,
        user_id=wl.user_id,
        name=wl.name,
        description=wl.description,
        is_default=wl.is_default,
        is_public=wl.is_public,
        sort_order=wl.sort_order,
        item_count=0,
        created_at=wl.created_at,
        updated_at=wl.updated_at,
    )


@router.get("/{watchlist_id}", response_model=WatchlistWithItemsResponse)
async def get_watchlist(
    watchlist_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get watchlist with items."""
    result = await session.execute(
        select(Watchlist)
        .options(selectinload(Watchlist.items).selectinload(WatchlistItem.instrument))
        .where(
            Watchlist.id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    wl = result.scalar_one_or_none()
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found")

    items = []
    for item in sorted(wl.items, key=lambda x: x.sort_order):
        items.append(WatchlistItemResponse(
            id=item.id,
            watchlist_id=item.watchlist_id,
            instrument_id=item.instrument_id,
            instrument=item.instrument,
            sort_order=item.sort_order,
            notes=item.notes,
            alert_enabled=item.alert_enabled,
            alert_conditions=item.alert_conditions,
            created_at=item.created_at,
        ))

    return WatchlistWithItemsResponse(
        id=wl.id,
        user_id=wl.user_id,
        name=wl.name,
        description=wl.description,
        is_default=wl.is_default,
        is_public=wl.is_public,
        sort_order=wl.sort_order,
        item_count=len(items),
        created_at=wl.created_at,
        updated_at=wl.updated_at,
        items=items,
    )


@router.patch("/{watchlist_id}", response_model=WatchlistResponse)
async def update_watchlist(
    watchlist_id: UUID,
    watchlist: WatchlistUpdate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Update watchlist."""
    result = await session.execute(
        select(Watchlist).where(
            Watchlist.id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    wl = result.scalar_one_or_none()
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found")

    update_data = watchlist.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(wl, field, value)

    # If setting as default, unset other defaults
    if watchlist.is_default:
        result = await session.execute(
            select(Watchlist).where(
                Watchlist.user_id == current_user.id,
                Watchlist.is_default == True,
                Watchlist.id != watchlist_id,
            )
        )
        for other in result.scalars().all():
            other.is_default = False

    wl.updated_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(wl)

    count_result = await session.execute(
        select(func.count(WatchlistItem.id)).where(WatchlistItem.watchlist_id == wl.id)
    )
    item_count = count_result.scalar() or 0

    return WatchlistResponse(
        id=wl.id,
        user_id=wl.user_id,
        name=wl.name,
        description=wl.description,
        is_default=wl.is_default,
        is_public=wl.is_public,
        sort_order=wl.sort_order,
        item_count=item_count,
        created_at=wl.created_at,
        updated_at=wl.updated_at,
    )


@router.delete("/{watchlist_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_watchlist(
    watchlist_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Delete watchlist."""
    result = await session.execute(
        select(Watchlist).where(
            Watchlist.id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    wl = result.scalar_one_or_none()
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found")

    if wl.is_default:
        raise HTTPException(status_code=400, detail="Cannot delete default watchlist")

    await session.delete(wl)
    await session.commit()


@router.post("/{watchlist_id}/items", response_model=WatchlistItemResponse, status_code=status.HTTP_201_CREATED)
async def add_watchlist_item(
    watchlist_id: UUID,
    item: WatchlistItemCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Add item to watchlist."""
    result = await session.execute(
        select(Watchlist).where(
            Watchlist.id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    wl = result.scalar_one_or_none()
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found")

    result = await session.execute(
        select(Instrument).where(Instrument.id == item.instrument_id)
    )
    instrument = result.scalar_one_or_none()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    # Check if already in watchlist
    result = await session.execute(
        select(WatchlistItem).where(
            WatchlistItem.watchlist_id == watchlist_id,
            WatchlistItem.instrument_id == item.instrument_id,
        )
    )
    if result.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Instrument already in watchlist")

    # Get max sort order
    result = await session.execute(
        select(func.max(WatchlistItem.sort_order)).where(WatchlistItem.watchlist_id == watchlist_id)
    )
    max_order = result.scalar() or 0

    watchlist_item = WatchlistItem(
        watchlist_id=watchlist_id,
        instrument_id=item.instrument_id,
        sort_order=item.sort_order or max_order + 1,
        notes=item.notes,
        alert_enabled=item.alert_enabled,
        alert_conditions=item.alert_conditions,
    )
    session.add(watchlist_item)
    await session.commit()
    await session.refresh(watchlist_item)

    return WatchlistItemResponse(
        id=watchlist_item.id,
        watchlist_id=watchlist_item.watchlist_id,
        instrument_id=watchlist_item.instrument_id,
        instrument=instrument,
        sort_order=watchlist_item.sort_order,
        notes=watchlist_item.notes,
        alert_enabled=watchlist_item.alert_enabled,
        alert_conditions=watchlist_item.alert_conditions,
        created_at=watchlist_item.created_at,
    )


@router.post("/{watchlist_id}/items/bulk", response_model=List[WatchlistItemResponse], status_code=status.HTTP_201_CREATED)
async def bulk_add_watchlist_items(
    watchlist_id: UUID,
    bulk: BulkWatchlistItemCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Bulk add items to watchlist."""
    result = await session.execute(
        select(Watchlist).where(
            Watchlist.id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    wl = result.scalar_one_or_none()
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found")

    result = await session.execute(
        select(Instrument).where(Instrument.id.in_(bulk.instrument_ids))
    )
    instruments = {i.id: i for i in result.scalars().all()}

    # Get existing items
    result = await session.execute(
        select(WatchlistItem.instrument_id).where(WatchlistItem.watchlist_id == watchlist_id)
    )
    existing_ids = set(result.scalars().all())

    # Get max sort order
    result = await session.execute(
        select(func.max(WatchlistItem.sort_order)).where(WatchlistItem.watchlist_id == watchlist_id)
    )
    max_order = result.scalar() or 0

    new_items = []
    for idx, inst_id in enumerate(bulk.instrument_ids):
        if inst_id in existing_ids or inst_id not in instruments:
            continue

        max_order += 1
        watchlist_item = WatchlistItem(
            watchlist_id=watchlist_id,
            instrument_id=inst_id,
            sort_order=max_order,
        )
        session.add(watchlist_item)
        new_items.append(WatchlistItemResponse(
            id=watchlist_item.id,
            watchlist_id=watchlist_item.watchlist_id,
            instrument_id=watchlist_item.instrument_id,
            instrument=instruments[inst_id],
            sort_order=watchlist_item.sort_order,
            notes=None,
            alert_enabled=False,
            alert_conditions=None,
            created_at=watchlist_item.created_at,
        ))

    await session.commit()
    return new_items


@router.patch("/{watchlist_id}/items/{item_id}", response_model=WatchlistItemResponse)
async def update_watchlist_item(
    watchlist_id: UUID,
    item_id: UUID,
    item: WatchlistItemUpdate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Update watchlist item."""
    result = await session.execute(
        select(WatchlistItem)
        .join(Watchlist)
        .where(
            WatchlistItem.id == item_id,
            WatchlistItem.watchlist_id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    watchlist_item = result.scalar_one_or_none()
    if not watchlist_item:
        raise HTTPException(status_code=404, detail="Item not found")

    update_data = item.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(watchlist_item, field, value)

    await session.commit()
    await session.refresh(watchlist_item)

    # Fetch instrument
    result = await session.execute(
        select(Instrument).where(Instrument.id == watchlist_item.instrument_id)
    )
    instrument = result.scalar_one()

    return WatchlistItemResponse(
        id=watchlist_item.id,
        watchlist_id=watchlist_item.watchlist_id,
        instrument_id=watchlist_item.instrument_id,
        instrument=instrument,
        sort_order=watchlist_item.sort_order,
        notes=watchlist_item.notes,
        alert_enabled=watchlist_item.alert_enabled,
        alert_conditions=watchlist_item.alert_conditions,
        created_at=watchlist_item.created_at,
    )


@router.delete("/{watchlist_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_watchlist_item(
    watchlist_id: UUID,
    item_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Remove item from watchlist."""
    result = await session.execute(
        select(WatchlistItem)
        .join(Watchlist)
        .where(
            WatchlistItem.id == item_id,
            WatchlistItem.watchlist_id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    watchlist_item = result.scalar_one_or_none()
    if not watchlist_item:
        raise HTTPException(status_code=404, detail="Item not found")

    await session.delete(watchlist_item)
    await session.commit()


@router.post("/{watchlist_id}/reorder", response_model=List[WatchlistItemResponse])
async def reorder_watchlist_items(
    watchlist_id: UUID,
    reorder: WatchlistReorder,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Reorder watchlist items."""
    result = await session.execute(
        select(Watchlist).where(
            Watchlist.id == watchlist_id,
            Watchlist.user_id == current_user.id,
        )
    )
    wl = result.scalar_one_or_none()
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found")

    # Update sort orders
    for order_info in reorder.item_orders:
        item_id = UUID(order_info["id"])
        sort_order = order_info["sort_order"]

        result = await session.execute(
            select(WatchlistItem).where(
                WatchlistItem.id == item_id,
                WatchlistItem.watchlist_id == watchlist_id,
            )
        )
        item = result.scalar_one_or_none()
        if item:
            item.sort_order = sort_order

    await session.commit()

    # Return updated items
    result = await session.execute(
        select(WatchlistItem)
        .options(selectinload(WatchlistItem.instrument))
        .where(WatchlistItem.watchlist_id == watchlist_id)
        .order_by(WatchlistItem.sort_order)
    )
    items = result.scalars().all()

    return [
        WatchlistItemResponse(
            id=item.id,
            watchlist_id=item.watchlist_id,
            instrument_id=item.instrument_id,
            instrument=item.instrument,
            sort_order=item.sort_order,
            notes=item.notes,
            alert_enabled=item.alert_enabled,
            alert_conditions=item.alert_conditions,
            created_at=item.created_at,
        )
        for item in items
    ]


from datetime import datetime, UTC