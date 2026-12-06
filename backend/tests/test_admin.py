import pytest
from httpx import AsyncClient


class TestAdminEndpoints:
    """Tests for admin endpoints."""

    @pytest.mark.asyncio
    async def test_get_dashboard_stats(self, client: AsyncClient, admin_headers, db_session):
        """Test getting admin dashboard statistics."""
        from app.models.user import User
        from app.models.prediction import Prediction
        from app.models.signal import Signal
        from app.models.news import NewsArticle

        # Create test data
        users = [
            User(email="user1@example.com", full_name="User 1", hashed_password="hash", is_verified=True),
            User(email="user2@example.com", full_name="User 2", hashed_password="hash", is_verified=True),
            User(email="user3@example.com", full_name="User 3", hashed_password="hash", is_verified=False),
        ]
        db_session.add_all(users)
        await db_session.commit()

        response = await client.get("/api/v1/admin/stats", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        assert "total_users" in data
        assert "verified_users" in data
        assert "total_predictions" in data
        assert "total_signals" in data
        assert "total_news" in data

    @pytest.mark.asyncio
    async def test_get_all_users(self, client: AsyncClient, admin_headers, db_session):
        """Test getting all users with pagination."""
        from app.models.user import User

        users = [
            User(email=f"user{i}@example.com", full_name=f"User {i}", hashed_password="hash", is_verified=True)
            for i in range(5)
        ]
        db_session.add_all(users)
        await db_session.commit()

        response = await client.get("/api/v1/admin/users?page=1&size=10", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        assert "items" in data
        assert "total" in data
        assert "page" in data
        assert "size" in data
        assert len(data["items"]) == 5

    @pytest.mark.asyncio
    async def test_get_user_detail(self, client: AsyncClient, admin_headers, test_user):
        """Test getting specific user detail."""
        response = await client.get(f"/api/v1/admin/users/{test_user.id}", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == test_user.id
        assert data["email"] == test_user.email

    @pytest.mark.asyncio
    async def test_update_user_role(self, client: AsyncClient, admin_headers, test_user):
        """Test updating user role."""
        response = await client.patch(
            f"/api/v1/admin/users/{test_user.id}",
            json={"role": "premium"},
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert data["role"] == "premium"

    @pytest.mark.asyncio
    async def test_delete_user(self, client: AsyncClient, admin_headers, test_user):
        """Test deleting a user."""
        response = await client.delete(f"/api/v1/admin/users/{test_user.id}", headers=admin_headers)
        assert response.status_code == 200
        assert "deleted" in response.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_cannot_delete_self(self, client: AsyncClient, admin_headers, test_admin):
        """Test admin cannot delete themselves."""
        response = await client.delete(f"/api/v1/admin/users/{test_admin.id}", headers=admin_headers)
        assert response.status_code == 400
        assert "cannot delete yourself" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_get_system_health(self, client: AsyncClient, admin_headers):
        """Test getting system health status."""
        response = await client.get("/api/v1/admin/health", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        assert "database" in data
        assert "redis" in data
        assert "celery" in data
        assert "disk_usage" in data

    @pytest.mark.asyncio
    async def test_get_audit_logs(self, client: AsyncClient, admin_headers, db_session):
        """Test getting audit logs."""
        from app.models.audit import AuditLog
        from app.models.user import User

        user = await db_session.get(User, 1)
        logs = [
            AuditLog(user_id=user.id, action="login", resource="auth", details={"ip": "127.0.0.1"}),
            AuditLog(user_id=user.id, action="create_portfolio", resource="paper_trading", details={"portfolio_id": 1}),
        ]
        db_session.add_all(logs)
        await db_session.commit()

        response = await client.get("/api/v1/admin/audit-logs?page=1&size=50", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        assert "items" in data
        assert len(data["items"]) == 2

    @pytest.mark.asyncio
    async def test_trigger_model_retraining(self, client: AsyncClient, admin_headers):
        """Test triggering model retraining."""
        with patch("app.api.v1.endpoints.admin.trigger_model_training") as mock_task:
            mock_task.delay = AsyncMock()

            response = await client.post(
                "/api/v1/admin/retrain-models",
                json={"symbols": ["RELIANCE", "TCS"], "horizons": ["1D", "1W"]},
                headers=admin_headers
            )
            assert response.status_code == 200
            assert "triggered" in response.json()["message"].lower()
            mock_task.delay.assert_called_once()

    @pytest.mark.asyncio
    async def test_clear_cache(self, client: AsyncClient, admin_headers):
        """Test clearing Redis cache."""
        with patch("app.api.v1.endpoints.admin.redis_client") as mock_redis:
            mock_redis.flushdb = AsyncMock()

            response = await client.post("/api/v1/admin/clear-cache", headers=admin_headers)
            assert response.status_code == 200
            assert "cleared" in response.json()["message"].lower()
            mock_redis.flushdb.assert_called_once()

    @pytest.mark.asyncio
    async def test_unauthorized_access(self, client: AsyncClient, auth_headers):
        """Test regular user cannot access admin endpoints."""
        response = await client.get("/api/v1/admin/stats", headers=auth_headers)
        assert response.status_code == 403

    @pytest.mark.asyncio
    async def test_unauthenticated_access(self, client: AsyncClient):
        """Test unauthenticated access to admin endpoints."""
        response = await client.get("/api/v1/admin/stats")
        assert response.status_code == 401