"""
Notification endpoints.
"""
from datetime import datetime, UTC
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, update
from uuid import UUID

from app.core.database import get_async_session
from app.api.deps import get_current_active_user
from app.models.notification import Notification, NotificationType, UserNotificationPreference
from app.models.user import PushSubscription
from app.models.user import User
from app.schemas.notification import (
    NotificationResponse,
    NotificationListResponse,
    NotificationPreferenceUpdate,
    NotificationPreferenceResponse,
    PushSubscriptionCreate,
    PushSubscriptionResponse,
    MarkNotificationsReadRequest,
    NotificationStats,
)

router = APIRouter()


@router.get("", response_model=NotificationListResponse)
async def list_notifications(
    unread_only: bool = Query(False),
    type: Optional[NotificationType] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """List user notifications."""
    query = select(Notification).where(Notification.user_id == current_user.id)

    if unread_only:
        query = query.where(Notification.is_read == False)
    if type:
        query = query.where(Notification.type == type)

    count_query = select(func.count()).select_from(query.subquery())
    total = await session.scalar(count_query) or 0
    unread_count = await session.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id,
            Notification.is_read == False,
        )
    ) or 0

    query = query.order_by(desc(Notification.created_at))
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size)

    result = await session.execute(query)
    notifications = result.scalars().all()

    return NotificationListResponse(
        notifications=notifications,
        total=total,
        unread_count=unread_count,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.get("/stats", response_model=NotificationStats)
async def get_notification_stats(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get notification statistics."""
    result = await session.execute(
        select(Notification.type, func.count(Notification.id))
        .where(Notification.user_id == current_user.id)
        .group_by(Notification.type)
    )
    by_type = {t.value: c for t, c in result.all()}

    result = await session.execute(
        select(Notification.priority, func.count(Notification.id))
        .where(Notification.user_id == current_user.id)
        .group_by(Notification.priority)
    )
    by_priority = {p.value: c for p, c in result.all()}

    total = sum(by_type.values())
    unread = await session.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id,
            Notification.is_read == False,
        )
    ) or 0

    # Delivery success rate (simplified)
    delivered = await session.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id,
            Notification.delivered_channels.is_not(None),
        )
    ) or 0
    delivery_rate = delivered / total if total > 0 else 0

    return NotificationStats(
        total=total,
        unread=unread,
        by_type=by_type,
        by_priority=by_priority,
        delivery_success_rate=delivery_rate,
    )


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def mark_notification_read(
    notification_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Mark a notification as read."""
    result = await session.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == current_user.id,
        )
    )
    notification = result.scalar_one_or_none()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    notification.is_read = True
    notification.read_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(notification)
    return notification


@router.post("/read", response_model=dict)
async def mark_notifications_read(
    request: MarkNotificationsReadRequest,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Mark multiple notifications as read."""
    query = select(Notification).where(
        Notification.user_id == current_user.id,
        Notification.is_read == False,
    )

    if request.notification_ids:
        query = query.where(Notification.id.in_(request.notification_ids))

    result = await session.execute(query)
    notifications = result.scalars().all()

    count = 0
    for n in notifications:
        n.is_read = True
        n.read_at = datetime.now(UTC)
        count += 1

    await session.commit()

    return {"marked_read": count}


@router.delete("/{notification_id}", status_code=204)
async def delete_notification(
    notification_id: UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a notification."""
    result = await session.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == current_user.id,
        )
    )
    notification = result.scalar_one_or_none()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    await session.delete(notification)
    await session.commit()


@router.get("/preferences", response_model=NotificationPreferenceResponse)
async def get_notification_preferences(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get user notification preferences."""
    result = await session.execute(
        select(UserNotificationPreference).where(
            UserNotificationPreference.user_id == current_user.id,
        )
    )
    prefs = result.scalar_one_or_none()

    if not prefs:
        # Create default preferences
        prefs = UserNotificationPreference(user_id=current_user.id)
        session.add(prefs)
        await session.commit()
        await session.refresh(prefs)

    return prefs


@router.patch("/preferences", response_model=NotificationPreferenceResponse)
async def update_notification_preferences(
    prefs_update: NotificationPreferenceUpdate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Update user notification preferences."""
    result = await session.execute(
        select(UserNotificationPreference).where(
            UserNotificationPreference.user_id == current_user.id,
        )
    )
    prefs = result.scalar_one_or_none()

    if not prefs:
        prefs = UserNotificationPreference(user_id=current_user.id)
        session.add(prefs)

    update_data = prefs_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(prefs, field, value)

    prefs.updated_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(prefs)
    return prefs


@router.post("/push/subscribe", response_model=PushSubscriptionResponse, status_code=201)
async def subscribe_push(
    subscription: PushSubscriptionCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Subscribe to push notifications."""
    result = await session.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id,
            PushSubscription.endpoint == subscription.endpoint,
        )
    )
    existing = result.scalar_one_or_none()

    if existing:
        existing.last_used_at = datetime.now(UTC)
        existing.user_agent = subscription.user_agent
        await session.commit()
        await session.refresh(existing)
        return existing

    push_sub = PushSubscription(
        user_id=current_user.id,
        endpoint=subscription.endpoint,
        p256dh_key=subscription.p256dh_key,
        auth_key=subscription.auth_key,
        user_agent=subscription.user_agent,
    )
    session.add(push_sub)
    await session.commit()
    await session.refresh(push_sub)
    return push_sub


@router.delete("/push/unsubscribe", status_code=204)
async def unsubscribe_push(
    endpoint: str = Query(...),
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Unsubscribe from push notifications."""
    result = await session.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id,
            PushSubscription.endpoint == endpoint,
        )
    )
    push_sub = result.scalar_one_or_none()
    if push_sub:
        await session.delete(push_sub)
        await session.commit()


@router.get("/push/subscriptions", response_model=List[PushSubscriptionResponse])
async def get_push_subscriptions(
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(get_current_active_user),
):
    """Get user's push subscriptions."""
    result = await session.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id,
        ).order_by(PushSubscription.created_at.desc())
    )
    return result.scalars().all()