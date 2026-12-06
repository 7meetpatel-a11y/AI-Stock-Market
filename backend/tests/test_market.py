import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock, patch


class TestMarketEndpoints:
    """Tests for market data endpoints."""

    @pytest.mark.asyncio
    async def test_get_indices(self, client: AsyncClient, auth_headers):
        """Test getting market indices."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_indices = AsyncMock(return_value=[
                {"symbol": "NIFTY 50", "price": 22000, "change": 150, "change_percent": 0.68},
                {"symbol": "SENSEX", "price": 73000, "change": -50, "change_percent": -0.07},
            ])

            response = await client.get("/api/v1/market/indices", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2
            assert data[0]["symbol"] == "NIFTY 50"

    @pytest.mark.asyncio
    async def test_get_quote(self, client: AsyncClient, auth_headers):
        """Test getting single stock quote."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value={
                "symbol": "RELIANCE",
                "price": 2500,
                "change": 50,
                "change_percent": 2.0,
                "volume": 1000000,
            })

            response = await client.get("/api/v1/market/quote/RELIANCE", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert data["symbol"] == "RELIANCE"
            assert data["price"] == 2500

    @pytest.mark.asyncio
    async def test_get_quote_not_found(self, client: AsyncClient, auth_headers):
        """Test getting quote for invalid symbol."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value=None)

            response = await client.get("/api/v1/market/quote/INVALID", headers=auth_headers)
            assert response.status_code == 404

    @pytest.mark.asyncio
    async def test_get_quotes_batch(self, client: AsyncClient, auth_headers):
        """Test getting multiple quotes."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quotes = AsyncMock(return_value=[
                {"symbol": "RELIANCE", "price": 2500, "change": 50},
                {"symbol": "TCS", "price": 3500, "change": -20},
            ])

            response = await client.get(
                "/api/v1/market/quotes?symbols=RELIANCE,TCS",
                headers=auth_headers
            )
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2

    @pytest.mark.asyncio
    async def test_get_historical_data(self, client: AsyncClient, auth_headers):
        """Test getting historical data."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_historical_data = AsyncMock(return_value=[
                {"timestamp": "2024-01-15T09:15:00Z", "open": 2480, "high": 2520, "low": 2470, "close": 2500, "volume": 100000},
                {"timestamp": "2024-01-15T09:30:00Z", "open": 2500, "high": 2510, "low": 2490, "close": 2505, "volume": 80000},
            ])

            response = await client.get(
                "/api/v1/market/historical/RELIANCE?interval=1D&period=1d",
                headers=auth_headers
            )
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2
            assert data[0]["symbol"] == "RELIANCE"

    @pytest.mark.asyncio
    async def test_get_market_status(self, client: AsyncClient, auth_headers):
        """Test getting market status."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_market_status = AsyncMock(return_value={
                "is_open": True,
                "status": "open",
                "next_open": None,
                "next_close": "2024-01-15T10:00:00Z",
            })

            response = await client.get("/api/v1/market/status", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert data["is_open"] is True
            assert data["status"] == "open"

    @pytest.mark.asyncio
    async def test_search_symbols(self, client: AsyncClient, auth_headers):
        """Test searching symbols."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.search_symbols = AsyncMock(return_value=[
                {"symbol": "RELIANCE", "name": "Reliance Industries Ltd", "exchange": "NSE"},
                {"symbol": "RELINFRA", "name": "Reliance Infrastructure Ltd", "exchange": "NSE"},
            ])

            response = await client.get("/api/v1/market/search?q=RELI", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2
            assert data[0]["symbol"] == "RELIANCE"

    @pytest.mark.asyncio
    async def test_get_top_gainers(self, client: AsyncClient, auth_headers):
        """Test getting top gainers."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_top_gainers = AsyncMock(return_value=[
                {"symbol": "RELIANCE", "price": 2500, "change_percent": 5.0},
                {"symbol": "TCS", "price": 3500, "change_percent": 3.5},
            ])

            response = await client.get("/api/v1/market/gainers?limit=10", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2

    @pytest.mark.asyncio
    async def test_get_top_losers(self, client: AsyncClient, auth_headers):
        """Test getting top losers."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_top_losers = AsyncMock(return_value=[
                {"symbol": "INFY", "price": 1400, "change_percent": -4.0},
                {"symbol": "WIPRO", "price": 400, "change_percent": -3.2},
            ])

            response = await client.get("/api/v1/market/losers?limit=10", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2

    @pytest.mark.asyncio
    async def test_get_most_active(self, client: AsyncClient, auth_headers):
        """Test getting most active stocks."""
        with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_most_active = AsyncMock(return_value=[
                {"symbol": "RELIANCE", "price": 2500, "volume": 5000000},
                {"symbol": "TCS", "price": 3500, "volume": 3000000},
            ])

            response = await client.get("/api/v1/market/active?limit=10", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2