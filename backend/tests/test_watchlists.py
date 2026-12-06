import pytest
from httpx import AsyncClient


class TestWatchlistEndpoints:
    """Tests for watchlist endpoints."""

    @pytest.mark.asyncio
    async def test_get_watchlists(self, client: AsyncClient, auth_headers, db_session):
        """Test getting user's watchlists."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        watchlist1 = Watchlist(user_id=user.id, name="My Portfolio", symbols=["RELIANCE", "TCS"])
        watchlist2 = Watchlist(user_id=user.id, name="Tech Stocks", symbols=["INFY", "WIPRO"])
        db_session.add_all([watchlist1, watchlist2])
        await db_session.commit()

        response = await client.get("/api/v1/watchlists", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2
        assert data[0]["name"] == "My Portfolio"

    @pytest.mark.asyncio
    async def test_create_watchlist(self, client: AsyncClient, auth_headers):
        """Test creating a new watchlist."""
        response = await client.post(
            "/api/v1/watchlists",
            json={"name": "New Watchlist"},
            headers=auth_headers
        )
        assert response.status_code == 201
        data = response.json()
        assert data["name"] == "New Watchlist"
        assert "id" in data
        assert data["symbols"] == []

    @pytest.mark.asyncio
    async def test_create_watchlist_duplicate_name(self, client: AsyncClient, auth_headers, db_session):
        """Test creating watchlist with duplicate name."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        existing = Watchlist(user_id=user.id, name="My Watchlist", symbols=[])
        db_session.add(existing)
        await db_session.commit()

        response = await client.post(
            "/api/v1/watchlists",
            json={"name": "My Watchlist"},
            headers=auth_headers
        )
        assert response.status_code == 400
        assert "already exists" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_get_watchlist(self, client: AsyncClient, auth_headers, db_session):
        """Test getting a specific watchlist with quotes."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        watchlist = Watchlist(user_id=user.id, name="Test Watchlist", symbols=["RELIANCE", "TCS"])
        db_session.add(watchlist)
        await db_session.commit()
        await db_session.refresh(watchlist)

        with patch("app.api.v1.endpoints.watchlists.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quotes = AsyncMock(return_value=[
                {"symbol": "RELIANCE", "price": 2500, "change": 50},
                {"symbol": "TCS", "price": 3500, "change": -20},
            ])

            response = await client.get(f"/api/v1/watchlists/{watchlist.id}", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert data["name"] == "Test Watchlist"
            assert len(data["symbols"]) == 2

    @pytest.mark.asyncio
    async def test_get_watchlist_not_found(self, client: AsyncClient, auth_headers):
        """Test getting non-existent watchlist."""
        response = await client.get("/api/v1/watchlists/999", headers=auth_headers)
        assert response.status_code == 404

    @pytest.mark.asyncio
    async def test_add_symbol_to_watchlist(self, client: AsyncClient, auth_headers, db_session):
        """Test adding symbol to watchlist."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        watchlist = Watchlist(user_id=user.id, name="Test Watchlist", symbols=["RELIANCE"])
        db_session.add(watchlist)
        await db_session.commit()
        await db_session.refresh(watchlist)

        response = await client.post(
            f"/api/v1/watchlists/{watchlist.id}/symbols",
            json={"symbol": "TCS"},
            headers=auth_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert "TCS" in data["symbols"]

    @pytest.mark.asyncio
    async def test_add_duplicate_symbol(self, client: AsyncClient, auth_headers, db_session):
        """Test adding duplicate symbol to watchlist."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        watchlist = Watchlist(user_id=user.id, name="Test Watchlist", symbols=["RELIANCE"])
        db_session.add(watchlist)
        await db_session.commit()
        await db_session.refresh(watchlist)

        response = await client.post(
            f"/api/v1/watchlists/{watchlist.id}/symbols",
            json={"symbol": "RELIANCE"},
            headers=auth_headers
        )
        assert response.status_code == 400
        assert "already in watchlist" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_remove_symbol_from_watchlist(self, client: AsyncClient, auth_headers, db_session):
        """Test removing symbol from watchlist."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        watchlist = Watchlist(user_id=user.id, name="Test Watchlist", symbols=["RELIANCE", "TCS"])
        db_session.add(watchlist)
        await db_session.commit()
        await db_session.refresh(watchlist)

        response = await client.delete(
            f"/api/v1/watchlists/{watchlist.id}/symbols/RELIANCE",
            headers=auth_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert "RELIANCE" not in data["symbols"]
        assert "TCS" in data["symbols"]

    @pytest.mark.asyncio
    async def test_remove_nonexistent_symbol(self, client: AsyncClient, auth_headers, db_session):
        """Test removing symbol not in watchlist."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        watchlist = Watchlist(user_id=user.id, name="Test Watchlist", symbols=["RELIANCE"])
        db_session.add(watchlist)
        await db_session.commit()
        await db_session.refresh(watchlist)

        response = await client.delete(
            f"/api/v1/watchlists/{watchlist.id}/symbols/TCS",
            headers=auth_headers
        )
        assert response.status_code == 404

    @pytest.mark.asyncio
    async def test_delete_watchlist(self, client: AsyncClient, auth_headers, db_session):
        """Test deleting a watchlist."""
        from app.models.watchlist import Watchlist
        from app.models.user import User

        user = await db_session.get(User, 1)
        watchlist = Watchlist(user_id=user.id, name="Test Watchlist", symbols=["RELIANCE"])
        db_session.add(watchlist)
        await db_session.commit()
        await db_session.refresh(watchlist)

        response = await client.delete(f"/api/v1/watchlists/{watchlist.id}", headers=auth_headers)
        assert response.status_code == 200
        assert "deleted" in response.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_unauthorized_access(self, client: AsyncClient):
        """Test accessing watchlists without authentication."""
        response = await client.get("/api/v1/watchlists")
        assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_cross_user_access(self, client: AsyncClient, auth_headers, db_session, test_admin):
        """Test user cannot access another user's watchlist."""
        from app.models.watchlist import Watchlist

        watchlist = Watchlist(user_id=test_admin.id, name="Admin Watchlist", symbols=["RELIANCE"])
        db_session.add(watchlist)
        await db_session.commit()
        await db_session.refresh(watchlist)

        response = await client.get(f"/api/v1/watchlists/{watchlist.id}", headers=auth_headers)
        assert response.status_code == 404  # Should not find other user's watchlist