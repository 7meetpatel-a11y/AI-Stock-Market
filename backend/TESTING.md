# Backend Testing Guide

## Overview

This document describes the testing strategy and setup for the StockAI backend application.

## Test Types

### 1. Unit Tests (pytest + pytest-asyncio)

Located in `tests/` directory.

- **API tests**: `tests/test_*.py` - Tests for FastAPI endpoints
- **Service tests**: `tests/test_*.py` - Tests for business logic services
- **Model tests**: `tests/test_*.py` - Tests for SQLAlchemy models

### 2. Integration Tests

Tests that verify interactions between components (database, Redis, external APIs).

## Running Tests

### Unit Tests

```bash
# Run all tests
pytest

# Run specific test file
pytest tests/test_auth.py

# Run with coverage
pytest --cov=app --cov-report=html --cov-report=term-missing

# Run only unit tests
pytest -m unit

# Run only integration tests
pytest -m integration

# Run with verbose output
pytest -v
```

### Test Configuration

Tests use `pytest.ini` for configuration:
- Async mode: auto
- Test discovery: `test_*.py` files in `tests/` directory
- Markers: `slow`, `integration`, `unit`

## Test Structure

### API Test Example

```python
# tests/test_auth.py
import pytest
from httpx import AsyncClient

class TestAuthEndpoints:
    @pytest.mark.asyncio
    async def test_register_success(self, client: AsyncClient):
        response = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "newuser@example.com",
                "password": "password123",
                "full_name": "New User",
            },
        )
        assert response.status_code == 201
        data = response.json()
        assert data["email"] == "newuser@example.com"
```

### Service Test Example

```python
# tests/test_technical_indicators.py
import pytest
import numpy as np
from app.services.technical_indicators import TechnicalIndicatorsService

class TestTechnicalIndicators:
    @pytest.fixture
    def service(self):
        return TechnicalIndicatorsService()

    def test_rsi(self, service):
        closes = np.array([100, 102, 101, 103, 105] * 10)
        rsi = service.calculate_rsi(closes, period=14)
        assert len(rsi) == len(closes)
        valid_rsi = rsi[~np.isnan(rsi)]
        assert all(0 <= x <= 100 for x in valid_rsi)
```

## Fixtures

Common fixtures are defined in `tests/conftest.py`:

- `db_session` - Async database session (SQLite in-memory)
- `client` - Async HTTP client with overridden dependencies
- `test_user` - Regular test user
- `test_admin` - Admin test user
- `auth_headers` - Auth headers for test user
- `admin_headers` - Auth headers for admin user

## Mocking Strategy

### Database

Tests use an in-memory SQLite database for fast, isolated testing.

### External APIs

External API calls (market data providers, news APIs) are mocked using `unittest.mock.patch`:

```python
with patch("app.api.v1.endpoints.market.get_market_data_provider") as mock_provider:
    mock_provider.return_value.get_quote = AsyncMock(return_value={
        "symbol": "RELIANCE",
        "price": 2500,
    })
    response = await client.get("/api/v1/market/quote/RELIANCE", headers=auth_headers)
```

### Celery Tasks

Background tasks are mocked to avoid running actual workers:

```python
with patch("app.api.v1.endpoints.admin.trigger_model_training") as mock_task:
    mock_task.delay = AsyncMock()
    response = await client.post("/api/v1/admin/retrain-models", ...)
```

### Redis

Redis is mocked for caching and WebSocket tests.

## Coverage Requirements

- **Statements**: 80%
- **Branches**: 70%
- **Functions**: 80%
- **Lines**: 80%

Run `pytest --cov=app --cov-report=term-missing` to see coverage.

## CI/CD Integration

Tests run in GitHub Actions workflow:

1. **Backend tests** run on every push/PR with PostgreSQL and Redis services
2. **Alembic migrations** run before tests
3. **Coverage reports** uploaded to Codecov
4. **Linting** (ruff, mypy) runs in parallel

## Best Practices

1. **Use async/await** - All tests are async by default
2. **Isolate tests** - Each test gets fresh database
3. **Mock external dependencies** - Don't call real APIs in tests
4. **Test error cases** - Verify 4xx/5xx responses
5. **Test edge cases** - Empty data, boundary values, NaN handling
6. **Use descriptive names** - `test_get_user_with_invalid_id_returns_404`
7. **Keep tests fast** - Use in-memory database, mock I/O

## Debugging Tests

```bash
# Run specific test with output
pytest tests/test_auth.py::TestAuthEndpoints::test_register_success -v -s

# Run with pdb on failure
pytest --pdb

# Show local variables on failure
pytest -l

# Run tests in order
pytest --forked
```

## Test Data Management

### Factories

Use factory functions for creating test data:

```python
# tests/factories.py
from app.models.user import User
from app.core.security import get_password_hash

def create_user(email="test@example.com", role="user", **kwargs):
    return User(
        email=email,
        full_name="Test User",
        hashed_password=get_password_hash("password123"),
        role=role,
        is_verified=True,
        is_active=True,
        **kwargs
    )
```

### Fixtures for Complex Data

```python
# tests/conftest.py
@pytest_asyncio.fixture
async def portfolio_with_positions(db_session, test_user):
    from app.models.paper_trading import Portfolio, Position
    from decimal import Decimal

    portfolio = Portfolio(
        user_id=test_user.id,
        name="Test Portfolio",
        initial_capital=Decimal("1000000")
    )
    db_session.add(portfolio)
    await db_session.commit()
    await db_session.refresh(portfolio)

    position = Position(
        portfolio_id=portfolio.id,
        symbol="RELIANCE",
        quantity=100,
        avg_price=Decimal("2450")
    )
    db_session.add(position)
    await db_session.commit()

    return portfolio
```

## Continuous Improvement

1. **Add tests for new endpoints** - Every new API route should have tests
2. **Update tests when refactoring** - Keep tests in sync with code changes
3. **Monitor flaky tests** - Fix or remove unreliable tests
4. **Review coverage reports** - Identify untested critical paths
5. **Share testing patterns** - Document common testing patterns for the team

## Performance Testing

For load testing, use Locust:

```bash
# Install locust
pip install locust

# Run load test
locust -f tests/load_test.py --host=http://localhost:8000
```

Example load test:

```python
# tests/load_test.py
from locust import HttpUser, task, between

class QuickstartUser(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        # Login
        response = self.client.post("/api/v1/auth/login", data={
            "username": "test@example.com",
            "password": "password123"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}

    @task
    def get_quote(self):
        self.client.get("/api/v1/market/quote/RELIANCE", headers=self.headers)

    @task
    def get_predictions(self):
        self.client.get("/api/v1/predictions/RELIANCE", headers=self.headers)
```