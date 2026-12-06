"""
Watchlist Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID

from app.schemas.market import InstrumentResponse


class WatchlistBase(BaseModel):
    """Base watchlist schema."""

    model_config = ConfigDict(from_attributes=True)

    name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = None
    is_public: bool = False


class WatchlistCreate(WatchlistBase):
    """Watchlist creation schema."""


class WatchlistUpdate(BaseModel):
    """Watchlist update schema."""

    model_config = ConfigDict(from_attributes=True)

    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    is_public: Optional[bool] = None
    sort_order: Optional[int] = None


class WatchlistResponse(WatchlistBase):
    """Watchlist response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    is_default: bool
    sort_order: int
    item_count: int = 0
    created_at: datetime
    updated_at: datetime


class WatchlistWithItemsResponse(WatchlistResponse):
    """Watchlist with items response."""

    items: List["WatchlistItemResponse"] = []


class WatchlistItemBase(BaseModel):
    """Base watchlist item schema."""

    model_config = ConfigDict(from_attributes=True)

    instrument_id: UUID
    sort_order: int = 0
    notes: Optional[str] = None
    alert_enabled: bool = False
    alert_conditions: Optional[str] = None


class WatchlistItemCreate(WatchlistItemBase):
    """Watchlist item creation schema."""


class WatchlistItemUpdate(BaseModel):
    """Watchlist item update schema."""

    model_config = ConfigDict(from_attributes=True)

    sort_order: Optional[int] = None
    notes: Optional[str] = None
    alert_enabled: Optional[bool] = None
    alert_conditions: Optional[str] = None


class WatchlistItemResponse(WatchlistItemBase):
    """Watchlist item response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    watchlist_id: UUID
    instrument: InstrumentResponse
    created_at: datetime


class BulkWatchlistItemCreate(BaseModel):
    """Bulk add items to watchlist."""

    instrument_ids: List[UUID] = Field(..., min_length=1, max_length=50)


class WatchlistReorder(BaseModel):
    """Watchlist item reorder."""

    item_orders: List[dict]  # [{"id": uuid, "sort_order": int}, ...]