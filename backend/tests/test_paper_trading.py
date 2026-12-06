import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock, patch
from decimal import Decimal


class TestPaperTradingEndpoints:
    """Tests for paper trading endpoints."""

    @pytest.mark.asyncio
    async def test_get_portfolios(self, client: AsyncClient, auth_headers, db_session):
        """Test getting user's portfolios."""
        from app.models.paper_trading import Portfolio
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio1 = Portfolio(user_id=user.id, name="Main Portfolio", initial_capital=Decimal("1000000"))
        portfolio2 = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("500000"))
        db_session.add_all([portfolio1, portfolio2])
        await db_session.commit()

        response = await client.get("/api/v1/paper-trading/portfolios", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2
        assert data[0]["name"] == "Main Portfolio"
        assert float(data[0]["initial_capital"]) == 1000000

    @pytest.mark.asyncio
    async def test_create_portfolio(self, client: AsyncClient, auth_headers):
        """Test creating a new portfolio."""
        response = await client.post(
            "/api/v1/paper-trading/portfolios",
            json={"name": "New Portfolio", "initial_capital": 100000},
            headers=auth_headers
        )
        assert response.status_code == 201
        data = response.json()
        assert data["name"] == "New Portfolio"
        assert float(data["initial_capital"]) == 100000
        assert "id" in data

    @pytest.mark.asyncio
    async def test_create_portfolio_invalid_capital(self, client: AsyncClient, auth_headers):
        """Test creating portfolio with invalid capital."""
        response = await client.post(
            "/api/v1/paper-trading/portfolios",
            json={"name": "Test", "initial_capital": -1000},
            headers=auth_headers
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_get_portfolio(self, client: AsyncClient, auth_headers, db_session):
        """Test getting portfolio with positions and P&L."""
        from app.models.paper_trading import Portfolio, Position
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        position = Position(
            portfolio_id=portfolio.id,
            symbol="RELIANCE",
            quantity=100,
            avg_price=Decimal("2450"),
        )
        db_session.add(position)
        await db_session.commit()

        with patch("app.api.v1.endpoints.paper_trading.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value={
                "symbol": "RELIANCE",
                "price": 2500,
            })

            response = await client.get(f"/api/v1/paper-trading/portfolios/{portfolio.id}", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert data["name"] == "Test Portfolio"
            assert len(data["positions"]) == 1
            assert data["positions"][0]["symbol"] == "RELIANCE"
            assert float(data["positions"][0]["unrealized_pnl"]) > 0

    @pytest.mark.asyncio
    async def test_place_market_buy_order(self, client: AsyncClient, auth_headers, db_session):
        """Test placing a market buy order."""
        from app.models.paper_trading import Portfolio
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        with patch("app.api.v1.endpoints.paper_trading.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value={
                "symbol": "RELIANCE",
                "price": 2500,
            })

            response = await client.post(
                f"/api/v1/paper-trading/portfolios/{portfolio.id}/orders",
                json={
                    "symbol": "RELIANCE",
                    "side": "BUY",
                    "quantity": 10,
                    "order_type": "MARKET",
                },
                headers=auth_headers
            )
            assert response.status_code == 201
            data = response.json()
            assert data["symbol"] == "RELIANCE"
            assert data["side"] == "BUY"
            assert data["quantity"] == 10
            assert data["status"] == "FILLED"

    @pytest.mark.asyncio
    async def test_place_limit_order(self, client: AsyncClient, auth_headers, db_session):
        """Test placing a limit order."""
        from app.models.paper_trading import Portfolio
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        with patch("app.api.v1.endpoints.paper_trading.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value={
                "symbol": "RELIANCE",
                "price": 2500,
            })

            response = await client.post(
                f"/api/v1/paper-trading/portfolios/{portfolio.id}/orders",
                json={
                    "symbol": "RELIANCE",
                    "side": "BUY",
                    "quantity": 10,
                    "order_type": "LIMIT",
                    "price": 2450,
                },
                headers=auth_headers
            )
            assert response.status_code == 201
            data = response.json()
            assert data["status"] == "PENDING"
            assert data["price"] == 2450

    @pytest.mark.asyncio
    async def test_place_order_insufficient_funds(self, client: AsyncClient, auth_headers, db_session):
        """Test placing order with insufficient funds."""
        from app.models.paper_trading import Portfolio
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        with patch("app.api.v1.endpoints.paper_trading.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value={
                "symbol": "RELIANCE",
                "price": 2500,
            })

            response = await client.post(
                f"/api/v1/paper-trading/portfolios/{portfolio.id}/orders",
                json={
                    "symbol": "RELIANCE",
                    "side": "BUY",
                    "quantity": 10,
                    "order_type": "MARKET",
                },
                headers=auth_headers
            )
            assert response.status_code == 400
            assert "insufficient" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_place_sell_order_no_position(self, client: AsyncClient, auth_headers, db_session):
        """Test selling without holding position."""
        from app.models.paper_trading import Portfolio
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        with patch("app.api.v1.endpoints.paper_trading.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value={
                "symbol": "RELIANCE",
                "price": 2500,
            })

            response = await client.post(
                f"/api/v1/paper-trading/portfolios/{portfolio.id}/orders",
                json={
                    "symbol": "RELIANCE",
                    "side": "SELL",
                    "quantity": 10,
                    "order_type": "MARKET",
                },
                headers=auth_headers
            )
            assert response.status_code == 400
            assert "no position" in response.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_get_orders(self, client: AsyncClient, auth_headers, db_session):
        """Test getting order history."""
        from app.models.paper_trading import Portfolio, Order
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        order1 = Order(portfolio_id=portfolio.id, symbol="RELIANCE", side="BUY", quantity=10, price=Decimal("2500"), status="FILLED")
        order2 = Order(portfolio_id=portfolio.id, symbol="TCS", side="BUY", quantity=5, price=Decimal("3500"), status="FILLED")
        db_session.add_all([order1, order2])
        await db_session.commit()

        response = await client.get(f"/api/v1/paper-trading/portfolios/{portfolio.id}/orders", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2

    @pytest.mark.asyncio
    async def test_get_positions(self, client: AsyncClient, auth_headers, db_session):
        """Test getting current positions."""
        from app.models.paper_trading import Portfolio, Position
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        position = Position(portfolio_id=portfolio.id, symbol="RELIANCE", quantity=100, avg_price=Decimal("2450"))
        db_session.add(position)
        await db_session.commit()

        with patch("app.api.v1.endpoints.paper_trading.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(return_value={
                "symbol": "RELIANCE",
                "price": 2500,
            })

            response = await client.get(f"/api/v1/paper-trading/portfolios/{portfolio.id}/positions", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert len(data) == 1
            assert data[0]["symbol"] == "RELIANCE"
            assert data[0]["quantity"] == 100

    @pytest.mark.asyncio
    async def test_portfolio_analytics(self, client: AsyncClient, auth_headers, db_session):
        """Test getting portfolio analytics."""
        from app.models.paper_trading import Portfolio, Position, Order
        from app.models.user import User

        user = await db_session.get(User, 1)
        portfolio = Portfolio(user_id=user.id, name="Test Portfolio", initial_capital=Decimal("1000000"))
        db_session.add(portfolio)
        await db_session.commit()
        await db_session.refresh(portfolio)

        # Add some filled orders
        orders = [
            Order(portfolio_id=portfolio.id, symbol="RELIANCE", side="BUY", quantity=100, price=Decimal("2400"), status="FILLED"),
            Order(portfolio_id=portfolio.id, symbol="RELIANCE", side="SELL", quantity=50, price=Decimal("2600"), status="FILLED"),
            Order(portfolio_id=portfolio.id, symbol="TCS", side="BUY", quantity=20, price=Decimal("3400"), status="FILLED"),
        ]
        db_session.add_all(orders)
        await db_session.commit()

        with patch("app.api.v1.endpoints.paper_trading.get_market_data_provider") as mock_provider:
            mock_provider.return_value.get_quote = AsyncMock(side_effect=[
                {"symbol": "RELIANCE", "price": 2500},
                {"symbol": "TCS", "price": 3500},
            ])

            response = await client.get(f"/api/v1/paper-trading/portfolios/{portfolio.id}/analytics", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert "total_return" in data
            assert "win_rate" in data
            assert "total_trades" in data
            assert "best_trade" in data
            assert "worst_trade" in data