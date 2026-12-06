"""
Notification Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID


class NotificationBase(BaseModel):
    """Base notification schema."""

    model_config = ConfigDict(from_attributes=True)

    type: str
    priority: str
    title: str
    message: str
    data: Optional[Dict[str, Any]] = None


class NotificationResponse(NotificationBase):
    """Notification response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    instrument_id: Optional[UUID] = None
    instrument_symbol: Optional[str] = None
    signal_id: Optional[UUID] = None
    news_id: Optional[UUID] = None

    channels: List[str]
    delivered_channels: Optional[List[str]] = None
    failed_channels: Optional[List[str]] = None
    delivery_attempts: int
    last_delivery_attempt: Optional[datetime] = None

    is_read: bool
    read_at: Optional[datetime] = None

    scheduled_for: Optional[datetime] = None
    expires_at: Optional[datetime] = None

    created_at: datetime


class NotificationListResponse(BaseModel):
    """Paginated notification list."""

    model_config = ConfigDict(from_attributes=True)

    notifications: List[NotificationResponse]
    total: int
    unread_count: int
    page: int
    page_size: int
    total_pages: int


class NotificationPreferenceBase(BaseModel):
    """Base notification preference schema."""

    model_config = ConfigDict(from_attributes=True)

    email_enabled: bool = True
    push_enabled: bool = True
    telegram_enabled: bool = False
    in_app_enabled: bool = True

    type_preferences: Optional[Dict[str, Any]] = None

    quiet_hours_start: Optional[str] = Field(None, pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    quiet_hours_end: Optional[str] = Field(None, pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    quiet_hours_timezone: str = "Asia/Kolkata"

    max_notifications_per_hour: int = Field(default=20, ge=1, le=100)
    max_notifications_per_day: int = Field(default=100, ge=1, le=500)

    market_hours_only: bool = False


class NotificationPreferenceUpdate(NotificationPreferenceBase):
    """Notification preference update schema."""


class NotificationPreferenceResponse(NotificationPreferenceBase):
    """Notification preference response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime


class PushSubscriptionCreate(BaseModel):
    """Push subscription creation schema."""

    endpoint: str
    p256dh_key: str
    auth_key: str
    user_agent: Optional[str] = None


class PushSubscriptionResponse(BaseModel):
    """Push subscription response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    endpoint: str
    created_at: datetime
    last_used_at: Optional[datetime] = None


class NotificationTemplateResponse(BaseModel):
    """Notification template response."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    type: str
    title_template: str
    message_template: str
    default_priority: str
    default_channels: List[str]
    is_active: bool


class MarkNotificationsReadRequest(BaseModel):
    """Mark notifications as read request."""

    notification_ids: Optional[List[UUID]] = None  # If None, mark all as read


class NotificationStats(BaseModel):
    """Notification statistics."""

    model_config = ConfigDict(from_attributes=True)

    total: int
    unread: int
    by_type: Dict[str, int]
    by_priority: Dict[str, int]
    delivery_success_rate: float