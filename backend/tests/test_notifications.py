import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock, patch


class TestNotificationEndpoints:
    """Tests for notification endpoints."""

    @pytest.mark.asyncio
    async def test_get_notifications(self, client: AsyncClient, auth_headers, db_session):
        """Test getting user notifications."""
        from app.models.notification import Notification
        from app.models.user import User

        user = await db_session.get(User, 1)
        notifications = [
            Notification(user_id=user.id, type="price_alert", title="Price Alert", message="RELIANCE crossed 2500", read=False),
            Notification(user_id=user.id, type="signal", title="New Signal", message="BUY signal for TCS", read=True),
        ]
        db_session.add_all(notifications)
        await db_session.commit()

        response = await client.get("/api/v1/notifications", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2
        assert data[0]["type"] == "price_alert"

    @pytest.mark.asyncio
    async def test_get_unread_count(self, client: AsyncClient, auth_headers, db_session):
        """Test getting unread notification count."""
        from app.models.notification import Notification
        from app.models.user import User

        user = await db_session.get(User, 1)
        notifications = [
            Notification(user_id=user.id, type="alert", title="Alert 1", message="Msg 1", read=False),
            Notification(user_id=user.id, type="alert", title="Alert 2", message="Msg 2", read=False),
            Notification(user_id=user.id, type="alert", title="Alert 3", message="Msg 3", read=True),
        ]
        db_session.add_all(notifications)
        await db_session.commit()

        response = await client.get("/api/v1/notifications/unread-count", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["count"] == 2

    @pytest.mark.asyncio
    async def test_mark_as_read(self, client: AsyncClient, auth_headers, db_session):
        """Test marking notification as read."""
        from app.models.notification import Notification
        from app.models.user import User

        user = await db_session.get(User, 1)
        notification = Notification(user_id=user.id, type="alert", title="Test", message="Test", read=False)
        db_session.add(notification)
        await db_session.commit()
        await db_session.refresh(notification)

        response = await client.patch(f"/api/v1/notifications/{notification.id}/read", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["read"] is True

    @pytest.mark.asyncio
    async def test_mark_all_as_read(self, client: AsyncClient, auth_headers, db_session):
        """Test marking all notifications as read."""
        from app.models.notification import Notification
        from app.models.user import User

        user = await db_session.get(User, 1)
        notifications = [
            Notification(user_id=user.id, type="alert", title="Alert 1", message="Msg 1", read=False),
            Notification(user_id=user.id, type="alert", title="Alert 2", message="Msg 2", read=False),
        ]
        db_session.add_all(notifications)
        await db_session.commit()

        response = await client.patch("/api/v1/notifications/read-all", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["updated"] == 2

    @pytest.mark.asyncio
    async def test_delete_notification(self, client: AsyncClient, auth_headers, db_session):
        """Test deleting a notification."""
        from app.models.notification import Notification
        from app.models.user import User

        user = await db_session.get(User, 1)
        notification = Notification(user_id=user.id, type="alert", title="Test", message="Test", read=True)
        db_session.add(notification)
        await db_session.commit()
        await db_session.refresh(notification)

        response = await client.delete(f"/api/v1/notifications/{notification.id}", headers=auth_headers)
        assert response.status_code == 200
        assert "deleted" in response.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_create_price_alert(self, client: AsyncClient, auth_headers):
        """Test creating a price alert."""
        response = await client.post(
            "/api/v1/notifications/price-alerts",
            json={
                "symbol": "RELIANCE",
                "condition": "above",
                "price": 2600,
            },
            headers=auth_headers
        )
        assert response.status_code == 201
        data = response.json()
        assert data["symbol"] == "RELIANCE"
        assert data["condition"] == "above"
        assert data["price"] == 2600

    @pytest.mark.asyncio
    async def test_get_price_alerts(self, client: AsyncClient, auth_headers, db_session):
        """Test getting user's price alerts."""
        from app.models.notification import PriceAlert
        from app.models.user import User

        user = await db_session.get(User, 1)
        alerts = [
            PriceAlert(user_id=user.id, symbol="RELIANCE", condition="above", price=2600, is_active=True),
            PriceAlert(user_id=user.id, symbol="TCS", condition="below", price=3400, is_active=True),
        ]
        db_session.add_all(alerts)
        await db_session.commit()

        response = await client.get("/api/v1/notifications/price-alerts", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2

    @pytest.mark.asyncio
    async def test_delete_price_alert(self, client: AsyncClient, auth_headers, db_session):
        """Test deleting a price alert."""
        from app.models.notification import PriceAlert
        from app.models.user import User

        user = await db_session.get(User, 1)
        alert = PriceAlert(user_id=user.id, symbol="RELIANCE", condition="above", price=2600, is_active=True)
        db_session.add(alert)
        await db_session.commit()
        await db_session.refresh(alert)

        response = await client.delete(f"/api/v1/notifications/price-alerts/{alert.id}", headers=auth_headers)
        assert response.status_code == 200
        assert "deleted" in response.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_notification_preferences(self, client: AsyncClient, auth_headers, db_session):
        """Test getting and updating notification preferences."""
        from app.models.notification import NotificationPreference
        from app.models.user import User

        user = await db_session.get(User, 1)
        pref = NotificationPreference(user_id=user.id, email_enabled=True, push_enabled=False, price_alerts=True, signal_alerts=True)
        db_session.add(pref)
        await db_session.commit()

        # Get preferences
        response = await client.get("/api/v1/notifications/preferences", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["email_enabled"] is True
        assert data["push_enabled"] is False

        # Update preferences
        response = await client.put(
            "/api/v1/notifications/preferences",
            json={"email_enabled": False, "push_enabled": True},
            headers=auth_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert data["email_enabled"] is False
        assert data["push_enabled"] is True


class TestNotificationService:
    """Tests for notification service."""

    @pytest.mark.asyncio
    async def test_create_notification(self):
        """Test creating a notification."""
        from app.services.notification import NotificationService
        from app.models.notification import Notification

        # This would test the service method directly
        # Mock database session
        pass

    @pytest.mark.asyncio
    async def test_send_push_notification(self):
        """Test sending push notification via WebSocket."""
        from app.services.notification import NotificationService

        service = NotificationService()

        # Mock WebSocket manager
        with patch("app.services.notification.websocket_manager") as mock_ws:
            mock_ws.send_personal_message = AsyncMock()

            await service.send_push_notification(
                user_id=1,
                title="Test",
                message="Test message",
                type="info",
            )

            mock_ws.send_personal_message.assert_called_once()

    @pytest.mark.asyncio
    async def test_check_price_alerts(self):
        """Test checking price alerts against current prices."""
        from app.services.notification import NotificationService

        service = NotificationService()

        # Mock database and price provider
        with patch("app.services.notification.get_db") as mock_db, \
             patch("app.services.notification.get_market_data_provider") as mock_provider:

            # Mock price alert
            mock_alert = AsyncMock()
            mock_alert.id = 1
            mock_alert.user_id = 1
            mock_alert.symbol = "RELIANCE"
            mock_alert.condition = "above"
            mock_alert.price = 2500
            mock_alert.is_active = True

            mock_db.return_value.__aenter__.return_value.execute.return_value.scalars.return_value.all.return_value = [mock_alert]

            # Mock current price
            mock_provider.return_value.get_quote = AsyncMock(return_value={"price": 2600})

            # Mock notification creation
            with patch.object(service, "create_notification", new=AsyncMock()) as mock_create:
                await service.check_price_alerts()

                mock_create.assert_called_once()